import type { Hex } from "viem";
import { describe, expect, it } from "vitest";
import { parseVehiclePath, vehicleLink } from "../lib/vehiclePath.ts";

const VEHICLE_ID: Hex = `0x${"ab".repeat(32)}`;

describe("parseVehiclePath", () => {
  it("reads a VIN, normalised to upper case", () => {
    expect(parseVehiclePath(" zzzdem00s10000001 ")).toEqual({
      kind: "vin",
      vin: "ZZZDEM00S10000001",
    });
  });

  it("reads a vehicle ID, normalised to lower case", () => {
    expect(parseVehiclePath(VEHICLE_ID.toUpperCase().replace("0X", "0x"))).toEqual({
      kind: "vehicleId",
      vehicleId: VEHICLE_ID,
    });
  });

  it("refuses anything else", () => {
    for (const segment of ["", "ZZZDEM00S1000000I", "0x1234", `${VEHICLE_ID}00`]) {
      expect(parseVehiclePath(segment)).toBeUndefined();
    }
  });

  it("refuses a malformed escape instead of throwing", () => {
    // The search page gets its query already decoded, so a typed "50%" arrives as a bare "%".
    for (const segment of ["%", "50%", "%zz", "%E0%A4%A"]) {
      expect(parseVehiclePath(segment)).toBeUndefined();
    }
  });
});

describe("vehicleLink", () => {
  it("links to the vehicle page by ID, with an optional anchor", () => {
    expect(vehicleLink(VEHICLE_ID)).toBe(`/vehicle/${VEHICLE_ID}`);
    expect(vehicleLink(VEHICLE_ID, "flag-3")).toBe(`/vehicle/${VEHICLE_ID}#flag-3`);
  });
});
