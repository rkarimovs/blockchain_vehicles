// Short builders for scenario steps, so each scenario file reads like the table in SPEC.md §9.
import { SERVICE_WORK_ITEMS, type FlagReasonName, type ResolutionName } from "@vlh/shared";
import type { ActorKey, ReplaceStep, ResolveStep, SubmitStep } from "./types.ts";

type WorkItemCode = keyof typeof SERVICE_WORK_ITEMS;

/** A manufacturer's connected-car reading. */
export function connectedCarReading(
  label: string,
  at: string,
  mileage: number,
  actor: ActorKey = "manufacturerDe",
): SubmitStep {
  return {
    kind: "submit",
    label,
    actor,
    recordType: "VehicleReading",
    mileage,
    at,
    details: { source: "connected-car" },
  };
}

/** A garage service record with work items from the fixed list. */
export function service(
  label: string,
  actor: ActorKey,
  at: string,
  mileage: number,
  codes: WorkItemCode[] = ["oil-change"],
  document?: string,
): SubmitStep {
  const details = {
    workItems: codes.map((code) => ({ code, description: SERVICE_WORK_ITEMS[code] })),
  };
  return {
    kind: "submit",
    label,
    actor,
    recordType: "Service",
    mileage,
    at,
    details,
    ...(document === undefined ? {} : { document }),
  };
}

/** A roadworthiness inspection. */
export function inspection(
  label: string,
  actor: ActorKey,
  at: string,
  mileage: number,
  result: "pass" | "fail" = "pass",
): SubmitStep {
  return {
    kind: "submit",
    label,
    actor,
    recordType: "Inspection",
    mileage,
    at,
    details: { result, defects: [] },
  };
}

/** An insurer's accident record. */
export function accident(
  label: string,
  at: string,
  mileage: number | null,
  severity: "minor" | "major" | "total-loss",
  damageAreas: string[],
): SubmitStep {
  return {
    kind: "submit",
    label,
    actor: "insurerLv",
    recordType: "Accident",
    mileage,
    at,
    details: { severity, damageAreas },
  };
}

/** A register's ownership transfer; never names an owner. */
export function transfer(
  label: string,
  actor: ActorKey,
  at: string,
  countryCode: string,
  transferKind: "domestic" | "export" | "import",
): SubmitStep {
  return {
    kind: "submit",
    label,
    actor,
    recordType: "OwnershipTransfer",
    mileage: null,
    at,
    details: { transferDate: at, countryCode, transferKind },
  };
}

/** A garage's odometer replacement with its supporting document. */
export function replacement(
  label: string,
  actor: ActorKey,
  at: string,
  oldReading: number,
  newReading: number,
  document: string,
): ReplaceStep {
  const details = { oldOdometerReading: oldReading, reason: "instrument-cluster-failure" };
  return { kind: "replace", label, actor, at, oldReading, newReading, details, document };
}

/** A correction by the original submitter: same type, details and event time, new mileage. */
export function correction(label: string, original: SubmitStep, mileage: number): SubmitStep {
  return { ...original, label, mileage, corrects: original.label };
}

/** The review desk resolves a flag. */
export function resolve(
  record: string,
  reason: FlagReasonName,
  resolution: ResolutionName,
  note: string,
): ResolveStep {
  return { kind: "resolve", actor: "reviewer", record, reason, resolution, note };
}
