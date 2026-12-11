import { createPublicClient, createWalletClient, http, type Address, type Hex } from "viem";
import { foundry } from "viem/chains";
import { beforeAll, describe, expect, it } from "vitest";
import { deployVehicleHistory } from "../src/artifact.ts";
import {
  MILEAGE_REQUIRED,
  ORGANISATION_ROLES,
  RECORD_TYPES,
  REQUIRED_ROLE,
  roleId,
} from "../src/contract.ts";
import { simulateRevert, submitRecordCall } from "../src/ledgerWriter.ts";
import { MAX_FUTURE_EVENT_SECONDS, MAX_NAME_BYTES } from "../src/limits.ts";
import { vehicleHistoryAbi } from "../src/deployment.ts";
import { devAccount } from "../src/devAccounts.ts";

// Needs a running Anvil (docker compose up -d anvil). Deploys its own instance from dev account
// 19, which no demo organisation uses, so the demo deployment's address is unaffected.
const RPC_URL = process.env["RPC_URL"] ?? "http://127.0.0.1:8545";
const TEST_DEPLOYER_INDEX = 19;

const deployer = devAccount(TEST_DEPLOYER_INDEX, { networkMode: "local", chainId: foundry.id });
const publicClient = createPublicClient({ chain: foundry, transport: http(RPC_URL) });
let contractAddress: Hex;

const walletClient = createWalletClient({
  account: deployer,
  chain: foundry,
  transport: http(RPC_URL),
});

/** A placeholder submitter address per record type; calls from it are only simulated. */
function submitterFor(index: number): Address {
  return `0x${(index + 1).toString(16).padStart(40, "0")}`;
}

beforeAll(async () => {
  contractAddress = (await deployVehicleHistory(walletClient, publicClient, deployer.address))
    .address;
  for (const [index, recordType] of RECORD_TYPES.entries()) {
    const hash = await walletClient.writeContract({
      address: contractAddress,
      abi: vehicleHistoryAbi,
      functionName: "registerOrganisation",
      args: [submitterFor(index), roleId(REQUIRED_ROLE[recordType]), `Org ${index}`, "LV"],
    });
    await publicClient.waitForTransactionReceipt({ hash });
  }
});

describe("contract mirrors against a deployed contract", () => {
  it.each(RECORD_TYPES.map((name, index) => [name, index] as const))(
    "REQUIRED_ROLE[%s] matches requiredRole on-chain",
    async (recordType, index) => {
      const onChain = await publicClient.readContract({
        address: contractAddress,
        abi: vehicleHistoryAbi,
        functionName: "requiredRole",
        args: [index],
      });
      expect(onChain).toBe(roleId(REQUIRED_ROLE[recordType]));
    },
  );

  it.each(ORGANISATION_ROLES)("roleId(%s) matches the contract constant", async (role) => {
    const onChain = await publicClient.readContract({
      address: contractAddress,
      abi: vehicleHistoryAbi,
      functionName: role,
    });
    expect(onChain).toBe(roleId(role));
  });

  // OdometerReplacement is excluded: submitRecord rejects it outright (V4); its new reading is
  // always a parameter of recordOdometerReplacement.
  it.each(
    RECORD_TYPES.flatMap((name, index) =>
      name === "OdometerReplacement" ? [] : [[name, index] as const],
    ),
  )("MILEAGE_REQUIRED[%s] matches rule V3 on-chain", async (recordType, index) => {
    const call = submitRecordCall({
      vehicleId: `0x${"ab".repeat(32)}`,
      recordType,
      mileage: null,
      eventTime: 1,
      detailsHash: `0x${"cd".repeat(32)}`,
      documentHash: null,
      correctsRecordId: 0,
    });
    const outcome = simulateRevert(publicClient, submitterFor(index), contractAddress, call);
    if (MILEAGE_REQUIRED[recordType]) await expect(outcome).resolves.toBe("MileageRequired");
    else await expect(outcome).rejects.toThrow("would succeed");
  });

  it.each([
    ["MAX_FUTURE_EVENT_SECONDS", MAX_FUTURE_EVENT_SECONDS],
    ["MAX_NAME_BYTES", MAX_NAME_BYTES],
  ] as const)("%s matches the contract constant", async (name, value) => {
    const onChain = await publicClient.readContract({
      address: contractAddress,
      abi: vehicleHistoryAbi,
      functionName: name,
    });
    expect(Number(onChain)).toBe(value);
  });
});
