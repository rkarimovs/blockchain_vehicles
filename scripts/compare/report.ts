// Renders docs/comparison.md from the measurements (SPEC.md §10). Numbers come only from the run;
// the qualitative table is a draft for the team to review.
import { RECORD_TYPES } from "@vlh/shared";
import type { TamperResult } from "../tamper/common.ts";
import type { ComponentSize } from "./codeSize.ts";
import type { FlagGas } from "./flagGas.ts";
import type { LedgerNetwork } from "./network.ts";
import { QUALITATIVE_ROWS, SETUP_STEPS } from "./qualitative.ts";
import type { OnChainSizes } from "./storageLayout.ts";
import { LOAD_SIZE, type LoadResult } from "./writeLoad.ts";

/** One scenario's outcome on both systems. */
export interface ScenarioComparison {
  id: string;
  title: string;
  ledger: "pass" | "fail";
  baseline: "pass" | "fail" | "skipped";
  note: string;
}

/** Everything the report shows. */
export interface ComparisonData {
  generatedAt: string;
  environment: string;
  network: LedgerNetwork;
  scenarios: ScenarioComparison[];
  ledgerLoad: LoadResult;
  baselineLoad: LoadResult;
  /** Database growth during the baseline load, divided by the records written. */
  baselineBytesPerRecord: number;
  flagGas: FlagGas;
  onChain: OnChainSizes;
  codeSize: ComponentSize[];
  tamper: TamperResult[];
}

const mean = (values: readonly number[]) =>
  values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
/** Nearest-rank 95th percentile. */
const p95 = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)] ?? 0;
};
const ms = (value: number) => value.toFixed(2);
const int = (value: number | bigint) => Number(value).toLocaleString("en-GB");
const bigints = (values: readonly bigint[]) => values.map(Number);

function scenarioSection(data: ComparisonData): string[] {
  const passed = (system: "ledger" | "baseline") =>
    data.scenarios.filter((scenario) => scenario[system] === "pass").length;
  const run = data.scenarios.filter((scenario) => scenario.baseline !== "skipped").length;
  return [
    "## 1. Scenario results",
    "",
    `Ledger: ${passed("ledger")} of ${data.scenarios.length} passed. Baseline: ${passed("baseline")} of ${run} run passed (${data.scenarios.length - run} skipped as contract mechanics).`,
    "",
    "| Scenario | Ledger | Baseline | Note |",
    "| --- | --- | --- | --- |",
    ...data.scenarios.map(
      (s) => `| ${s.id} ${s.title} | ${s.ledger} | ${s.baseline} | ${s.note || " "} |`,
    ),
  ];
}

function latencySection(data: ComparisonData): string[] {
  return [
    "## 2. Write latency",
    "",
    `${LOAD_SIZE} writes per record type on each system, timed by the client from request to confirmed result (milliseconds). ${data.network.latencyNote} The baseline runs the shared checker inside each write; the ledger's checker runs afterwards and is not timed.`,
    "",
    "| Record type | Ledger mean | Ledger p95 | Baseline mean | Baseline p95 |",
    "| --- | ---: | ---: | ---: | ---: |",
    ...RECORD_TYPES.map((type) => {
      const ledger = data.ledgerLoad[type].latencies;
      const baseline = data.baselineLoad[type].latencies;
      return `| ${type} | ${ms(mean(ledger))} | ${ms(p95(ledger))} | ${ms(mean(baseline))} | ${ms(p95(baseline))} |`;
    }),
  ];
}

function gasSection(data: ComparisonData): string[] {
  const { flagGas } = data;
  return [
    "## 3. Gas (ledger)",
    "",
    "Gas used per write, a cost proxy for a future network (the local and private networks charge no fees). The first record of a vehicle costs more because it creates the vehicle's index and state.",
    "",
    "| Record type | Mean | Min | Max |",
    "| --- | ---: | ---: | ---: |",
    ...RECORD_TYPES.map((type) => {
      const gas = bigints(data.ledgerLoad[type].gas);
      return `| ${type} | ${int(Math.round(mean(gas)))} | ${int(Math.min(...gas))} | ${int(Math.max(...gas))} |`;
    }),
    "",
    "| Flag operation | Gas |",
    "| --- | ---: |",
    `| raiseFlag (checker) | ${int(flagGas.raiseFlag)} |`,
    `| resolveFlag (review desk) | ${int(flagGas.resolveFlag)} |`,
    `| Service submission, reading rises | ${int(flagGas.plainSubmission)} |`,
    `| Service submission, reading falls (contract raises MileageDecrease, M2) | ${int(flagGas.decreaseSubmission)} |`,
    `| Extra cost of the M2 flag | ${int(flagGas.decreaseSubmission - flagGas.plainSubmission)} |`,
  ];
}

function storageSection(data: ComparisonData): string[] {
  const { onChain } = data;
  const all = RECORD_TYPES.flatMap((type) => data.ledgerLoad[type].logBytes);
  const store = RECORD_TYPES.flatMap((type) => data.baselineLoad[type].storeBytes);
  const onChainPerRecord = onChain.recordStructBytes + onChain.recordIndexEntryBytes;
  return [
    "## 4. Storage per record",
    "",
    "| | Ledger | Baseline |",
    "| --- | ---: | ---: |",
    `| Structured data | ${onChainPerRecord} B contract storage (Record ${onChain.recordStructBytes} B + index entry ${onChain.recordIndexEntryBytes} B) | ${int(Math.round(data.baselineBytesPerRecord))} B SQLite (record row, audit entry, indexes; measured file growth) |`,
    `| Event logs | ${int(Math.round(mean(all)))} B mean per write (topics and data) | none |`,
    `| Off-chain store (details JSON and documents) | ${int(Math.round(mean(store)))} B mean | same store, same bytes |`,
    "",
    `Per vehicle the ledger also keeps a ${onChain.vehicleStateBytes} B VehicleState; each flag adds a ${onChain.flagStructBytes} B Flag struct. Every node holds a full copy of the ledger data, so total storage grows with the number of nodes; the baseline keeps one copy plus backups.`,
  ];
}

const countNeeded = (system: "ledger" | "baseline") =>
  SETUP_STEPS.filter((step) => !step[system].startsWith("not needed")).length;

function codeSection(data: ComparisonData): string[] {
  return [
    "## 5. Code size and setup",
    "",
    "Non-blank lines in source and test files.",
    "",
    "| Component | Used by | Source lines | Test lines |",
    "| --- | --- | ---: | ---: |",
    ...data.codeSize.map(
      (c) => `| ${c.component} | ${c.system} | ${int(c.sourceLines)} | ${int(c.testLines)} |`,
    ),
    "",
    "| Setup step | Ledger | Baseline |",
    "| --- | --- | --- |",
    ...SETUP_STEPS.map((step) => `| ${step.step} | ${step.ledger} | ${step.baseline} |`),
    "",
    `Steps after installation: ledger ${countNeeded("ledger")}, baseline ${countNeeded("baseline")}.`,
  ];
}

function tamperSection(data: ComparisonData): string[] {
  const view = (v: TamperResult["before"]) =>
    `${v.mileage === null ? "no" : int(v.mileage)} km; ${v.flags.length === 0 ? "no flags" : v.flags.join(", ")}`;
  return [
    "## 6. Tamper test",
    "",
    "An operator rewrites a rolled-back reading (60,000 km after 120,000 km) and hides its MileageDecrease flag (`pnpm tamper`).",
    "",
    `| | ${data.tamper.map((result) => SYSTEM_NAMES[result.system]).join(" | ")} |`,
    `| --- | ${data.tamper.map(() => "---").join(" | ")} |`,
    ...(["before", "after"] as const).map(
      (key) => `| Served ${key} | ${data.tamper.map((result) => view(result[key])).join(" | ")} |`,
    ),
    `| Operator actions | ${data.tamper.map((r) => r.operatorSteps.join("; ")).join(" | ")} |`,
    `| Trace left | ${data.tamper.map((r) => (r.detected ? r.evidence.join("; ") : "none: the audit log was edited too")).join(" | ")} |`,
    "",
    data.network.canRewriteStorage ? LEDGER_TAMPER_NOTE : MULTI_NODE_TAMPER_NOTE,
  ];
}

const SYSTEM_NAMES: Record<TamperResult["system"], string> = {
  baseline: "Baseline",
  ledger: "Ledger",
};

const LEDGER_TAMPER_NOTE =
  "Through the contract the edit is impossible: no function changes or deletes a record (rule G3). The ledger edit above bypasses the contract by rewriting the storage of the only node, which whoever runs a single local Anvil node can do. It does not rewrite history: the submitting transaction and its events still contradict the served values, and with several independent nodes the edit would exist on one node only, whose state would no longer match the others'. The baseline keeps no such independent record.";

const MULTI_NODE_TAMPER_NOTE =
  "Only the baseline half runs on this network. Through the contract the edit is impossible: no function changes or deletes a record (rule G3). The ledger half of `pnpm tamper` bypasses the contract with Anvil's anvil_setStorageAt, which a Besu node does not offer; see docs/comparison.md for that run. On this network an operator would have to edit one validator's database by hand. That changes one copy out of four: the other three still serve the original record, and the edited node's state no longer matches the state roots in the block headers that all four share. The baseline keeps no such independent copy.";

/** The full report. */
export function comparisonReport(data: ComparisonData): string {
  return [
    "# Comparison: ledger versus shared database",
    "",
    `Generated by \`pnpm compare\` on ${data.generatedAt}. ${data.environment}`,
    "",
    `Both systems run the same scenarios and rules: the ledger is the VehicleHistory contract on ${data.network.description}, with the checker service; the baseline is the Fastify and SQLite service with per-organisation API keys and the same shared checker rules. Records are reported by organisations in both systems; neither system can tell whether a report is true.`,
    "",
    ...scenarioSection(data),
    "",
    ...latencySection(data),
    "",
    ...gasSection(data),
    "",
    ...storageSection(data),
    "",
    ...codeSection(data),
    "",
    ...tamperSection(data),
    "",
    "## 7. Trust and governance (draft for the team to review)",
    "",
    "| Aspect | Ledger | Shared database |",
    "| --- | --- | --- |",
    ...QUALITATIVE_ROWS.map((row) => `| ${row.aspect} | ${row.ledger} | ${row.baseline} |`),
    "",
  ].join("\n");
}
