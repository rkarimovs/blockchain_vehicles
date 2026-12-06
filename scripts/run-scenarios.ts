// Runs every scenario in SPEC.md §9 on its own fresh deployment, with the checker after every
// step, and writes docs/scenarios.md. Exits non-zero if any scenario fails. The demo deployment
// recorded in packages/shared is not touched.
// Usage: pnpm scenarios (needs Anvil and pnpm contracts:build)
import { openContentStore } from "@vlh/shared";
import { deployVehicleHistory } from "@vlh/shared/artifact";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectLocalChain } from "./chain.ts";
import {
  DATA_PATHS,
  readChainConfig,
  readCheckerConfig,
  readConsortiumIdKey,
  readDevOrganisations,
  REPOSITORY_ROOT,
} from "./config.ts";
import {
  registerDemoOrganisations,
  ledgerContext,
  runAndCheck,
  type ScenarioResult,
} from "./scenarios/environment.ts";
import { ALL_SCENARIOS } from "./scenarios/index.ts";
import { scenarioReport } from "./scenarios/report.ts";

const REPORT_PATH = join(REPOSITORY_ROOT, "docs/scenarios.md");

const chain = await connectLocalChain(readChainConfig());
const organisations = readDevOrganisations();
const admin = chain.walletFor(organisations.adminAccountIndex);
const shared = {
  chain,
  organisations,
  store: openContentStore(DATA_PATHS.storeDirectory),
  consortiumIdKey: readConsortiumIdKey(),
  checkerConfig: readCheckerConfig(),
};
// Each scenario's checker gets its own cursor file, deleted afterwards.
const stateDirectory = mkdtempSync(join(tmpdir(), "vlh-scenarios-"));

const results: ScenarioResult[] = [];
try {
  for (const scenario of ALL_SCENARIOS) {
    const deployed = await deployVehicleHistory(admin, chain.publicClient, admin.account.address);
    const setup = {
      ...shared,
      contractAddress: deployed.address,
      deploymentBlock: deployed.deploymentBlock,
      checkerStatePath: join(stateDirectory, `${scenario.id}.json`),
    };
    await registerDemoOrganisations(setup);
    const result = await runAndCheck(scenario, ledgerContext(setup));
    results.push(result);
    console.log(
      `${result.problems.length === 0 ? "ok  " : "FAIL"} ${scenario.id.padEnd(4)} ${scenario.title}`,
    );
    for (const problem of result.problems) console.log(`       ${problem}`);
  }
} finally {
  rmSync(stateDirectory, { recursive: true, force: true });
}

writeFileSync(REPORT_PATH, scenarioReport(results));
const failed = results.filter((result) => result.problems.length > 0).length;
console.log(
  `Wrote docs/scenarios.md: ${results.length - failed} of ${results.length} scenarios passed.`,
);
if (failed > 0) process.exit(1);
