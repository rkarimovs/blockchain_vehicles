// Runs a scenario's steps against a backend (ledger or baseline). The seed script, the scenario
// runner and the comparison share it.
import {
  DETAILS_SCHEMAS,
  eventTimeFromIso,
  vehicleIdFromVin,
  type ContentStore,
  type RecordSubmission,
  type ResolutionNote,
} from "@vlh/shared";
import type { Hex } from "viem";
import type { AttemptedWrite, ScenarioBackend } from "./backend.ts";
import { runCheck } from "./checks.ts";
import type { ReplaceStep, ResolveStep, Scenario, Step, SubmitStep } from "./types.ts";

/** What the executor needs from its caller. */
export interface ExecutionContext {
  backend: ScenarioBackend;
  store: ContentStore;
  consortiumIdKey: string;
}

/** The result of running a scenario's steps. */
export interface ScenarioRun {
  vehicleId: Hex;
  /** Record ID for each step label. */
  recordIds: ReadonlyMap<string, number>;
  /** One line per step describing what happened. */
  outcomes: string[];
}

/** Runs every step in order; throws on the first step that does not behave as written. */
export async function runScenario(
  scenario: Scenario,
  context: ExecutionContext,
): Promise<ScenarioRun> {
  const vehicleId = vehicleIdFromVin(scenario.vin, context.consortiumIdKey);
  const recordIds = new Map<string, number>();
  const outcomes: string[] = [];
  const executor = createStepExecutor(context, vehicleId, recordIds);
  for (const [index, step] of scenario.steps.entries()) {
    try {
      outcomes.push(await executor(step));
    } catch (error) {
      throw new Error(`${scenario.id} step ${index + 1} (${step.kind}) failed`, { cause: error });
    }
    await context.backend.afterStep();
  }
  return { vehicleId, recordIds, outcomes };
}

function createStepExecutor(
  context: ExecutionContext,
  vehicleId: Hex,
  recordIds: Map<string, number>,
) {
  const { backend, store } = context;

  function recordIdOf(label: string): number {
    const recordId = recordIds.get(label);
    if (recordId === undefined) throw new Error(`No record labelled "${label}" yet.`);
    return recordId;
  }

  function submission(step: SubmitStep): RecordSubmission {
    return {
      vehicleId,
      recordType: step.recordType,
      mileage: step.mileage,
      eventTime: eventTimeFromIso(step.at),
      detailsHash: store.putJson(DETAILS_SCHEMAS[step.recordType].parse(step.details)),
      documentHash:
        step.document === undefined
          ? null
          : store.putBytes(new TextEncoder().encode(step.document)),
      correctsRecordId: step.corrects === undefined ? 0 : recordIdOf(step.corrects),
    };
  }

  function replacement(step: ReplaceStep) {
    return {
      vehicleId,
      eventTime: eventTimeFromIso(step.at),
      oldReading: step.oldReading,
      newReading: step.newReading,
      detailsHash: store.putJson(DETAILS_SCHEMAS.OdometerReplacement.parse(step.details)),
      documentHash: store.putBytes(new TextEncoder().encode(step.document)),
    };
  }

  async function resolution(step: ResolveStep) {
    const recordId = recordIdOf(step.record);
    const { flags } = await backend.readHistory(vehicleId);
    const flag = flags.find(
      (candidate) => candidate.recordId === recordId && candidate.reason === step.reason,
    );
    if (flag === undefined) throw new Error(`Record ${recordId} has no ${step.reason} flag.`);
    return {
      flagId: flag.flagId,
      resolution: step.resolution,
      noteHash: store.putJson({ note: step.note } satisfies ResolutionNote),
    };
  }

  async function attemptedWrite(attempt: SubmitStep | ResolveStep): Promise<AttemptedWrite> {
    return attempt.kind === "submit"
      ? { kind: "submit", submission: submission(attempt) }
      : { kind: "resolve", ...(await resolution(attempt)) };
  }

  return async function execute(step: Step): Promise<string> {
    switch (step.kind) {
      case "submit":
      case "replace": {
        const recordId =
          step.kind === "submit"
            ? await backend.submit(step.actor, submission(step))
            : await backend.replace(step.actor, replacement(step));
        recordIds.set(step.label, recordId);
        return `${step.actor} stored "${step.label}" as record ${recordId}`;
      }
      case "resolve": {
        const { flagId, resolution: outcome, noteHash } = await resolution(step);
        await backend.resolve(step.actor, flagId, outcome, noteHash);
        return `${step.actor} resolved ${step.reason} on "${step.record}" as ${step.resolution}`;
      }
      case "expectRevert": {
        const { attempt } = step;
        const expected =
          backend.name === "baseline" ? (step.baselineError ?? step.error) : step.error;
        const reason = await backend.attempt(attempt.actor, await attemptedWrite(attempt));
        if (reason !== expected) throw new Error(`Expected ${expected}, got ${String(reason)}.`);
        return `${attempt.actor} ${attempt.kind} was refused with ${reason}`;
      }
      case "pause":
      case "unpause":
        await backend.admin(step);
        return `admin ${step.kind}d submissions`;
      case "deactivate":
        await backend.admin(step);
        return `admin deactivated ${step.organisation}`;
      case "grantRole":
        await backend.admin(step);
        return `admin granted ${step.role} to ${step.account} with grantRole only`;
      case "register":
        await backend.admin(step);
        return `admin registered ${step.account} as ${step.name} (${step.role})`;
      case "read":
      case "verifyDocument":
      case "expectRecord":
      case "expectRecordCount":
      case "expectVehicleState":
        return runCheck(step, { backend, vehicleId, recordIdOf });
    }
  };
}
