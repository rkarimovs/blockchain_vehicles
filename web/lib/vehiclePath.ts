// The vehicle page opens either from a VIN someone typed (search, submission result) or from a
// vehicle ID in a link (flags, review). A vehicle ID is a keyed hash, so a page opened by ID
// cannot show the VIN: the server never stores VINs (SPEC.md §4.1).
import { VEHICLE_ID_PATTERN, vinSchema } from "@vlh/shared";
import type { Hex } from "viem";

/** What the /vehicle/[vehicle] page was opened with. */
export type VehiclePath = { kind: "vin"; vin: string } | { kind: "vehicleId"; vehicleId: Hex };

/** Reads the page's path segment; undefined if it is neither a VIN nor a vehicle ID. */
export function parseVehiclePath(segment: string): VehiclePath | undefined {
  let value: string;
  try {
    value = decodeURIComponent(segment).trim();
  } catch {
    // A malformed escape such as "%zz" is neither a VIN nor a vehicle ID.
    return undefined;
  }
  const lowercase = value.toLowerCase();
  if (VEHICLE_ID_PATTERN.test(lowercase)) return { kind: "vehicleId", vehicleId: lowercase as Hex };
  const vin = vinSchema.safeParse(value);
  return vin.success ? { kind: "vin", vin: vin.data } : undefined;
}

/** Link to a vehicle's page by its vehicle ID, optionally to one record or flag on it. */
export function vehicleLink(vehicleId: Hex, anchor?: string): string {
  return `/vehicle/${vehicleId}${anchor === undefined ? "" : `#${anchor}`}`;
}
