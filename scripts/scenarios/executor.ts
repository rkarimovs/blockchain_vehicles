// Runs a scenario's steps against a deployment. The seed script and the scenario runner share it.
import {
  DETAILS_SCHEMAS,
  FLAG_REASONS,
  hashDocument,
  RECORD_TYPES,
  RESOLUTIONS,
  roleId,
  vehicleHistoryAbi,
  vehicleIdFromVin,
  type ContentStore,
  type DevOrganisations,
} from "@vlh/shared";
import type { Address, Hex, PublicClient } from "viem";
import type { DevWallet } from "../chain.ts";
import { revertReason, send, submittedRecordId, type ContractCall } from "./contractCalls.ts";
import type { ActorKey, ReplaceStep, ResolveStep, Scenario, Step, SubmitStep } from "./types.ts";

const ZERO_HASH: Hex = `0x${"0".repeat(64)}`;

/** What the executor needs from its caller. */
export interface ExecutionContext {
  publicClient: PublicClient;
  walletFor(accountIndex: number): DevWallet;
  contractAddress: Address;
  organisations: DevOrganisations;
  store: ContentStore;
  consortiumIdKey: string;
  /** Runs after every step; the seed and runner call the checker here (resolution 3.11). */
  afterStep(): Promise<void>;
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
      throw new Error(`${scenario.id} step ${index + 1} (${step.kind}) failed.`, { cause: error });
    }
    await context.afterStep();
  }
  return { vehicleId, recordIds, outcomes };
}

function createStepExecutor(
  context: ExecutionContext,
  vehicleId: Hex,
  recordIds: Map<string, number>,
) {
  const { publicClient, contractAddress, store } = context;

  function walletOf(actor: ActorKey): DevWallet {
    const { organisations } = context;
    if (actor === "admin") return context.walletFor(organisations.adminAccountIndex);
    if (actor === "outsider") return context.walletFor(organisations.outsiderAccountIndex);
    const organisation = organisations.organisations.find((candidate) => candidate.key === actor);
    if (organisation === undefined) throw new Error(`Unknown actor "${actor}".`);
    return context.walletFor(organisation.accountIndex);
  }

  function recordIdOf(label: string): number {
    const recordId = recordIds.get(label);
    if (recordId === undefined) throw new Error(`No record labelled "${label}" yet.`);
    return recordId;
  }

  function documentHashOf(text: string | undefined): Hex {
    return text === undefined ? ZERO_HASH : store.putBytes(new TextEncoder().encode(text));
  }

  function submitCall(step: SubmitStep): ContractCall {
    const detailsHash = store.putJson(DETAILS_SCHEMAS[step.recordType].parse(step.details));
    const correctsRecordId = step.corrects === undefined ? 0 : recordIdOf(step.corrects);
    return {
      functionName: "submitRecord",
      args: [
        vehicleId,
        RECORD_TYPES.indexOf(step.recordType),
        step.mileage !== null,
        step.mileage ?? 0,
        toEventTime(step.at),
        detailsHash,
        documentHashOf(step.document),
        BigInt(correctsRecordId),
      ],
    };
  }

  function replaceCall(step: ReplaceStep): ContractCall {
    const detailsHash = store.putJson(DETAILS_SCHEMAS.OdometerReplacement.parse(step.details));
    return {
      functionName: "recordOdometerReplacement",
      args: [
        vehicleId,
        toEventTime(step.at),
        step.oldReading,
        step.newReading,
        detailsHash,
        documentHashOf(step.document),
      ],
    };
  }

  async function resolveCall(step: ResolveStep): Promise<ContractCall> {
    const flagId = await findFlag(recordIdOf(step.record), step.reason);
    const noteHash = store.putJson({ note: step.note });
    return {
      functionName: "resolveFlag",
      args: [flagId, RESOLUTIONS.indexOf(step.resolution), noteHash],
    };
  }

  async function findFlag(recordId: number, reason: ResolveStep["reason"]): Promise<bigint> {
    const contract = { address: contractAddress, abi: vehicleHistoryAbi } as const;
    const flagIds = await publicClient.readContract({
      ...contract,
      functionName: "getRecordFlagIds",
      args: [BigInt(recordId)],
    });
    for (const flagId of flagIds) {
      const flag = await publicClient.readContract({
        ...contract,
        functionName: "getFlag",
        args: [flagId],
      });
      if (flag.reason === FLAG_REASONS.indexOf(reason)) return flagId;
    }
    throw new Error(`Record ${recordId} has no ${reason} flag to resolve.`);
  }

  async function sendAs(actor: ActorKey, call: ContractCall) {
    return send(publicClient, walletOf(actor), contractAddress, call);
  }

  return async function execute(step: Step): Promise<string> {
    switch (step.kind) {
      case "submit":
      case "replace": {
        const call = step.kind === "submit" ? submitCall(step) : replaceCall(step);
        const recordId = submittedRecordId(await sendAs(step.actor, call));
        recordIds.set(step.label, recordId);
        return `${step.actor} stored "${step.label}" as record ${recordId}`;
      }
      case "resolve":
        await sendAs(step.actor, await resolveCall(step));
        return `${step.actor} resolved ${step.reason} on "${step.record}" as ${step.resolution}`;
      case "expectRevert": {
        const attempt = step.attempt;
        const call = attempt.kind === "submit" ? submitCall(attempt) : await resolveCall(attempt);
        const reason = await revertReason(
          publicClient,
          walletOf(attempt.actor),
          contractAddress,
          call,
        );
        if (reason !== step.error) throw new Error(`Expected ${step.error}, got ${reason}.`);
        return `${attempt.actor} ${attempt.kind} reverted with ${reason}`;
      }
      case "pause":
      case "unpause":
        await sendAs("admin", { functionName: step.kind, args: [] });
        return `admin ${step.kind}d the contract`;
      case "deactivate":
        await sendAs("admin", {
          functionName: "deactivateOrganisation",
          args: [walletOf(step.organisation).account.address],
        });
        return `admin deactivated ${step.organisation}`;
      case "grantRole":
        await sendAs("admin", {
          functionName: "grantRole",
          args: [roleId(step.role), walletOf(step.account).account.address],
        });
        return `admin granted ${step.role} to ${step.account} with grantRole only`;
      case "register":
        await sendAs("admin", {
          functionName: "registerOrganisation",
          args: [
            walletOf(step.account).account.address,
            roleId(step.role),
            step.name,
            step.countryCode,
          ],
        });
        return `admin registered ${step.account} as ${step.name} (${step.role})`;
      case "read": {
        const contract = { address: contractAddress, abi: vehicleHistoryAbi } as const;
        await publicClient.readContract({
          ...contract,
          functionName: "getRecord",
          args: [BigInt(recordIdOf(step.record))],
        });
        return `read "${step.record}"`;
      }
      case "verifyDocument": {
        const record = await publicClient.readContract({
          address: contractAddress,
          abi: vehicleHistoryAbi,
          functionName: "getRecord",
          args: [BigInt(recordIdOf(step.record))],
        });
        const matches =
          record.documentHash === hashDocument(new TextEncoder().encode(step.content));
        if (matches !== step.expectMatch)
          throw new Error(`Document match was ${matches}, expected ${step.expectMatch}.`);
        return `document ${matches ? "matches" : "does not match"} "${step.record}"`;
      }
    }
  };
}

/** ISO date or date-time (UTC) to unix seconds. */
function toEventTime(at: string): bigint {
  const milliseconds = Date.parse(at.includes("T") ? at : `${at}T00:00:00Z`);
  if (Number.isNaN(milliseconds)) throw new Error(`Invalid event time "${at}".`);
  return BigInt(milliseconds / 1000);
}
