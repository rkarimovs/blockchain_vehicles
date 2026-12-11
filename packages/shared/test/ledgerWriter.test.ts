import { describe, expect, it } from "vitest";
import {
  eventTimeFromIso,
  odometerReplacementCall,
  resolveFlagCall,
  submitRecordCall,
} from "../src/ledgerWriter.ts";

const VEHICLE = `0x${"11".repeat(32)}` as const;
const DETAILS = `0x${"22".repeat(32)}` as const;
const DOCUMENT = `0x${"33".repeat(32)}` as const;
const ZERO = `0x${"00".repeat(32)}`;

describe("submitRecordCall", () => {
  it("encodes a reading with its record type index, mileage flag and event time", () => {
    const call = submitRecordCall({
      vehicleId: VEHICLE,
      recordType: "Service",
      mileage: 41_200,
      eventTime: 1_700_000_000,
      detailsHash: DETAILS,
      documentHash: DOCUMENT,
      correctsRecordId: 7,
    });
    expect(call).toEqual({
      functionName: "submitRecord",
      args: [VEHICLE, 1, true, 41_200, 1_700_000_000n, DETAILS, DOCUMENT, 7n],
    });
  });

  it("sends hasMileage false, mileage 0 and a zero document hash when they are absent", () => {
    const call = submitRecordCall({
      vehicleId: VEHICLE,
      recordType: "Accident",
      mileage: null,
      eventTime: 1,
      detailsHash: DETAILS,
      documentHash: null,
      correctsRecordId: 0,
    });
    expect(call.args).toEqual([VEHICLE, 3, false, 0, 1n, DETAILS, ZERO, 0n]);
  });
});

describe("odometerReplacementCall", () => {
  it("passes old and new readings in contract order", () => {
    const call = odometerReplacementCall({
      vehicleId: VEHICLE,
      eventTime: 5,
      oldReading: 150_200,
      newReading: 0,
      detailsHash: DETAILS,
      documentHash: DOCUMENT,
    });
    expect(call).toEqual({
      functionName: "recordOdometerReplacement",
      args: [VEHICLE, 5n, 150_200, 0, DETAILS, DOCUMENT],
    });
  });
});

describe("resolveFlagCall", () => {
  it("encodes the resolution by its enum index", () => {
    expect(resolveFlagCall(3, "DataEntryError", DETAILS)).toEqual({
      functionName: "resolveFlag",
      args: [3n, 3, DETAILS],
    });
  });
});

describe("eventTimeFromIso", () => {
  it("reads a date as midnight UTC", () => {
    expect(eventTimeFromIso("2024-01-01")).toBe(1_704_067_200);
  });

  it("reads a date-time with its zone", () => {
    expect(eventTimeFromIso("2024-01-01T12:00:00Z")).toBe(1_704_110_400);
  });

  it("rejects text that is not a date", () => {
    expect(() => eventTimeFromIso("yesterday")).toThrow('Invalid event time "yesterday".');
  });
});
