import { describe, expect, it } from "vitest";
import { buildTimeline } from "../lib/timeline.ts";
import { decreaseFlag, history, MANUFACTURER_DE, record } from "./historyFixtures.ts";

describe("buildTimeline", () => {
  it("orders records by event time, not submission order", () => {
    const timeline = buildTimeline(history([record(1, 30), record(2, 10), record(3, 20)]));
    expect(timeline.map((entry) => entry.record.recordId)).toEqual([2, 3, 1]);
  });

  it("links an original to its latest correction and each correction to the original", () => {
    const timeline = buildTimeline(
      history([
        record(1, 0, { mileage: 412_000 }),
        record(2, 0, { mileage: 41_000, correctsRecordId: 1 }),
        record(3, 0, { mileage: 41_200, correctsRecordId: 1 }),
      ]),
    );
    expect(timeline.map((entry) => [entry.supersededBy, entry.correctionOf])).toEqual([
      [3, null],
      [null, 1],
      [null, 1],
    ]);
  });

  it("marks each odometer replacement with the odometer number it starts", () => {
    const timeline = buildTimeline(
      history([
        record(1, 0, { mileage: 150_000 }),
        record(2, 10, {
          recordType: "OdometerReplacement",
          mileage: 0,
          oldOdometerReading: 150_200,
        }),
        record(3, 20, { mileage: 4_000 }),
      ]),
    );
    expect(timeline.map((entry) => entry.startsEpoch)).toEqual([null, 1, null]);
  });

  it("attaches flags to their record with the cross-border badge for a decrease across countries", () => {
    const timeline = buildTimeline(
      history(
        [
          record(1, 0, { mileage: 120_000, submitter: MANUFACTURER_DE }),
          record(2, 30, { mileage: 80_000 }),
        ],
        [decreaseFlag(1, 2)],
      ),
    );
    expect(timeline[0]?.flags).toEqual([]);
    expect(timeline[1]?.flags.map((flag) => [flag.flagId, flag.crossBorder])).toEqual([[1, true]]);
    expect(timeline[1]?.organisation?.countryCode).toBe("LV");
  });

  it("shows no cross-border badge when both readings come from one country", () => {
    const timeline = buildTimeline(
      history(
        [record(1, 0, { mileage: 120_000 }), record(2, 30, { mileage: 80_000 })],
        [decreaseFlag(1, 2)],
      ),
    );
    expect(timeline[1]?.flags[0]?.crossBorder).toBe(false);
  });

  it("names the registered organisation that resolved a flag, and none while it is open", () => {
    const timeline = buildTimeline(
      history(
        [record(1, 0)],
        [
          decreaseFlag(1, 1, {
            resolution: "UnitError",
            resolvedBy: MANUFACTURER_DE,
            resolvedAt: 1_600_000_100,
          }),
          decreaseFlag(2, 1),
        ],
      ),
    );
    const [resolved, open] = timeline[0]?.flags ?? [];
    expect(resolved?.resolver?.name).toBe("Org DE");
    expect(open?.resolver).toBeUndefined();
  });
});
