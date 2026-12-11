import { describe, expect, it } from "vitest";
import {
  accidentDetailsSchema,
  inspectionDetailsSchema,
  odometerReplacementDetailsSchema,
  ownershipTransferDetailsSchema,
  serviceDetailsSchema,
  vehicleReadingDetailsSchema,
} from "../src/details.ts";

describe("vehicleReadingDetailsSchema", () => {
  it("accepts a connected-car reading with OBD fault codes", () => {
    expect(
      vehicleReadingDetailsSchema.safeParse({ source: "connected-car", faultCodes: ["P0301"] })
        .success,
    ).toBe(true);
  });

  it("rejects a malformed fault code", () => {
    expect(
      vehicleReadingDetailsSchema.safeParse({ source: "connected-car", faultCodes: ["X1"] })
        .success,
    ).toBe(false);
  });
});

describe("serviceDetailsSchema", () => {
  it("accepts work items from the fixed list", () => {
    const details = {
      workItems: [{ code: "oil-change", description: "Engine oil and filter change" }],
    };
    expect(serviceDetailsSchema.safeParse(details).success).toBe(true);
  });

  it("rejects a description that does not match the code list", () => {
    const details = { workItems: [{ code: "oil-change", description: "Something else" }] };
    expect(serviceDetailsSchema.safeParse(details).success).toBe(false);
  });

  it("rejects a note longer than 200 characters", () => {
    const details = {
      workItems: [{ code: "brakes", description: "Brake pads or discs replaced" }],
      note: "x".repeat(201),
    };
    expect(serviceDetailsSchema.safeParse(details).success).toBe(false);
  });
});

describe("inspectionDetailsSchema", () => {
  it("accepts a failed inspection with listed defects", () => {
    expect(
      inspectionDetailsSchema.safeParse({ result: "fail", defects: ["brakes", "lights"] }).success,
    ).toBe(true);
  });

  it("rejects a defect that is not in the fixed list", () => {
    expect(inspectionDetailsSchema.safeParse({ result: "fail", defects: ["paint"] }).success).toBe(
      false,
    );
  });
});

describe("accidentDetailsSchema", () => {
  it("requires at least one damage area", () => {
    expect(accidentDetailsSchema.safeParse({ severity: "minor", damageAreas: [] }).success).toBe(
      false,
    );
  });
});

describe("ownershipTransferDetailsSchema", () => {
  it("accepts an export transfer", () => {
    const details = { transferDate: "2025-03-01", countryCode: "DE", transferKind: "export" };
    expect(ownershipTransferDetailsSchema.safeParse(details).success).toBe(true);
  });

  it("rejects an extra field such as an owner name", () => {
    const details = {
      transferDate: "2025-03-01",
      countryCode: "LV",
      transferKind: "domestic",
      ownerName: "Synthetic Person",
    };
    expect(ownershipTransferDetailsSchema.safeParse(details).success).toBe(false);
  });
});

describe("odometerReplacementDetailsSchema", () => {
  it("rejects an old reading above the uint32 range", () => {
    const details = { oldOdometerReading: 2 ** 32, reason: "accident-repair" };
    expect(odometerReplacementDetailsSchema.safeParse(details).success).toBe(false);
  });
});
