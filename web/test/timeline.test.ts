import type { LedgerFlag, LedgerRecord, OrganisationInfo, VehicleHistory } from "@vlh/shared";
import type { Address } from "viem";
import { describe, expect, it } from "vitest";
import { buildTimeline } from "../lib/timeline.ts";

const DAY = 86_400;
const BASE_TIME = 1_600_000_000;
const MANUFACTURER_DE: Address = "0x00000000000000000000000000000000000000d1";
const GARAGE_LV: Address = "0x00000000000000000000000000000000000000a2";
const CONTRACT: Address = "0x00000000000000000000000000000000000000cc";

function organisation(account: Address, countryCode: string): OrganisationInfo {
  const role = countryCode === "DE" ? "MANUFACTURER_ROLE" : "GARAGE_ROLE";
  return { account, name: `Org ${countryCode}`, countryCode, role, active: true, registeredAt: 1 };
}

function record(
  recordId: number,
  days: number,
  overrides: Partial<LedgerRecord> = {},
): LedgerRecord {
  return {
    recordId,
    vehicleId: `0x${"11".repeat(32)}`,
    recordType: "Service",
    submitter: GARAGE_LV,
    eventTime: BASE_TIME + days * DAY,
    submittedAt: BASE_TIME,
    correctsRecordId: 0,
    mileage: 10_000,
    odometerEpochAtSubmission: 0,
    detailsHash: `0x${"22".repeat(32)}`,
    documentHash: null,
    oldOdometerReading: null,
    ...overrides,
  };
}

function decreaseFlag(flagId: number, recordId: number): LedgerFlag {
  return {
    flagId,
    recordId,
    reason: "MileageDecrease",
    raisedBy: CONTRACT,
    raisedByContract: true,
    evidenceHash: null,
    raisedAt: BASE_TIME,
    resolution: "None",
    resolvedBy: null,
    resolutionNoteHash: null,
    resolvedAt: null,
  };
}

function history(records: LedgerRecord[], flags: LedgerFlag[] = []): VehicleHistory {
  return {
    vehicleId: `0x${"11".repeat(32)}`,
    records,
    flags,
    organisations: {
      [MANUFACTURER_DE]: organisation(MANUFACTURER_DE, "DE"),
      [GARAGE_LV]: organisation(GARAGE_LV, "LV"),
    },
  };
}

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
});
