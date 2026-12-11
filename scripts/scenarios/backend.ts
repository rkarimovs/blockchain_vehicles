// The system a scenario runs against: the ledger (contract on Anvil) or the centralised baseline.
// The executor turns steps into these calls, so both systems run exactly the same scenarios.
import type {
  DevOrganisations,
  LedgerRecord,
  OdometerReplacement,
  RecordSubmission,
  ResolutionName,
  VehicleHistory,
} from "@vlh/shared";
import type { Address, Hex } from "viem";
import type { ActorKey, AdminStep } from "./types.ts";

/** A write that must be refused; the backend reports the error name it was refused with. */
export type AttemptedWrite =
  | { kind: "submit"; submission: RecordSubmission }
  | { kind: "resolve"; flagId: number; resolution: ResolutionName; noteHash: Hex };

/** One system under test. Writes throw if the system refuses them. */
export interface ScenarioBackend {
  readonly name: "ledger" | "baseline";
  submit(actor: ActorKey, submission: RecordSubmission): Promise<number>;
  replace(actor: ActorKey, replacement: OdometerReplacement): Promise<number>;
  resolve(
    actor: ActorKey,
    flagId: number,
    resolution: ResolutionName,
    noteHash: Hex,
  ): Promise<void>;
  /**
   * Tries a write that should be refused. Returns the error name, or undefined if it was
   * accepted. The ledger only simulates it; the baseline has no dry run, so an accepted attempt
   * is stored (and the record-count check then fails).
   */
  attempt(actor: ActorKey, write: AttemptedWrite): Promise<string | undefined>;
  admin(step: AdminStep): Promise<void>;
  addressOf(actor: ActorKey): Address;
  readHistory(vehicleId: Hex): Promise<VehicleHistory>;
  readRecord(recordId: number): Promise<LedgerRecord>;
  vehicleState(vehicleId: Hex): Promise<{ lastMileageRecordId: number; lastMileage: number }>;
  /** Runs after every step: the ledger runs the checker here (resolution 3.11). */
  afterStep(): Promise<void>;
}

/** Anvil account index of an actor: "admin", "outsider" or an organisation key. */
export function accountIndexOf(organisations: DevOrganisations, actor: ActorKey): number {
  if (actor === "admin") return organisations.adminAccountIndex;
  if (actor === "outsider") return organisations.outsiderAccountIndex;
  const organisation = organisations.organisations.find((candidate) => candidate.key === actor);
  if (organisation === undefined) throw new Error(`Unknown actor "${actor}".`);
  return organisation.accountIndex;
}
