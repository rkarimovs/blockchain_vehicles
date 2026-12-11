// Seeds a fresh local deployment: registers the demo organisations, loads the demo vehicles
// (scenarios listed in config/demo-vehicles.json) and runs the checker after every step, then
// checks every vehicle ended up with exactly its expected flags. Exits non-zero on any mismatch.
// Usage: pnpm contracts:deploy:local && pnpm seed
import { openContentStore, vehicleHistoryAbi, vehicleHistoryDeployment } from "@vlh/shared";
import { rmSync } from "node:fs";
import { connectLocalChain } from "./chain.ts";
import {
  DATA_PATHS,
  demoScenarioIds,
  readChainConfig,
  readCheckerConfig,
  readConsortiumIdKey,
  readDevOrganisations,
} from "./config.ts";
import {
  registerDemoOrganisations,
  ledgerContext,
  runAndCheck,
  type DeploymentSetup,
} from "./scenarios/environment.ts";
import { ALL_SCENARIOS } from "./scenarios/index.ts";

const chain = await connectLocalChain(readChainConfig());
const deployment = vehicleHistoryDeployment(chain.chainId);
const recordCount = await chain.publicClient.readContract({
  address: deployment.vehicleHistory,
  abi: vehicleHistoryAbi,
  functionName: "recordCount",
});
if (recordCount > 0n) {
  throw new Error("The deployment already has records; redeploy with pnpm contracts:deploy:local.");
}

// A fresh deployment starts with a fresh checker cursor.
rmSync(DATA_PATHS.checkerStatePath, { force: true });
const setup: DeploymentSetup = {
  chain,
  contractAddress: deployment.vehicleHistory,
  deploymentBlock: BigInt(deployment.deploymentBlock),
  organisations: readDevOrganisations(),
  store: openContentStore(DATA_PATHS.storeDirectory),
  consortiumIdKey: readConsortiumIdKey(),
  checkerConfig: readCheckerConfig(),
  checkerStatePath: DATA_PATHS.checkerStatePath,
};
await registerDemoOrganisations(setup);
console.log(`Registered ${setup.organisations.organisations.length} organisations.`);

let failures = 0;
for (const scenarioId of demoScenarioIds()) {
  const scenario = ALL_SCENARIOS.find((candidate) => candidate.id === scenarioId);
  if (scenario === undefined) throw new Error(`No scenario defined for ${scenarioId}.`);
  const result = await runAndCheck(scenario, ledgerContext(setup));
  if (result.problems.length > 0) failures += 1;
  const status = result.problems.length === 0 ? "ok  " : "FAIL";
  console.log(
    `${status} ${scenario.id.padEnd(4)} ${String(result.recordCount).padStart(2)} records, ` +
      `${result.flags.length} flags  ${scenario.title}`,
  );
  for (const problem of result.problems) console.log(`       ${problem}`);
}

if (failures > 0) {
  console.error(`${failures} vehicle(s) did not load as expected.`);
  process.exit(1);
}
console.log("All demo vehicles loaded with their expected flags.");
