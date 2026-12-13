// Loads the demo vehicles (config/demo-vehicles.json) into the running baseline service through
// its API, with the API keys it wrote on first start, then checks every vehicle ended up with
// exactly its expected flags. Uses the same scenarios and vehicle IDs as the ledger seed, so both
// systems hold the same histories. Exits non-zero on any mismatch.
// Usage: pnpm baseline (in another terminal), then pnpm seed:baseline
import { demoScenarios, loadDemoVehicles } from "./scenarios/environment.ts";
import { baselineHasRecords, runningBaseline } from "./seedTargets.ts";

const { baseUrl, context } = runningBaseline();
if (await baselineHasRecords(baseUrl)) {
  throw new Error(
    "The baseline already has records. To start over, stop it, delete data/baseline.sqlite* " +
      "and data/baseline-keys.json, and run pnpm baseline again.",
  );
}

const scenarios = demoScenarios();
for (const scenario of scenarios) {
  if (scenario.baselineSkip !== undefined)
    console.log(`skip ${scenario.id.padEnd(4)} ${scenario.baselineSkip}`);
}
const failures = await loadDemoVehicles(
  scenarios.filter((scenario) => scenario.baselineSkip === undefined),
  context,
);

if (failures > 0) {
  console.error(`${failures} vehicle(s) did not load as expected.`);
  process.exit(1);
}
console.log("All demo vehicles loaded into the baseline with their expected flags.");
