import { createPublicClient, createWalletClient, http, type Address, type Hex } from "viem";
import { foundry } from "viem/chains";
import { beforeAll, describe, expect, it } from "vitest";
import { deployVehicleHistory } from "../src/artifact.ts";
import { roleId } from "../src/contract.ts";
import { vehicleHistoryAbi } from "../src/deployment.ts";
import { devAccount } from "../src/devAccounts.ts";
import { createLedgerReader, type LedgerReader } from "../src/ledgerReader.ts";
import { sendContractCall, submitRecordCall, submittedRecordId } from "../src/ledgerWriter.ts";

// Needs a running Anvil. Uses dev account 11 on its own deployment: no other test uses it, and the
// demo seed does not register it (it is reserved for the stretch payer organisation).
const RPC_URL = process.env["RPC_URL"] ?? "http://127.0.0.1:8545";
const ACCOUNT_INDEX = 11;
const VEHICLE: Hex = `0x${"ab".repeat(32)}`;
const DETAILS: Hex = `0x${"cd".repeat(32)}`;
const BASE_TIME = 1_700_000_000;

const account = devAccount(ACCOUNT_INDEX, { networkMode: "local", chainId: foundry.id });
const publicClient = createPublicClient({ chain: foundry, transport: http(RPC_URL) });
const wallet = createWalletClient({ account, chain: foundry, transport: http(RPC_URL) });
let contractAddress: Address;
let reader: LedgerReader;
const recordIds: number[] = [];
const transactionHashes: Hex[] = [];

async function submitService(mileage: number, eventTime: number): Promise<void> {
  const call = submitRecordCall({
    vehicleId: VEHICLE,
    recordType: "Service",
    mileage,
    eventTime,
    detailsHash: DETAILS,
    documentHash: null,
    correctsRecordId: 0,
  });
  const receipt = await sendContractCall(publicClient, wallet, contractAddress, call);
  recordIds.push(submittedRecordId(receipt));
  transactionHashes.push(receipt.transactionHash);
}

beforeAll(async () => {
  const deployed = await deployVehicleHistory(wallet, publicClient, account.address);
  contractAddress = deployed.address;
  reader = createLedgerReader(publicClient, contractAddress, deployed.deploymentBlock);
  // The admin registers itself as a garage (allowed, and attributable: SPEC.md §3).
  const hash = await wallet.writeContract({
    address: contractAddress,
    abi: vehicleHistoryAbi,
    functionName: "registerOrganisation",
    args: [account.address, roleId("GARAGE_ROLE"), "Test Garage", "LV"],
  });
  await publicClient.waitForTransactionReceipt({ hash });
  await submitService(50_000, BASE_TIME);
  await submitService(40_000, BASE_TIME + 86_400); // a decrease: the contract raises a flag (M2)
});

describe("ledger reader deployment-wide reads", () => {
  it("lists every registered organisation", async () => {
    const organisations = await reader.readOrganisations();
    expect(organisations.map((entry) => [entry.name, entry.role, entry.active])).toEqual([
      ["Test Garage", "GARAGE_ROLE", true],
    ]);
  });

  it("lists every flag in the deployment", async () => {
    const flags = await reader.readAllFlags();
    expect(
      flags.map((flag) => [flag.flagId, flag.recordId, flag.reason, flag.raisedByContract]),
    ).toEqual([[1, recordIds[1], "MileageDecrease", true]]);
  });

  it("counts every record in the deployment", async () => {
    expect(await reader.readRecordCount()).toBe(2);
  });

  it("lists each vehicle that has records once", async () => {
    expect(await reader.readVehicleIds()).toEqual([VEHICLE]);
  });

  it("reads a single record by ID", async () => {
    const record = await reader.readRecord(recordIds[1] ?? 0);
    expect([record.vehicleId, record.recordType, record.mileage]).toEqual([
      VEHICLE,
      "Service",
      40_000,
    ]);
  });

  it("maps each record to the transaction that stored it", async () => {
    const transactions = await reader.readRecordTransactions(VEHICLE);
    expect([...transactions]).toEqual([
      [recordIds[0], transactionHashes[0]],
      [recordIds[1], transactionHashes[1]],
    ]);
  });

  it("reports whether the contract is paused", async () => {
    expect(await reader.isPaused()).toBe(false);
  });
});
