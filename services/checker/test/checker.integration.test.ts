import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deployVehicleHistory } from "@vlh/shared/artifact";
import {
  devAccount,
  flagEvidenceSchema,
  openContentStore,
  RECORD_TYPES,
  roleId,
  vehicleHistoryAbi,
  type ContentStore,
  type OrganisationRoleName,
  type RecordTypeName,
} from "@vlh/shared";
import {
  createPublicClient,
  createWalletClient,
  http,
  keccak256,
  stringToBytes,
  type Address,
} from "viem";
import { foundry } from "viem/chains";
import { beforeEach, describe, expect, it } from "vitest";
import { createChecker, type Checker } from "../src/checker.ts";

// Needs a running Anvil. Each test deploys its own contract from dev accounts 13–18, which the
// demo organisations do not use.
const RPC_URL = process.env["RPC_URL"] ?? "http://127.0.0.1:8545";
const LOCAL = { networkMode: "local", chainId: foundry.id };
const DAY = 86_400;
const BASE_TIME = 1_600_000_000;
const VEHICLE = keccak256(stringToBytes("checker-integration-vehicle"));
const DETAILS = keccak256(stringToBytes("details"));
const DOCUMENT = keccak256(stringToBytes("document"));
const CONFIG = { maxKmPerDay: 1500, maxKmSameDay: 1500, pollIntervalMs: 1000 };

const transport = http(RPC_URL);
const publicClient = createPublicClient({ chain: foundry, transport });
const wallet = (index: number) =>
  createWalletClient({ account: devAccount(index, LOCAL), chain: foundry, transport });
const admin = wallet(18);
const manufacturer = wallet(17);
const garage = wallet(16);
const inspectorLv = wallet(15);
const checkerWallet = wallet(14);

let contractAddress: Address;
let store: ContentStore;
let checker: Checker;
let statePath: string;

async function register(
  account: Address,
  role: OrganisationRoleName,
  name: string,
  country: string,
) {
  const hash = await admin.writeContract({
    address: contractAddress,
    abi: vehicleHistoryAbi,
    functionName: "registerOrganisation",
    args: [account, roleId(role), name, country],
  });
  await publicClient.waitForTransactionReceipt({ hash });
}

async function submit(
  submitter: typeof garage,
  recordType: RecordTypeName,
  mileage: number,
  days: number,
) {
  const hash = await submitter.writeContract({
    address: contractAddress,
    abi: vehicleHistoryAbi,
    functionName: "submitRecord",
    args: [
      VEHICLE,
      RECORD_TYPES.indexOf(recordType),
      true,
      mileage,
      BigInt(BASE_TIME + days * DAY),
      DETAILS,
      `0x${"0".repeat(64)}`,
      0n,
    ],
  });
  await publicClient.waitForTransactionReceipt({ hash });
}

async function replace(oldReading: number, newReading: number, days: number) {
  const hash = await garage.writeContract({
    address: contractAddress,
    abi: vehicleHistoryAbi,
    functionName: "recordOdometerReplacement",
    args: [VEHICLE, BigInt(BASE_TIME + days * DAY), oldReading, newReading, DETAILS, DOCUMENT],
  });
  await publicClient.waitForTransactionReceipt({ hash });
}

beforeEach(async () => {
  contractAddress = (await deployVehicleHistory(admin, publicClient, admin.account.address))
    .address;
  await register(manufacturer.account.address, "MANUFACTURER_ROLE", "Test Manufacturer", "DE");
  await register(garage.account.address, "GARAGE_ROLE", "Test Garage", "LV");
  await register(inspectorLv.account.address, "INSPECTOR_ROLE", "Test Inspector", "LV");
  await register(checkerWallet.account.address, "CHECKER_ROLE", "Test Checker", "LV");
  const directory = mkdtempSync(join(tmpdir(), "vlh-checker-"));
  store = openContentStore(join(directory, "store"));
  statePath = join(directory, "checker-state.json");
  const deploymentBlock = await publicClient.getBlockNumber({ cacheTime: 0 });
  checker = createChecker({
    publicClient,
    walletClient: checkerWallet,
    contractAddress,
    deploymentBlock,
    store,
    config: CONFIG,
    statePath,
  });
});

describe("processNewEvents", () => {
  it("adds the unit-error hint to an on-chain decrease and does not repeat it (S2)", async () => {
    await submit(manufacturer, "VehicleReading", 120_000, 0);
    await submit(garage, "Service", 80_000, 30);

    const raised = await checker.processNewEvents();
    expect(raised.map((flag) => [flag.recordId, flag.reason])).toEqual([[2, "PossibleUnitError"]]);
    expect(await checker.processNewEvents()).toEqual([]);
  });

  it("flags a lower backfilled reading and stores its evidence (S10)", async () => {
    await submit(manufacturer, "VehicleReading", 50_000, 0);
    await submit(manufacturer, "VehicleReading", 70_000, 365);
    await submit(garage, "Service", 45_000, 181);

    const [raised] = await checker.processNewEvents();
    expect(raised).toMatchObject({ recordId: 3, reason: "MileageDecrease" });
    const flag = await publicClient.readContract({
      address: contractAddress,
      abi: vehicleHistoryAbi,
      functionName: "getFlag",
      args: [BigInt(raised?.flagId ?? 0)],
    });
    const evidence = flagEvidenceSchema.parse(store.getJson(flag.evidenceHash));
    expect(evidence).toMatchObject({ rule: "C1", values: [50_000, 45_000], crossBorder: true });
  });

  it("flags a replacement whose stated old reading is too low, using the event's old reading (S13)", async () => {
    await submit(manufacturer, "VehicleReading", 150_000, 0);
    await replace(90_000, 0, 31);

    const raised = await checker.processNewEvents();
    expect(raised.map((flag) => [flag.recordId, flag.reason])).toEqual([
      [2, "SuspiciousReplacement"],
    ]);
  });

  it("evaluates each record as the history stood when it arrived (resolution 3.11)", async () => {
    await submit(manufacturer, "VehicleReading", 38_500, 0);
    await submit(garage, "Service", 412_000, 92);
    const hash = await garage.writeContract({
      address: contractAddress,
      abi: vehicleHistoryAbi,
      functionName: "submitRecord",
      args: [
        VEHICLE,
        RECORD_TYPES.indexOf("Service"),
        true,
        41_200,
        BigInt(BASE_TIME + 92 * DAY),
        DETAILS,
        `0x${"0".repeat(64)}`,
        2n,
      ],
    });
    await publicClient.waitForTransactionReceipt({ hash });

    // The checker runs once, after the correction, yet still flags the typo as it was.
    const raised = await checker.processNewEvents();
    expect(raised.map((flag) => [flag.recordId, flag.reason])).toEqual([[2, "ImplausibleRate"]]);
  });

  it("resumes from its saved cursor", async () => {
    await submit(manufacturer, "VehicleReading", 120_000, 0);
    await submit(garage, "Service", 80_000, 30);
    await checker.processNewEvents();

    const deploymentBlock = 0n;
    const restarted = createChecker({
      publicClient,
      walletClient: checkerWallet,
      contractAddress,
      deploymentBlock,
      store,
      config: CONFIG,
      statePath,
    });
    expect(await restarted.processNewEvents()).toEqual([]);
  });
});
