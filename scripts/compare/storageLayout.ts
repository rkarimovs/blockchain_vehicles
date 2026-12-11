// On-chain bytes per record, read from the compiler's storage layout (forge inspect) so the numbers
// follow the contract rather than being typed in.
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { z } from "zod";
import { REPOSITORY_ROOT } from "../config.ts";

const layoutSchema = z.object({
  storage: z.array(z.object({ label: z.string(), type: z.string() })),
  types: z.record(z.string(), z.object({ label: z.string(), numberOfBytes: z.string() })),
});

/** Storage bytes the contract uses per record and per vehicle. */
export interface OnChainSizes {
  /** The Record struct (one per record). */
  recordStructBytes: number;
  /** One uint64 entry in the vehicle's record ID list. */
  recordIndexEntryBytes: number;
  /** The VehicleState struct (one per vehicle with a mileage reading). */
  vehicleStateBytes: number;
  /** The Flag struct (one per flag). */
  flagStructBytes: number;
}

/** Reads the VehicleHistory storage layout with forge. */
export function readOnChainSizes(): OnChainSizes {
  const output = execFileSync(
    "forge",
    [
      "inspect",
      "--root",
      join(REPOSITORY_ROOT, "contracts"),
      "VehicleHistory",
      "storageLayout",
      "--json",
    ],
    { encoding: "utf8" },
  );
  const layout = layoutSchema.parse(JSON.parse(output));
  const bytesOf = (label: string) => {
    const entry = Object.values(layout.types).find((type) => type.label === label);
    if (entry === undefined) throw new Error(`Storage layout has no ${label}.`);
    return Number(entry.numberOfBytes);
  };
  return {
    recordStructBytes: bytesOf("struct IVehicleHistory.Record"),
    recordIndexEntryBytes: bytesOf("uint64"),
    vehicleStateBytes: bytesOf("struct IVehicleHistory.VehicleState"),
    flagStructBytes: bytesOf("struct IVehicleHistory.Flag"),
  };
}
