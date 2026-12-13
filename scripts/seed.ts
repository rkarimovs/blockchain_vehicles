// Seeds a fresh local deployment: registers the demo organisations, loads the demo vehicles
// (scenarios listed in config/demo-vehicles.json) and runs the checker after every step, then
// checks every vehicle ended up with exactly its expected flags. Exits non-zero on any mismatch.
// Usage: pnpm contracts:deploy:local && pnpm seed
import { openContentStore, vehicleHistoryAbi, vehicleHistoryDeployment } from "@vlh/shared";
import { rmSync } from "node:fs";
import { connectLocalChain } from "./chain.ts";
import {
  DATA_PATHS,
  readChainConfig,
  readCheckerConfig,
  readConsortiumIdKey,
  readDevOrganisations,
} from "./config.ts";
import {
  demoScenarios,
  ledgerContext,
  loadDemoVehicles,
  registerDemoOrganisations,
  type DeploymentSetup,
} from "./scenarios/environment.ts";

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

const failures = await loadDemoVehicles(demoScenarios(), ledgerContext(setup));

if (failures > 0) {
  console.error(`${failures} vehicle(s) did not load as expected.`);
  process.exit(1);
}
console.log("All demo vehicles loaded with their expected flags.");
