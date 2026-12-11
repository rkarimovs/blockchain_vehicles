import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { Address } from "viem";
import { z } from "zod";

// The checker's block cursor (data/checker-state.json). It is tied to one deployment, so a new
// deployment starts from its own deployment block instead of a stale cursor.

/**
 * The deployment a cursor belongs to. The chain ID is part of it because a fresh Anvil chain and a
 * fresh Besu network give the first deployment the same address.
 */
export interface Cursor {
  chainId: number;
  contractAddress: Address;
}

const stateSchema = z.strictObject({
  // Missing in cursors written before the Besu network existed; such a cursor never matches.
  chainId: z.number().int().optional(),
  contractAddress: z.string(),
  lastProcessedBlock: z.string().regex(/^\d+$/),
});

/** Returns the last processed block for `cursor`, or the block before its deployment. */
export function readLastProcessedBlock(
  statePath: string,
  cursor: Cursor,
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
  const sameDeployment =
    state.chainId === cursor.chainId &&
    state.contractAddress.toLowerCase() === cursor.contractAddress.toLowerCase();
  return sameDeployment ? BigInt(state.lastProcessedBlock) : startBlock;
}

/** Saves the cursor after a batch of events has been processed. */
export function writeLastProcessedBlock(
  statePath: string,
  cursor: Cursor,
  lastProcessedBlock: bigint,
): void {
  mkdirSync(dirname(statePath), { recursive: true });
  const state = { ...cursor, lastProcessedBlock: lastProcessedBlock.toString() };
  writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`);
}
