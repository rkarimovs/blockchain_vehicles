// Loads the generated test fleet (scripts/fleet: 30 vehicles with random histories and problems)
// onto the deployment the web app uses, or with --baseline into the running baseline service,
// and checks every vehicle ended up with exactly its expected flags. Vehicles already loaded are
// skipped, so it can run again. Writes config/demo-fleet.json, which the web app lists.
// Stop pnpm checker first: this script runs its own checker after every step, and two checkers
// would race to raise the same flags.
// Usage: pnpm seed, then pnpm seed:fleet (or pnpm seed:baseline, then pnpm seed:fleet --baseline)
import { vehicleIdFromVin } from "@vlh/shared";
import { writeFileSync } from "node:fs";
import { DEMO_FLEET_PATH, readDevOrganisations } from "./config.ts";
import { fleetVehicles, generateFleet, type FleetVehicle } from "./fleet/generate.ts";
import { ledgerContext, loadDemoVehicles } from "./scenarios/environment.ts";
import type { ExecutionContext } from "./scenarios/executor.ts";
import { localDeployment, runningBaseline } from "./seedTargets.ts";

const fleet = generateFleet(readDevOrganisations());
writeFileSync(DEMO_FLEET_PATH, `${JSON.stringify(fleetVehicles(fleet), null, 2)}\n`);

const context = process.argv.includes("--baseline")
  ? runningBaseline().context
  : ledgerContext(await localDeployment());

/** The vehicles that have no records yet; the others were loaded by an earlier run. */
async function notYetLoaded(context: ExecutionContext): Promise<FleetVehicle[]> {
  const pending: FleetVehicle[] = [];
  for (const vehicle of fleet) {
    const vehicleId = vehicleIdFromVin(vehicle.vin, context.consortiumIdKey);
    const history = await context.backend.readHistory(vehicleId);
    if (history.records.length === 0) pending.push(vehicle);
    else console.log(`skip ${vehicle.id}  already loaded`);
  }
  return pending;
}

const failures = await loadDemoVehicles(await notYetLoaded(context), context);
if (failures > 0) {
  console.error(`${failures} vehicle(s) did not load as expected.`);
  process.exit(1);
}
console.log("All fleet vehicles loaded with their expected flags.");
