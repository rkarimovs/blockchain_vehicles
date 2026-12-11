// API keys for the baseline (CLAUDE.md "API keys"): "<account>.<secret>". Only the SHA-256 hash
// of the secret is stored, and hashes are compared with crypto.timingSafeEqual.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const SECRET_BYTES = 32;

/** A new key for `account` and the hash to store. The key itself is shown once, never stored. */
export function newApiKey(account: string): { apiKey: string; secretHash: Buffer } {
  const secret = randomBytes(SECRET_BYTES).toString("base64url");
  return { apiKey: `${account}.${secret}`, secretHash: hashSecret(secret) };
}

/** SHA-256 of a key's secret part. */
export function hashSecret(secret: string): Buffer {
  return createHash("sha256").update(secret, "utf8").digest();
}

/** Splits a presented key into account and secret, or undefined if malformed. */
export function parseApiKey(apiKey: string): { account: string; secret: string } | undefined {
  const separator = apiKey.indexOf(".");
  if (separator <= 0 || separator === apiKey.length - 1) return undefined;
  return { account: apiKey.slice(0, separator), secret: apiKey.slice(separator + 1) };
}

/** Constant-time check of a presented secret against the stored hash. */
export function secretMatches(secret: string, storedHash: Buffer): boolean {
  const presented = hashSecret(secret);
  return presented.length === storedHash.length && timingSafeEqual(presented, storedHash);
}
