import type { FlagEvidence } from "@vlh/shared";
import { describe, expect, it } from "vitest";
import { evidenceRows } from "../lib/evidenceText.ts";

const DECREASE: FlagEvidence = {
  rule: "C1",
  recordIds: [3, 7],
  values: [120_000, 80_000],
  computed: -40_000,
  crossBorder: true,
  checkerVersion: "1.0.0",
};

function row(evidence: FlagEvidence, label: string): string | undefined {
  return evidenceRows(evidence).find((candidate) => candidate.label === label)?.value;
}

describe("evidenceRows", () => {
  it("lists the compared records and values in order", () => {
    expect(row(DECREASE, "Records compared")).toBe("record 3 → record 7");
    expect(row(DECREASE, "Values compared")).toBe("120,000 km → 80,000 km");
  });

  it("states a C1 decrease as a positive distance below the previous reading", () => {
    expect(row(DECREASE, "Result")).toBe("40,000 km lower than the previous reading");
  });

  it("states a C4 stated old reading as a distance below the last reading", () => {
    const replacement: FlagEvidence = { ...DECREASE, rule: "C4", computed: -60_000 };
    expect(row(replacement, "Result")).toBe("stated old reading 60,000 km below the last reading");
  });

  it("says whether the compared organisations are in different countries", () => {
    expect(row(DECREASE, "Organisations")).toBe("in different countries");
    expect(row({ ...DECREASE, crossBorder: false }, "Organisations")).toBe("in one country");
  });
});
