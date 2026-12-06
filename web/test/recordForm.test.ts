import { describe, expect, it } from "vitest";
import { parseRecordForm } from "../lib/recordForm.ts";

const VIN = "ZZZDEM00S10000001";

function form(fields: Record<string, string | string[]>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    for (const item of Array.isArray(value) ? value : [value]) data.append(name, item);
  }
  return data;
}

const service = {
  vin: VIN.toLowerCase(),
  recordType: "Service",
  eventTime: "2026-03-01T10:30",
  mileage: "41200",
  workItems: ["oil-change", "brakes"],
};

describe("parseRecordForm", () => {
  it("reads a service record with UTC event time and work item descriptions", () => {
    expect(parseRecordForm(form(service))).toEqual({
      kind: "record",
      vin: VIN,
      recordType: "Service",
      mileage: 41_200,
      eventTime: Date.UTC(2026, 2, 1, 10, 30) / 1000,
      details: {
        workItems: [
          { code: "oil-change", description: "Engine oil and filter change" },
          { code: "brakes", description: "Brake pads or discs replaced" },
        ],
      },
      correctsRecordId: 0,
    });
  });

  it("reads a correction's original record ID", () => {
    const parsed = parseRecordForm(form({ ...service, corrects: "12" }));
    expect(parsed).toMatchObject({ kind: "record", correctsRecordId: 12 });
  });

  it("leaves mileage null when an accident record has none", () => {
    const parsed = parseRecordForm(
      form({
        vin: VIN,
        recordType: "Accident",
        eventTime: "2026-03-01T10:30",
        mileage: "",
        severity: "minor",
        damageAreas: "front",
      }),
    );
    expect(parsed).toMatchObject({
      kind: "record",
      mileage: null,
      details: { severity: "minor", damageAreas: ["front"] },
    });
  });

  it("reads an odometer replacement with its old and new readings", () => {
    const parsed = parseRecordForm(
      form({
        vin: VIN,
        recordType: "OdometerReplacement",
        eventTime: "2026-03-01T10:30",
        mileage: "0",
        oldOdometerReading: "150200",
        reason: "instrument-cluster-failure",
      }),
    );
    expect(parsed).toEqual({
      kind: "replacement",
      vin: VIN,
      eventTime: Date.UTC(2026, 2, 1, 10, 30) / 1000,
      oldReading: 150_200,
      newReading: 0,
      details: { oldOdometerReading: 150_200, reason: "instrument-cluster-failure" },
    });
  });

  it("rejects a malformed VIN with a plain message", () => {
    expect(parseRecordForm(form({ ...service, vin: "ABC" }))).toEqual({
      error: "Enter a valid 17-character VIN.",
    });
  });

  it("rejects a service record without work items", () => {
    const withoutItems = { ...service, workItems: [] };
    expect(parseRecordForm(form(withoutItems))).toEqual({
      error: "Choose at least one work item.",
    });
  });

  it("rejects mileage that is not a whole number", () => {
    expect(parseRecordForm(form({ ...service, mileage: "41.2" }))).toEqual({
      error: "Mileage must be a whole number of kilometres.",
    });
  });

  it("rejects extra detail content the schema does not allow, such as a free-text owner", () => {
    const parsed = parseRecordForm(form({ ...service, workItems: ["owner: Jane"] }));
    expect(parsed).toEqual({ error: "Choose at least one work item." });
  });
});
