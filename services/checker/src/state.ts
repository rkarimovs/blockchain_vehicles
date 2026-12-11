import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { Address } from "viem";
import { z } from "zod";

// The checker's block cursor (data/checker-state.json). It is tied to a contract address, so a new
// deployment starts from its own deployment block instead of a stale cursor.

const stateSchema = z.strictObject({
  contractAddress: z.string(),
  lastProcessedBlock: z.string().regex(/^\d+$/),
});

/** Returns the last processed block for `contractAddress`, or the block before its deployment. */
export function readLastProcessedBlock(
  statePath: string,
  contractAddress: Address,
  deploymentBlock: bigint,
): bigint {
  const startBlock = deploymentBlock - 1n;
  let raw: string;
  try {
    raw = readFileSync(statePath, "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return startBlock;
    throw error;
  }
  const state = stateSchema.parse(JSON.parse(raw));
  if (state.contractAddress.toLowerCase() !== contractAddress.toLowerCase()) return startBlock;
  return BigInt(state.lastProcessedBlock);
}

/** Saves the cursor after a batch of events has been processed. */
export function writeLastProcessedBlock(
  statePath: string,
  contractAddress: Address,
  lastProcessedBlock: bigint,
): void {
  mkdirSync(dirname(statePath), { recursive: true });
  const state = { contractAddress, lastProcessedBlock: lastProcessedBlock.toString() };
  writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`);
}
