// Regenerates packages/shared/src/generated/vehicleHistoryAbi.ts from the Foundry build.
// Usage: pnpm contracts:export-abi
import { readVehicleHistoryArtifact } from "@vlh/shared/artifact";
import { writeAbiModule } from "./contractArtifact.ts";

writeAbiModule(readVehicleHistoryArtifact().abi);
console.log("Wrote packages/shared/src/generated/vehicleHistoryAbi.ts");
