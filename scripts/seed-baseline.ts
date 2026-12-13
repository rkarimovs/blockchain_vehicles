// Loads the demo vehicles (config/demo-vehicles.json) into the running baseline service through
// its API, with the API keys it wrote on first start, then checks every vehicle ended up with
// exactly its expected flags. Uses the same scenarios and vehicle IDs as the ledger seed, so both
// systems hold the same histories. Exits non-zero on any mismatch.
// Usage: pnpm baseline (in another terminal), then pnpm seed:baseline
import { BaselineRequestError, createBaselineClient, readBaselineCliConfig } from "@vlh/baseline";
import { loadJsonConfig, openContentStore } from "@vlh/shared";
import { z } from "zod";
import { readConsortiumIdKey } from "./config.ts";
import { createBaselineBackend } from "./scenarios/baselineBackend.ts";
import { demoScenarios, loadDemoVehicles } from "./scenarios/environment.ts";

const config = readBaselineCliConfig();
const baseUrl = `http://127.0.0.1:${config.port}`;

/** True if the baseline already holds a record: a second load would duplicate the vehicles. */
async function hasRecords(): Promise<boolean> {
  try {
    await createBaselineClient(baseUrl).record(1);
    return true;
  } catch (error) {
    if (error instanceof BaselineRequestError) {
      if (error.errorName === "RecordNotFound") return false;
      throw error;
    }
    throw new Error(`Could not reach the baseline at ${baseUrl}; start it with pnpm baseline.`, {
      cause: error,
    });
  }
}

if (await hasRecords()) {
  throw new Error(
    "The baseline already has records. To start over, stop it, delete data/baseline.sqlite* " +
      "and data/baseline-keys.json, and run pnpm baseline again.",
  );
}

const backend = createBaselineBackend({
  baseUrl,
  keys: loadJsonConfig(config.keysPath, z.record(z.string(), z.string())),
  organisations: config.organisations,
  network: config.network,
});
const scenarios = demoScenarios();
for (const scenario of scenarios) {
  if (scenario.baselineSkip !== undefined)
    console.log(`skip ${scenario.id.padEnd(4)} ${scenario.baselineSkip}`);
}
const failures = await loadDemoVehicles(
  scenarios.filter((scenario) => scenario.baselineSkip === undefined),
  {
    backend,
    store: openContentStore(config.storeDirectory),
    consortiumIdKey: readConsortiumIdKey(),
  },
);

if (failures > 0) {
  console.error(`${failures} vehicle(s) did not load as expected.`);
  process.exit(1);
}
console.log("All demo vehicles loaded into the baseline with their expected flags.");
