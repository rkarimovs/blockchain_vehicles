// Prints the vehicle ID (keyed hash) for a VIN, e.g. to look a vehicle up on-chain with cast.
// Usage: pnpm vehicle-id <VIN>
import { vehicleIdFromVin } from "@vlh/shared";
import { readScriptConfig } from "./config.ts";

const rawVin = process.argv[2];
if (rawVin === undefined) {
  console.error("Usage: pnpm vehicle-id <VIN>");
  process.exit(1);
}

const { CONSORTIUM_ID_KEY } = readScriptConfig();
console.log(vehicleIdFromVin(rawVin, CONSORTIUM_ID_KEY));
