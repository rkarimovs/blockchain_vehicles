// Seeds a fresh local deployment: registers the demo organisations, loads the demo vehicles
// (scenarios listed in config/demo-vehicles.json) and runs the checker after every step, then
// checks every vehicle ended up with exactly its expected flags. Exits non-zero on any mismatch.
// Usage: pnpm contracts:deploy:local && pnpm seed
import { createChecker } from "@vlh/checker";
import {
  createLedgerReader,
  openContentStore,
  roleId,
  vehicleHistoryAbi,
  vehicleHistoryDeployment,
} from "@vlh/shared";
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
import { compareFlags } from "./scenarios/expectations.ts";
import { runScenario } from "./scenarios/executor.ts";
import { ALL_SCENARIOS } from "./scenarios/index.ts";

const chain = await connectLocalChain(readChainConfig());
const deployment = vehicleHistoryDeployment(chain.chainId);
const contract = { address: deployment.vehicleHistory, abi: vehicleHistoryAbi } as const;
const organisations = readDevOrganisations();
const store = openContentStore(DATA_PATHS.storeDirectory);

if ((await chain.publicClient.readContract({ ...contract, functionName: "recordCount" })) > 0n) {
  throw new Error("The deployment already has records; redeploy with pnpm contracts:deploy:local.");
}

const admin = chain.walletFor(organisations.adminAccountIndex);
for (const organisation of organisations.organisations) {
  const hash = await admin.writeContract({
    ...contract,
    functionName: "registerOrganisation",
    args: [
      chain.walletFor(organisation.accountIndex).account.address,
      roleId(organisation.role),
      organisation.name,
      organisation.countryCode,
    ],
  });
  await chain.publicClient.waitForTransactionReceipt({ hash });
}
console.log(`Registered ${organisations.organisations.length} organisations.`);

const checkerOrganisation = organisations.organisations.find(
  (entry) => entry.role === "CHECKER_ROLE",
);
if (checkerOrganisation === undefined) throw new Error("orgs.dev.json lists no checker.");
// A fresh deployment starts with a fresh checker cursor.
rmSync(DATA_PATHS.checkerStatePath, { force: true });
const checker = createChecker({
  publicClient: chain.publicClient,
  walletClient: chain.walletFor(checkerOrganisation.accountIndex),
  contractAddress: deployment.vehicleHistory,
  deploymentBlock: BigInt(deployment.deploymentBlock),
  store,
  config: readCheckerConfig(),
  statePath: DATA_PATHS.checkerStatePath,
});

const reader = createLedgerReader(
  chain.publicClient,
  deployment.vehicleHistory,
  BigInt(deployment.deploymentBlock),
);
const consortiumIdKey = readConsortiumIdKey();
let failures = 0;
for (const scenarioId of demoScenarioIds()) {
  const scenario = ALL_SCENARIOS.find((candidate) => candidate.id === scenarioId);
  if (scenario === undefined) throw new Error(`No scenario defined for ${scenarioId}.`);
  const run = await runScenario(scenario, {
    publicClient: chain.publicClient,
    walletFor: chain.walletFor,
    contractAddress: deployment.vehicleHistory,
    organisations,
    store,
    consortiumIdKey,
    afterStep: async () => void (await checker.processNewEvents()),
  });
  const history = await reader.readVehicleHistory(run.vehicleId);
  const problems = compareFlags(scenario, history, run.recordIds);
  failures += problems.length === 0 ? 0 : 1;
  const status = problems.length === 0 ? "ok  " : "FAIL";
  console.log(
    `${status} ${scenario.id.padEnd(4)} ${String(history.records.length).padStart(2)} records, ` +
      `${history.flags.length} flags  ${run.vehicleId}  ${scenario.title}`,
  );
  for (const problem of problems) console.log(`       ${problem}`);
}

if (failures > 0) {
  console.error(`${failures} vehicle(s) did not end up with their expected flags.`);
  process.exit(1);
}
console.log("All demo vehicles loaded with their expected flags.");
