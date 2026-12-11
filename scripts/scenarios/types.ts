// Scenario definitions as data (SPEC.md §6.6, §9): who submits what, when, and which flags the
// vehicle must end up with. The executor runs the steps; the seed and the runner share them.
import type {
  FlagReasonName,
  OrganisationRoleName,
  RecordTypeName,
  ResolutionName,
} from "@vlh/shared";

/** An organisation key from config/orgs.dev.json, or the unregistered "admin" / "outsider". */
export type ActorKey = string;

/** Submit a record (or a correction, with `corrects`). */
export interface SubmitStep {
  kind: "submit";
  /** Name other steps and expectations use to refer to this record. */
  label: string;
  actor: ActorKey;
  recordType: Exclude<RecordTypeName, "OdometerReplacement">;
  mileage: number | null;
  /** Event time as an ISO 8601 date or date-time (UTC). */
  at: string;
  /** Off-chain details; validated against the record type's schema before hashing. */
  details: unknown;
  /** Text of a supporting document, stored off-chain and hashed. */
  document?: string;
  /** Label of the original record this step corrects. */
  corrects?: string;
}

/** Record an odometer replacement. */
export interface ReplaceStep {
  kind: "replace";
  label: string;
  actor: ActorKey;
  at: string;
  oldReading: number;
  newReading: number;
  details: unknown;
  document: string;
}

/** A reviewer resolves the flag with `reason` on a record. */
export interface ResolveStep {
  kind: "resolve";
  actor: ActorKey;
  record: string;
  reason: FlagReasonName;
  resolution: ResolutionName;
  note: string;
}

/** An attempt that must be refused with the named custom error, storing nothing. */
export interface ExpectRevertStep {
  kind: "expectRevert";
  attempt: SubmitStep | ResolveStep;
  error: string;
  /** Error the baseline answers with when it differs from the contract's (documented deviation). */
  baselineError?: string;
}

/** Admin actions. */
export type AdminStep =
  | { kind: "pause" }
  | { kind: "unpause" }
  | { kind: "deactivate"; organisation: ActorKey }
  | { kind: "grantRole"; role: OrganisationRoleName; account: ActorKey }
  | {
      kind: "register";
      account: ActorKey;
      role: OrganisationRoleName;
      name: string;
      countryCode: string;
    };

/** Checks that do not change state; each throws if the system does not match. */
export type CheckStep =
  | { kind: "read"; record: string }
  | { kind: "verifyDocument"; record: string; content: string; expectMatch: boolean }
  | {
      kind: "expectRecord";
      record: string;
      /** Organisation (or admin) whose address must be the submitter. */
      submitter?: ActorKey;
      /** Derived odometer epoch of the reading (SPEC.md §4.3). */
      epoch?: number;
      /** Effective mileage: the latest correction's value, or the record's own. */
      effectiveMileage?: number;
      /** Old reading from the OdometerReplaced event. */
      oldOdometerReading?: number;
    }
  /** The vehicle has exactly this many records, so failed attempts stored nothing. */
  | { kind: "expectRecordCount"; count: number }
  /** The on-chain VehicleState still points at this record (rule M3). */
  | { kind: "expectVehicleState"; lastMileageRecord: string; lastMileage: number };

/** One step of a scenario. */
export type Step =
  SubmitStep | ReplaceStep | ResolveStep | ExpectRevertStep | AdminStep | CheckStep;

/** A flag the vehicle must carry at the end of the scenario. */
export interface ExpectedFlag {
  record: string;
  reason: FlagReasonName;
  raisedBy: "contract" | "checker";
  /** Defaults to "None" (open). */
  resolution?: ResolutionName;
  /** When set, the cross-border badge must show (or not). */
  crossBorder?: boolean;
}

/** A scenario from SPEC.md §9. */
export interface Scenario {
  id: string;
  title: string;
  /** Synthetic VIN; demo scenarios take theirs from config/demo-vehicles.json. */
  vin: string;
  steps: Step[];
  /** Every flag the vehicle must end up with; no other flag may exist. */
  expectedFlags: ExpectedFlag[];
  /** Why the scenario does not run on the baseline, when it only tests contract mechanics. */
  baselineSkip?: string;
}
