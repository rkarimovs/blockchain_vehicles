import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Hex } from "viem";
import { canonicalJson, hashDocument } from "./hashing.ts";

// Content-addressed off-chain store (SPEC.md §6.2): each object is a file named by the keccak256
// of its bytes. JSON is stored as canonical JSON, so its file hash equals hashJson(value).

/** Largest object the store accepts, in bytes (10 MB). */
export const MAX_STORE_OBJECT_BYTES = 10 * 1024 * 1024;

/** The only accepted form of a store hash; checked before a hash becomes a file name. */
export const STORE_HASH_PATTERN = /^0x[0-9a-f]{64}$/;

/** Returns true if `value` is a well-formed store hash (lowercase hex, 32 bytes). */
export function isStoreHash(value: string): value is Hex {
  return STORE_HASH_PATTERN.test(value);
}

/** A content-addressed store rooted at one directory. */
export interface ContentStore {
  /** Stores raw bytes and returns their keccak256 hash. */
  putBytes(bytes: Uint8Array): Hex;
  /** Stores a JSON value as canonical JSON and returns its hash. */
  putJson(value: unknown): Hex;
  /** Returns the stored bytes, or undefined if nothing is stored under `hash`. */
  getBytes(hash: string): Uint8Array<ArrayBuffer> | undefined;
  /** Returns the parsed JSON stored under `hash`, or undefined. Callers validate it with zod. */
  getJson(hash: string): unknown;
}

/** Opens (and creates if needed) a content-addressed store in `directory`. */
export function openContentStore(directory: string): ContentStore {
  mkdirSync(directory, { recursive: true });

  function pathFor(hash: string): string {
    if (!isStoreHash(hash)) {
      throw new Error("Invalid store hash: expected 0x followed by 64 lowercase hex characters.");
    }
    return join(directory, hash);
  }

  function putBytes(bytes: Uint8Array): Hex {
    if (bytes.length > MAX_STORE_OBJECT_BYTES) {
      throw new Error(`Object of ${bytes.length} bytes exceeds the 10 MB store limit.`);
    }
    const hash = hashDocument(bytes);
    // Same content, same name: rewriting an existing object is harmless.
    writeFileSync(pathFor(hash), bytes);
    return hash;
  }

  function getBytes(hash: string): Uint8Array<ArrayBuffer> | undefined {
    try {
      return new Uint8Array(readFileSync(pathFor(hash)));
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") {
        return undefined;
      }
      throw error;
    }
  }

  return {
    putBytes,
    putJson: (value) => putBytes(new TextEncoder().encode(canonicalJson(value))),
    getBytes,
    getJson(hash) {
      const bytes = getBytes(hash);
      return bytes === undefined ? undefined : JSON.parse(new TextDecoder().decode(bytes));
    },
  };
}
