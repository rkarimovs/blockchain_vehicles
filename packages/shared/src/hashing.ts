import canonicalize from "canonicalize";
import { keccak256, stringToBytes, type Hex } from "viem";

/** Serialises a JSON value as canonical JSON (RFC 8785), so equal data always hashes the same. */
export function canonicalJson(value: unknown): string {
  const canonical = canonicalize(value);
  if (canonical === undefined) {
    throw new Error("Value cannot be represented as canonical JSON.");
  }
  return canonical;
}

/** detailsHash from SPEC.md §4.4: keccak256 of the UTF-8 bytes of the canonical JSON. */
export function hashJson(value: unknown): Hex {
  return keccak256(stringToBytes(canonicalJson(value)));
}

/** documentHash from SPEC.md §4.4: keccak256 of the raw file bytes. */
export function hashDocument(fileBytes: Uint8Array): Hex {
  return keccak256(fileBytes);
}
