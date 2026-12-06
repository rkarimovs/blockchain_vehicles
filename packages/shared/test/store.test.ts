import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { hashDocument, hashJson } from "../src/hashing.ts";
import { MAX_STORE_OBJECT_BYTES, openContentStore } from "../src/store.ts";

function freshStore() {
  return openContentStore(mkdtempSync(join(tmpdir(), "vlh-store-")));
}

describe("openContentStore", () => {
  it("stores JSON under its canonical hash and reads it back", () => {
    const store = freshStore();
    const hash = store.putJson({ result: "pass", defects: [] });
    expect(hash).toBe(hashJson({ defects: [], result: "pass" }));
    expect(store.getJson(hash)).toEqual({ defects: [], result: "pass" });
  });

  it("stores bytes under keccak256 of the bytes", () => {
    const store = freshStore();
    const bytes = new TextEncoder().encode("synthetic invoice v1");
    const hash = store.putBytes(bytes);
    expect(hash).toBe(hashDocument(bytes));
    expect(store.getBytes(hash)).toEqual(bytes);
  });

  it("returns undefined for a hash that is not stored", () => {
    expect(freshStore().getBytes(`0x${"ab".repeat(32)}`)).toBeUndefined();
  });

  it.each(["../../etc/passwd", "0xABCD", `0x${"AB".repeat(32)}`, `0x${"ab".repeat(32)}/x`])(
    "rejects %s as a hash before touching the file system",
    (badHash) => {
      expect(() => freshStore().getBytes(badHash)).toThrow(/Invalid store hash/);
    },
  );

  it("rejects objects larger than 10 MB", () => {
    expect(() => freshStore().putBytes(new Uint8Array(MAX_STORE_OBJECT_BYTES + 1))).toThrow(
      /10 MB/,
    );
  });
});
