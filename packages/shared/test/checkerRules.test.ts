import { beforeEach, describe, expect, it } from "vitest";
import type { CheckerConfig } from "../src/checkerConfig.ts";
import { proposeFlags } from "../src/checkerRules.ts";
import {
  CHECKER,
  correction,
  flag,
  historyOf,
  INSPECTOR_LV,
  MANUFACTURER_DE,
  reading,
  replacement,
  resetIds,
} from "./fixtures.ts";

const CONFIG: CheckerConfig = { maxKmPerDay: 1500, maxKmSameDay: 1500, pollIntervalMs: 1000 };

beforeEach(resetIds);

function reasonsByRecord(
  records: Parameters<typeof historyOf>[0],
  flags = [] as Parameters<typeof historyOf>[1],
) {
  return proposeFlags(historyOf(records, flags), CONFIG).map((p) => [p.recordId, p.reason]);
}

describe("C1 decrease between consecutive readings", () => {
  it("flags the lower reading only", () => {
    const high = reading(120_000, 0);
    const low = reading(80_000, 30);
    const flags = proposeFlags(historyOf([high, low]), CONFIG).filter(
      (p) => p.reason === "MileageDecrease",
    );
    expect(flags.map((p) => p.recordId)).toEqual([low.recordId]);
    expect(flags[0]?.evidence).toMatchObject({
      rule: "C1",
      values: [120_000, 80_000],
      computed: -40_000,
    });
  });

  it("does not flag honest readings after a rollback (ADR-0005)", () => {
    const records = [
      reading(120_000, 0),
      reading(30_000, 30),
      reading(35_000, 60),
      reading(40_000, 90),
    ];
    const decreases = proposeFlags(historyOf(records), CONFIG).filter(
      (p) => p.reason === "MileageDecrease",
    );
    expect(decreases.map((p) => p.recordId)).toEqual([2]);
  });

  it("flags an existing later reading when a higher reading is backfilled before it", () => {
    const first = reading(50_000, 0);
    const later = reading(60_000, 365);
    const backfilledHigh = reading(70_000, 300);
    const decreases = proposeFlags(historyOf([first, later, backfilledHigh]), CONFIG).filter(
      (p) => p.reason === "MileageDecrease",
    );
    expect(decreases.map((p) => p.recordId)).toEqual([later.recordId]);
  });

  it("flags a backfilled reading that is lower than the reading before it (S10)", () => {
    const records = [reading(50_000, 0), reading(70_000, 365), reading(45_000, 181)];
    expect(reasonsByRecord(records)).toEqual([[3, "MileageDecrease"]]);
  });

  it("does not compare readings across an odometer replacement", () => {
    const records = [reading(150_000, 0), replacement(150_200, 0, 14), reading(4000, 105)];
    expect(reasonsByRecord(records)).toEqual([]);
  });

  it("uses the corrected value, so a fixed typo does not flag the next reading", () => {
    const typo = reading(412_000, 90);
    const records = [reading(38_500, 0), typo, correction(typo, 41_200), reading(43_000, 182)];
    expect(reasonsByRecord(records, [flag(typo.recordId, "ImplausibleRate")])).toEqual([]);
  });

  it("records a cross-border decrease in the evidence (S3)", () => {
    const de = reading(180_000, 0, { submitter: MANUFACTURER_DE });
    const lv = reading(92_000, 78, { submitter: INSPECTOR_LV });
    const [decrease] = proposeFlags(historyOf([de, lv]), CONFIG);
    expect(decrease?.evidence.crossBorder).toBe(true);
  });
});

describe("C2 implausible rate", () => {
  it("flags the later reading when km per day exceeds maxKmPerDay", () => {
    const records = [reading(38_500, 0), reading(412_000, 92)];
    const [rate] = proposeFlags(historyOf(records), CONFIG);
    expect(rate).toMatchObject({ recordId: 2, reason: "ImplausibleRate" });
    expect(rate?.evidence.computed).toBeCloseTo(4059.78, 2);
  });

  it("accepts exactly maxKmPerDay", () => {
    expect(reasonsByRecord([reading(10_000, 0), reading(25_000, 10)])).toEqual([]);
  });

  it("uses maxKmSameDay for readings less than a day apart", () => {
    const morning = reading(10_000, 0);
    const evening = reading(11_501, 0.5);
    expect(reasonsByRecord([morning, evening])).toEqual([[2, "ImplausibleRate"]]);
  });

  it("accepts a same-day distance of exactly maxKmSameDay", () => {
    expect(reasonsByRecord([reading(10_000, 0), reading(11_500, 0.5)])).toEqual([]);
  });
});

describe("C3 possible unit error", () => {
  it("hints at miles when the converted reading fits its neighbours (S6)", () => {
    const records = [reading(52_000, 0, { submitter: INSPECTOR_LV }), reading(34_800, 367)];
    const proposed = proposeFlags(historyOf(records, [flag(2, "MileageDecrease")]), CONFIG);
    expect(proposed.map((p) => p.reason)).toEqual(["PossibleUnitError"]);
    expect(proposed[0]?.evidence).toMatchObject({ rule: "C3", computed: 56_005 });
  });

  it("gives no hint when the converted reading is still implausible (S5 typo)", () => {
    const records = [reading(38_500, 0), reading(412_000, 92)];
    expect(reasonsByRecord(records).map(([, reason]) => reason)).toEqual(["ImplausibleRate"]);
  });

  it("gives no hint when the converted reading is still too low (S3)", () => {
    const records = [reading(180_000, 0), reading(92_000, 78)];
    expect(reasonsByRecord(records, [flag(2, "MileageDecrease")])).toEqual([]);
  });

  it("gives no hint when the converted reading overshoots the next reading (S10)", () => {
    const records = [reading(50_000, 0), reading(70_000, 365), reading(45_000, 181)];
    expect(reasonsByRecord(records).map(([, reason]) => reason)).not.toContain("PossibleUnitError");
  });

  it("only considers readings flagged by M2, C1 or C2", () => {
    expect(reasonsByRecord([reading(10_000, 0), reading(12_000, 30)])).toEqual([]);
  });
});

describe("C4 suspicious odometer replacement", () => {
  it("flags a replacement whose stated old reading is below the last reading (S13)", () => {
    const records = [reading(150_000, 0), replacement(90_000, 0, 31)];
    const [suspicious] = proposeFlags(historyOf(records), CONFIG);
    expect(suspicious).toMatchObject({ recordId: 2, reason: "SuspiciousReplacement" });
    expect(suspicious?.evidence).toMatchObject({
      rule: "C4",
      values: [150_000, 90_000],
      computed: -60_000,
    });
  });

  it("accepts a stated old reading at or above the last reading (S4)", () => {
    expect(reasonsByRecord([reading(150_000, 0), replacement(150_200, 0, 14)])).toEqual([]);
  });
});

describe("no re-raising (resolution 3.10)", () => {
  it("skips a reason the contract already flagged on that record (M2)", () => {
    const records = [reading(180_000, 0), reading(92_000, 78)];
    expect(reasonsByRecord(records, [flag(2, "MileageDecrease")])).toEqual([]);
  });

  it("skips a reason whose flag was already resolved", () => {
    const records = [reading(38_500, 0), reading(412_000, 92)];
    const resolved = flag(2, "ImplausibleRate", {
      raisedBy: CHECKER,
      raisedByContract: false,
      resolution: "DataEntryError",
    });
    expect(reasonsByRecord(records, [resolved])).toEqual([]);
  });
});

describe("spec scenario S2 numbers", () => {
  // 80,000 × 1.609344 = 128,747 km fits after 120,000 km at 292 km/day, so C3 hints at a unit
  // error on a rollback. The humans chose to expect this hint in S2 (SPEC.md §9).
  it("produce a unit-error hint alongside the on-chain decrease flag", () => {
    const records = [reading(120_000, 0), reading(80_000, 30)];
    expect(reasonsByRecord(records, [flag(2, "MileageDecrease")])).toEqual([
      [2, "PossibleUnitError"],
    ]);
  });
});
