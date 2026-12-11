import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createPublicClient, createWalletClient, http, type Hex } from "viem";
import { foundry } from "viem/chains";
import { beforeAll, describe, expect, it } from "vitest";
import { ORGANISATION_ROLES, RECORD_TYPES, REQUIRED_ROLE, roleId } from "../src/contract.ts";
import { vehicleHistoryAbi } from "../src/deployment.ts";
import { devAccount } from "../src/devAccounts.ts";

// Needs a running Anvil (docker compose up -d anvil). Deploys its own instance from dev account
// 19, which no demo organisation uses, so the demo deployment's address is unaffected.
const RPC_URL = process.env["RPC_URL"] ?? "http://127.0.0.1:8545";
const TEST_DEPLOYER_INDEX = 19;
const ARTIFACT = join(
  import.meta.dirname,
  "../../../contracts/out/VehicleHistory.sol/VehicleHistory.json",
);

const deployer = devAccount(TEST_DEPLOYER_INDEX, { networkMode: "local", chainId: foundry.id });
const publicClient = createPublicClient({ chain: foundry, transport: http(RPC_URL) });
let contractAddress: Hex;

beforeAll(async () => {
  const bytecode = JSON.parse(readFileSync(ARTIFACT, "utf8")).bytecode.object as Hex;
  const walletClient = createWalletClient({
    account: deployer,
    chain: foundry,
    transport: http(RPC_URL),
  });
  const hash = await walletClient.deployContract({
    abi: vehicleHistoryAbi,
    bytecode,
    args: [deployer.address],
  });
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.contractAddress == null) {
    throw new Error("Test deployment failed.");
  }
  contractAddress = receipt.contractAddress;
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
});
