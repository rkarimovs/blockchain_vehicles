import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openContentStore, type FlagEvidence } from "@vlh/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { readFlagEvidence, readResolutionNote } from "../lib/storedDocuments.ts";

const EVIDENCE: FlagEvidence = {
  rule: "C1",
  recordIds: [3, 7],
  values: [120_000, 80_000],
  computed: -40_000,
  crossBorder: false,
  checkerVersion: "1.0.0",
};
const NOT_JSON = new TextEncoder().encode("%PDF-1.7 synthetic invoice");
const MISSING_HASH = `0x${"0".repeat(64)}`;

let directory: string;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "vlh-web-documents-"));
  process.env["STORE_DIRECTORY"] = directory;
});

describe("readResolutionNote", () => {
  it("returns the note's text", () => {
    const hash = openContentStore(directory).putJson({ note: "Miles entered as km." });
    expect(readResolutionNote(hash)).toBe("Miles entered as km.");
  });

  it("returns undefined for a missing document, another JSON document or a non-JSON file", () => {
    const store = openContentStore(directory);
    expect(readResolutionNote(MISSING_HASH)).toBeUndefined();
    expect(readResolutionNote(store.putJson(EVIDENCE))).toBeUndefined();
    expect(readResolutionNote(store.putBytes(NOT_JSON))).toBeUndefined();
  });
});

describe("readFlagEvidence", () => {
  it("returns the checker's evidence", () => {
    const hash = openContentStore(directory).putJson(EVIDENCE);
    expect(readFlagEvidence(hash)).toEqual(EVIDENCE);
  });

  it("returns undefined for a missing document, another JSON document or a non-JSON file", () => {
    const store = openContentStore(directory);
    expect(readFlagEvidence(MISSING_HASH)).toBeUndefined();
    expect(readFlagEvidence(store.putJson({ note: "x" }))).toBeUndefined();
    expect(readFlagEvidence(store.putBytes(NOT_JSON))).toBeUndefined();
  });
});
