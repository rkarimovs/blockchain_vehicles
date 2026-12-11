import { createHmac } from "node:crypto";
import type { Hex } from "viem";
import { normaliseVin } from "./vin.ts";

/**
 * Derives the on-chain vehicle ID: HMAC-SHA256(consortiumIdKey, normalisedVin) as bytes32.
 * A keyed hash, because a plain hash of a structured VIN can be reversed by brute force (SPEC.md §4.1).
 * Server-side only: the key must never reach a browser.
 */
export function vehicleIdFromVin(rawVin: string, consortiumIdKey: string): Hex {
  if (consortiumIdKey.length === 0) {
    throw new Error("CONSORTIUM_ID_KEY is empty; set it in the environment.");
  }
  const digest = createHmac("sha256", consortiumIdKey).update(normaliseVin(rawVin)).digest("hex");
  return `0x${digest}`;
}
