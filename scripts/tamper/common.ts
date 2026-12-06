// Shared parts of the tamper demonstration: one short history with a rolled-back reading, which
// gets a MileageDecrease flag on both systems, and the result format both demonstrations report.
import type { VehicleHistory } from "@vlh/shared";
import { connectedCarReading, service } from "../scenarios/builders.ts";
import type { Scenario } from "../scenarios/types.ts";

/** The operator rewrites the rollback to this reading, so the history looks clean. */
export const TAMPERED_MILEAGE = 125_000;

/** A reading of 120,000 km, then a service at 60,000 km (flagged by the decrease rule). */
export const TAMPER_SCENARIO: Scenario = {
  id: "T1",
  title: "Operator rewrites a rollback",
  vin: "ZZZDEM0TAMPER0001",
  steps: [
    connectedCarReading("reading", "2023-05-01", 120_000),
    service("rollback", "garageLv", "2023-06-01", 60_000),
  ],
  expectedFlags: [{ record: "rollback", reason: "MileageDecrease", raisedBy: "contract" }],
};

/** What a reader of the system sees for the tampered record. */
export interface RecordView {
  mileage: number | null;
  flags: string[];
}

/** The outcome of one tamper demonstration. */
export interface TamperResult {
  system: "baseline" | "ledger";
  /** The rollback record as the system serves it before the edit. */
  before: RecordView;
  /** The same record after the edit. */
  after: RecordView;
  /** What the operator did. */
  operatorSteps: string[];
  /** Independent traces that still show the original data; empty if none survived. */
  evidence: string[];
  detected: boolean;
}

/** The record's mileage and flag reasons as served by the system. */
export function summarise(history: VehicleHistory, recordId: number): RecordView {
  const record = history.records.find((candidate) => candidate.recordId === recordId);
  return {
    mileage: record?.mileage ?? null,
    flags: history.flags
      .filter((flag) => flag.recordId === recordId)
      .map((flag) => `${flag.reason} (${flag.resolution})`),
  };
}
