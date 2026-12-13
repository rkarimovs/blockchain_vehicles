// Everything the seeds and the scenario runner share: registering the demo organisations, the
// checker and reader for a deployment, running one scenario with its flag comparison, and loading
// the demo vehicles.
import { createChecker } from "@vlh/checker";
import {
  createLedgerReader,
  roleId,
  sendContractCall,
  type CheckerConfig,
  type ContentStore,
  type DevOrganisations,
  type VehicleHistory,
} from "@vlh/shared";
import { deployVehicleHistory } from "@vlh/shared/artifact";
import type { Address } from "viem";
import type { LocalChain } from "../chain.ts";
import { demoScenarioIds } from "../config.ts";
import type { ScenarioBackend } from "./backend.ts";
import { runScenario, type ExecutionContext, type ScenarioRun } from "./executor.ts";
import { createLedgerBackend, type LedgerBackendOptions } from "./ledgerBackend.ts";
import { actualFlags, compareFlags, type ActualFlag } from "./expectations.ts";
import { ALL_SCENARIOS } from "./index.ts";
import type { Scenario } from "./types.ts";

/** One deployment prepared for scenarios. */
export interface DeploymentSetup {
  chain: LocalChain;
  contractAddress: Address;
  deploymentBlock: bigint;
  organisations: DevOrganisations;
  store: ContentStore;
  consortiumIdKey: string;
  checkerConfig: CheckerConfig;
  /** Block cursor file for this deployment's checker. */
  checkerStatePath: string;
}

/** The outcome of one scenario. */
export interface ScenarioResult {
  scenario: Scenario;
  /** Step outcomes; ends early if a step failed. */
  outcomes: string[];
  flags: ActualFlag[];
  recordCount: number;
  /** Empty when the scenario passed. */
  problems: string[];
}

/** Registers every organisation in orgs.dev.json (SPEC.md §11) from the admin account. */
export async function registerDemoOrganisations(setup: DeploymentSetup): Promise<void> {
  const { chain, organisations } = setup;
  const admin = chain.walletFor(organisations.adminAccountIndex);
  for (const organisation of organisations.organisations) {
    const account = chain.walletFor(organisation.accountIndex).account.address;
    await sendContractCall(chain.publicClient, admin, setup.contractAddress, {
      functionName: "registerOrganisation",
      args: [account, roleId(organisation.role), organisation.name, organisation.countryCode],
    });
  }
}

/** Settings shared by every fresh deployment. */
export type SharedSetup = Omit<
  DeploymentSetup,
  "contractAddress" | "deploymentBlock" | "checkerStatePath"
>;

/** Deploys a fresh contract from the admin account and registers the demo organisations. */
export async function freshDeployment(
  shared: SharedSetup,
  checkerStatePath: string,
): Promise<DeploymentSetup> {
  const admin = shared.chain.walletFor(shared.organisations.adminAccountIndex);
  const deployed = await deployVehicleHistory(
    admin,
    shared.chain.publicClient,
    admin.account.address,
  );
  const setup = {
    ...shared,
    contractAddress: deployed.address,
    deploymentBlock: deployed.deploymentBlock,
    checkerStatePath,
  };
  await registerDemoOrganisations(setup);
  return setup;
}

/** Builds the ledger backend; the checker runs after every step (resolution 3.11). */
export function ledgerBackendFor(
  setup: DeploymentSetup,
  onReceipt?: LedgerBackendOptions["onReceipt"],
): ScenarioBackend {
  const { chain, organisations } = setup;
  const checkerOrganisation = organisations.organisations.find(
    (entry) => entry.role === "CHECKER_ROLE",
  );
  if (checkerOrganisation === undefined) throw new Error("orgs.dev.json lists no checker.");
  const checker = createChecker({
    publicClient: chain.publicClient,
    walletClient: chain.walletFor(checkerOrganisation.accountIndex),
    contractAddress: setup.contractAddress,
    deploymentBlock: setup.deploymentBlock,
    store: setup.store,
    config: setup.checkerConfig,
    statePath: setup.checkerStatePath,
  });
  return createLedgerBackend({
    publicClient: chain.publicClient,
    walletFor: chain.walletFor,
    contractAddress: setup.contractAddress,
    organisations,
    reader: createLedgerReader(chain.publicClient, setup.contractAddress, setup.deploymentBlock),
    afterStep: async () => void (await checker.processNewEvents()),
    onReceipt,
  });
}

/** The execution context for running scenarios on the ledger deployment in `setup`. */
export function ledgerContext(
  setup: DeploymentSetup,
  onReceipt?: LedgerBackendOptions["onReceipt"],
): ExecutionContext {
  return {
    backend: ledgerBackendFor(setup, onReceipt),
    store: setup.store,
    consortiumIdKey: setup.consortiumIdKey,
  };
}

/** Runs the scenario and compares the vehicle's flags with the expected set. Never throws for a
 * failing step; the failure becomes a problem in the result. */
export async function runAndCheck(
  scenario: Scenario,
  context: ExecutionContext,
): Promise<ScenarioResult> {
  let run: ScenarioRun;
  try {
    run = await runScenario(scenario, context);
  } catch (error) {
    const cause =
      error instanceof Error && error.cause instanceof Error
        ? `: ${error.cause.message.split("\n")[0] ?? ""}`
        : "";
    const message = error instanceof Error ? error.message : String(error);
    return { scenario, outcomes: [], flags: [], recordCount: 0, problems: [`${message}${cause}`] };
  }
  const history: VehicleHistory = await context.backend.readHistory(run.vehicleId);
  const flags = actualFlags(history, run.recordIds);
  return {
    scenario,
    outcomes: run.outcomes,
    flags,
    recordCount: history.records.length,
    problems: compareFlags(scenario, flags),
  };
}

/** The scenarios of the demo vehicles in config/demo-vehicles.json, in that order. */
export function demoScenarios(): Scenario[] {
  return demoScenarioIds().map((scenarioId) => {
    const scenario = ALL_SCENARIOS.find((candidate) => candidate.id === scenarioId);
    if (scenario === undefined) throw new Error(`No scenario defined for ${scenarioId}.`);
    return scenario;
  });
}

/**
 * Loads each scenario's vehicle in `context` and prints one line per vehicle. Returns how many
 * vehicles did not end up with exactly their expected flags.
 */
export async function loadDemoVehicles(
  scenarios: Scenario[],
  context: ExecutionContext,
): Promise<number> {
  let failures = 0;
  for (const scenario of scenarios) {
    const result = await runAndCheck(scenario, context);
    if (result.problems.length > 0) failures += 1;
    const status = result.problems.length === 0 ? "ok  " : "FAIL";
    console.log(
      `${status} ${scenario.id.padEnd(4)} ${String(result.recordCount).padStart(2)} records, ` +
        `${result.flags.length} flags  ${scenario.title}`,
    );
    for (const problem of result.problems) console.log(`       ${problem}`);
  }
  return failures;
}
