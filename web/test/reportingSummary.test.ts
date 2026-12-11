import type { Address } from "viem";
import { describe, expect, it } from "vitest";
import { buildReportingSummary } from "../lib/reportingSummary.ts";
import { decreaseFlag, history, MANUFACTURER_DE, record } from "./historyFixtures.ts";

const UNREGISTERED: Address = "0x00000000000000000000000000000000000000ee";

describe("buildReportingSummary", () => {
  it("returns no summary for a vehicle without records", () => {
    expect(buildReportingSummary(history([]))).toBeNull();
  });

  it("counts records per submitter, most records first", () => {
    const summary = buildReportingSummary(
      history([
        record(1, 0, { submitter: MANUFACTURER_DE }),
        record(2, 10),
        record(3, 20),
        record(4, 30, { submitter: UNREGISTERED }),
      ]),
    );
    expect(
      summary?.contributions.map((entry) => [entry.organisation?.name, entry.recordCount]),
    ).toEqual([
      ["Org LV", 2],
      [undefined, 1],
      ["Org DE", 1],
    ]);
  });

  it("lists each registered submitter's country once, sorted", () => {
    const summary = buildReportingSummary(
      history([
        record(1, 0),
        record(2, 10, { submitter: MANUFACTURER_DE }),
        record(3, 20),
        record(4, 30, { submitter: UNREGISTERED }),
      ]),
    );
    expect(summary?.countryCodes).toEqual(["DE", "LV"]);
  });

  it("counts open flags apart from resolved ones", () => {
    const summary = buildReportingSummary(
      history(
        [record(1, 0), record(2, 10)],
        [decreaseFlag(1, 2), decreaseFlag(2, 2, { resolution: "Dismissed" })],
      ),
    );
    expect([summary?.openFlagCount, summary?.flagCount]).toEqual([1, 2]);
  });

  it("counts one odometer per replacement plus the original", () => {
    const summary = buildReportingSummary(
      history([
        record(1, 0, { mileage: 150_000 }),
        record(2, 10, {
          recordType: "OdometerReplacement",
          mileage: 0,
          oldOdometerReading: 150_100,
        }),
        record(3, 20, { mileage: 3_000 }),
      ]),
    );
    expect(summary?.odometerCount).toBe(2);
  });

  it("spans the earliest to the latest event time, whatever the submission order", () => {
    const records = [record(1, 30), record(2, 0), record(3, 10)];
    const summary = buildReportingSummary(history(records));
    expect([summary?.firstEventTime, summary?.lastEventTime]).toEqual([
      records[1]?.eventTime,
      records[0]?.eventTime,
    ]);
  });
});
