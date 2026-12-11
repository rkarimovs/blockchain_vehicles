// Runs the comparison (SPEC.md §10) and writes docs/comparison.md: scenarios on both systems,
// write latency, gas, storage, code size and the tamper test. Uses fresh deployments and throwaway
// baselines; the demo deployment is not touched. Exits non-zero if a scenario fails.
// Writes docs/comparison.md on Anvil and docs/comparison-besu.md on the local Besu network.
// Usage: pnpm compare (needs a local chain, Foundry and pnpm contracts:build)
import { openContentStore } from "@vlh/shared";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { cpus, tmpdir } from "node:os";
import { join, relative } from "node:path";
import { connectLocalChain } from "./chain.ts";
import { measureCodeSize } from "./compare/codeSize.ts";
import { measureFlagGas } from "./compare/flagGas.ts";
import { ledgerNetwork } from "./compare/network.ts";
import { comparisonReport, type ScenarioComparison } from "./compare/report.ts";
import { readOnChainSizes } from "./compare/storageLayout.ts";
import { LOAD_SIZE, runWriteLoad, type ReceiptSink } from "./compare/writeLoad.ts";
import {
  DATA_PATHS,
  readChainConfig,
  readCheckerConfig,
  readConsortiumIdKey,
  readDevOrganisations,
  REPOSITORY_ROOT,
} from "./config.ts";
import { startBaseline } from "./scenarios/baselineBackend.ts";
import {
  freshDeployment,
  ledgerContext,
  runAndCheck,
  type SharedSetup,
} from "./scenarios/environment.ts";
import { ALL_SCENARIOS } from "./scenarios/index.ts";
import { runTamperDemonstrations } from "./tamper-baseline.ts";

const chainConfig = readChainConfig();
const network = ledgerNetwork(chainConfig.chainId);
const shared: SharedSetup = {
  chain: await connectLocalChain(chainConfig),
  organisations: readDevOrganisations(),
  store: openContentStore(DATA_PATHS.storeDirectory),
  consortiumIdKey: readConsortiumIdKey(),
  checkerConfig: readCheckerConfig(),
};
const baselineOptions = { ...shared, network: chainConfig };
const directory = mkdtempSync(join(tmpdir(), "vlh-compare-"));
const statePath = (name: string) => join(directory, `${name}.json`);

async function compareScenarios(): Promise<ScenarioComparison[]> {
  const comparisons: ScenarioComparison[] = [];
  for (const scenario of ALL_SCENARIOS) {
    const setup = await freshDeployment(shared, statePath(scenario.id));
    const ledger = await runAndCheck(scenario, ledgerContext(setup));
    let baseline: ScenarioComparison["baseline"] = "skipped";
    let note = scenario.baselineSkip ?? "";
    if (scenario.baselineSkip === undefined) {
      const instance = await startBaseline(baselineOptions);
      try {
        const result = await runAndCheck(scenario, { ...shared, backend: instance.backend });
        baseline = result.problems.length === 0 ? "pass" : "fail";
        note = [...ledger.problems, ...result.problems].join("; ");
      } finally {
        await instance.close();
      }
    }
    if (scenario.steps.some((step) => step.kind === "expectRevert" && step.baselineError)) {
      note ||=
        "The baseline answers Unauthenticated where the contract says NotRegisteredOrganisation: an unregistered account has no API key.";
    }
    comparisons.push({
      id: scenario.id,
      title: scenario.title,
      ledger: ledger.problems.length === 0 ? "pass" : "fail",
      baseline,
      note,
    });
    console.log(
      `scenario ${scenario.id}: ledger ${comparisons.at(-1)?.ledger}, baseline ${baseline}`,
    );
  }
  return comparisons;
}

async function ledgerLoad() {
  const setup = await freshDeployment(shared, statePath("load"));
  const sink: ReceiptSink = { onReceipt: () => {} };
  const context = ledgerContext(setup, (label, receipt) => sink.onReceipt(label, receipt));
  return runWriteLoad(context.backend, { ...shared, sink });
}

async function baselineLoad() {
  const instance = await startBaseline({
    ...baselineOptions,
    databasePath: join(directory, "load.sqlite"),
  });
  try {
    const bytesBefore = instance.databaseBytes();
    const load = await runWriteLoad(instance.backend, shared);
    const records = Object.values(load).reduce((sum, type) => sum + type.latencies.length, 0);
    return { load, bytesPerRecord: (instance.databaseBytes() - bytesBefore) / records };
  } finally {
    await instance.close();
  }
}

try {
  const scenarios = await compareScenarios();
  console.log(`write load: ${LOAD_SIZE} writes per record type on each system`);
  const ledger = await ledgerLoad();
  const baseline = await baselineLoad();
  const flagGas = await measureFlagGas(await freshDeployment(shared, statePath("gas")));
  console.log("tamper test");
  const tamper = await runTamperDemonstrations();
  const cpu = cpus()[0]?.model ?? "unknown CPU";
  writeFileSync(
    network.reportPath,
    comparisonReport({
      generatedAt: new Date().toISOString().slice(0, 10),
      environment: `Node ${process.version} on ${process.platform}/${process.arch} (${cpu}); ledger on ${network.description}, chain ${chainConfig.chainId}.`,
      network,
      scenarios,
      ledgerLoad: ledger,
      baselineLoad: baseline.load,
      baselineBytesPerRecord: baseline.bytesPerRecord,
      flagGas,
      onChain: readOnChainSizes(),
      codeSize: measureCodeSize(),
      tamper,
    }),
  );
  const failed = scenarios.filter((s) => s.ledger === "fail" || s.baseline === "fail");
  console.log(
    `Wrote ${relative(REPOSITORY_ROOT, network.reportPath)}: ${failed.length} scenario failure(s).`,
  );
  if (failed.length > 0) process.exitCode = 1;
} finally {
  rmSync(directory, { recursive: true, force: true });
}
