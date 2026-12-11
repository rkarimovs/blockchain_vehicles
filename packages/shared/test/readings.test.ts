import { beforeEach, describe, expect, it } from "vitest";
import { deriveReadings, effectiveRecords, isCrossBorderDecrease } from "../src/readings.ts";
import {
  correction,
  historyOf,
  INSPECTOR_LV,
  MANUFACTURER_DE,
  reading,
  replacement,
  resetIds,
} from "./fixtures.ts";

beforeEach(resetIds);

describe("effectiveRecords", () => {
  it("applies the correction with the highest ID to its original", () => {
    const typo = reading(412_000, 10);
    const first = correction(typo, 41_000);
    const second = correction(typo, 41_200);
    const effective = effectiveRecords([typo, first, second]);
    expect(effective).toHaveLength(1);
    expect(effective[0]?.recordId).toBe(second.recordId);
    expect(effective[0]?.mileage).toBe(41_200);
  });
});

describe("deriveReadings", () => {
  it("sorts by event time, so a backfilled reading takes its place in time", () => {
    const later = reading(70_000, 365);
    const backfilled = reading(45_000, 180);
    const readings = deriveReadings(historyOf([reading(50_000, 0), later, backfilled]));
    expect(readings.map((r) => r.mileage)).toEqual([50_000, 45_000, 70_000]);
  });

  it("derives epochs from replacement event times, not the epoch stored at submission", () => {
    const before = reading(140_000, 0);
    const swap = replacement(150_200, 0, 60);
    // Submitted after the replacement, so the contract stored epoch 1, but it happened before.
    const lateOld = reading(145_000, 30, { odometerEpochAtSubmission: 1 });
    const after = reading(4000, 90);
    const readings = deriveReadings(historyOf([before, swap, lateOld, after]));
    expect(readings.map((r) => [r.mileage, r.epoch])).toEqual([
      [140_000, 0],
      [145_000, 0],
      [0, 1],
      [4000, 1],
    ]);
  });

  it("skips records without mileage", () => {
    const readings = deriveReadings(
      historyOf([reading(1000, 0), reading(0, 1, { mileage: null })]),
    );
    expect(readings).toHaveLength(1);
  });

  it("keeps the original record ID alongside the correction's ID", () => {
    const typo = reading(412_000, 10);
    const fix = correction(typo, 41_200);
    const [only] = deriveReadings(historyOf([typo, fix]));
    expect(only).toMatchObject({ recordId: fix.recordId, originalRecordId: typo.recordId });
  });
});

describe("isCrossBorderDecrease", () => {
  it("is true when the previous reading came from another country", () => {
    const de = reading(180_000, 0, { submitter: MANUFACTURER_DE });
    const lv = reading(92_000, 60, { submitter: INSPECTOR_LV });
    expect(isCrossBorderDecrease(historyOf([de, lv]), lv.recordId)).toBe(true);
  });

  it("is false for two submitters in the same country", () => {
    const first = reading(120_000, 0);
    const second = reading(80_000, 30, { submitter: INSPECTOR_LV });
    expect(isCrossBorderDecrease(historyOf([first, second]), second.recordId)).toBe(false);
  });

  it("is false when there is no previous reading in the same epoch", () => {
    const only = reading(1000, 0);
    expect(isCrossBorderDecrease(historyOf([only]), only.recordId)).toBe(false);
  });
});
