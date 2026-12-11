import { readFileSync } from "node:fs";
import { join } from "node:path";
import type {
  Abi,
  Account,
  Address,
  Chain,
  Hex,
  PublicClient,
  Transport,
  WalletClient,
} from "viem";
import { z } from "zod";
import { vehicleHistoryAbi } from "./deployment.ts";

// Reading the Foundry build and deploying from it: used by the deploy script, the checker's
// integration tests and the scenario runner, which deploys a fresh contract per scenario.
// Exported as "@vlh/shared/artifact", not from the package index, so the web bundle never
// includes build tooling.

const ARTIFACT_PATH = join(
  import.meta.dirname,
  "../../../contracts/out/VehicleHistory.sol/VehicleHistory.json",
);

const artifactSchema = z.object({
  abi: z.array(z.record(z.string(), z.unknown())).min(1),
  bytecode: z.object({ object: z.string().regex(/^0x[0-9a-f]+$/) }),
});

/** ABI and creation bytecode of VehicleHistory from the Foundry build. */
export interface VehicleHistoryArtifact {
  abi: Abi;
  bytecode: Hex;
}

/** Reads the Foundry artifact; run `pnpm contracts:build` first. */
export function readVehicleHistoryArtifact(): VehicleHistoryArtifact {
  let raw: string;
  try {
    raw = readFileSync(ARTIFACT_PATH, "utf8");
  } catch (error) {
    throw new Error(`Cannot read ${ARTIFACT_PATH}; run pnpm contracts:build first.`, {
      cause: error,
    });
  }
  const artifact = artifactSchema.parse(JSON.parse(raw));
  // The schema checks the shape; viem's Abi type describes the same JSON in more detail.
  return { abi: artifact.abi as unknown as Abi, bytecode: artifact.bytecode.object as Hex };
}

/** Where a contract was deployed. */
export interface DeployedContract {
  address: Address;
  deploymentBlock: bigint;
  gasUsed: bigint;
}

/** Deploys VehicleHistory from the build with `admin` as admin and waits for the receipt. */
export async function deployVehicleHistory(
  walletClient: WalletClient<Transport, Chain, Account>,
  publicClient: PublicClient,
  admin: Address,
): Promise<DeployedContract> {
  const { bytecode } = readVehicleHistoryArtifact();
  const hash = await walletClient.deployContract({
    abi: vehicleHistoryAbi,
    bytecode,
    args: [admin],
  });
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success" || receipt.contractAddress == null) {
    throw new Error(`Deployment transaction ${hash} failed.`);
  }
  return {
    address: receipt.contractAddress,
    deploymentBlock: receipt.blockNumber,
    gasUsed: receipt.gasUsed,
  };
}
