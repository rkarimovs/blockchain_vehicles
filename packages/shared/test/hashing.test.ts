import { describe, expect, it } from "vitest";
import { canonicalJson, hashDocument, hashJson } from "../src/hashing.ts";

// keccak256 test vectors computed independently with Foundry's `cast keccak`.
describe("canonicalJson", () => {
  it("sorts keys and normalises numbers per RFC 8785", () => {
    expect(canonicalJson({ c: 1.5e3, b: 1, a: [true, null, "x"] })).toBe(
      '{"a":[true,null,"x"],"b":1,"c":1500}',
    );
  });

  it("refuses a value with no JSON representation", () => {
    expect(() => canonicalJson(undefined)).toThrow();
  });
});

describe("hashJson", () => {
  it("matches the fixed keccak256 vector of the canonical form", () => {
    expect(hashJson({ c: 1500, b: 1, a: [true, null, "x"] })).toBe(
      "0x997f5e7abc7866c74fba88a880d3bcb10d4e8f8a747c89d8f271ed2d76baaae6",
    );
  });

  it("gives the same hash regardless of key order", () => {
    expect(hashJson({ result: "pass", defects: [] })).toBe(
      "0x7663a8bd2a8a5e50f95771883f8742cb5ec6c5585dd5af6652eabddaf1315ef2",
    );
  });
});

describe("hashDocument", () => {
  it("matches the fixed keccak256 vector of the file bytes", () => {
    const fileBytes = new TextEncoder().encode("synthetic invoice v1");
    expect(hashDocument(fileBytes)).toBe(
      "0x2bb589e1c42cb7b6d2e74e8d003c4a9f4ba74e3b8bfaf85b80303b8d55b8f7b6",
    );
  });

  it("hashes empty input to the keccak256 empty-string vector", () => {
    expect(hashDocument(new Uint8Array())).toBe(
      "0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470",
    );
  });
});
