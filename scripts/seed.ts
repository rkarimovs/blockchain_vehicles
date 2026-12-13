// Seeds a fresh local deployment: registers the demo organisations, loads the demo vehicles
// (scenarios listed in config/demo-vehicles.json) and runs the checker after every step, then
// checks every vehicle ended up with exactly its expected flags. Exits non-zero on any mismatch.
// Usage: pnpm contracts:deploy:local && pnpm seed
import { vehicleHistoryAbi } from "@vlh/shared";
import { rmSync } from "node:fs";
import {
  demoScenarios,
  ledgerContext,
  loadDemoVehicles,
  registerDemoOrganisations,
} from "./scenarios/environment.ts";
import { localDeployment } from "./seedTargets.ts";

const setup = await localDeployment();
const recordCount = await setup.chain.publicClient.readContract({
  address: setup.contractAddress,
  abi: vehicleHistoryAbi,
  functionName: "recordCount",
});
if (recordCount > 0n) {
  throw new Error("The deployment already has records; redeploy with pnpm contracts:deploy:local.");
}

// A fresh deployment starts with a fresh checker cursor.
rmSync(setup.checkerStatePath, { force: true });
await registerDemoOrganisations(setup);
console.log(`Registered ${setup.organisations.organisations.length} organisations.`);

const failures = await loadDemoVehicles(demoScenarios(), ledgerContext(setup));

if (failures > 0) {
  console.error(`${failures} vehicle(s) did not load as expected.`);
  process.exit(1);
}
console.log("All demo vehicles loaded with their expected flags.");
