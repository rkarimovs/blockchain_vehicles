import type { Address, Hex } from "viem";
import type {
  FlagReasonName,
  OrganisationRoleName,
  RecordTypeName,
  ResolutionName,
} from "./contract.ts";

// Domain view of on-chain data, decoded and validated once at the chain boundary (ledgerReader.ts).

/** One record as stored on-chain, plus the old reading of an odometer replacement (from its event). */
export interface LedgerRecord {
  recordId: number;
  vehicleId: Hex;
  recordType: RecordTypeName;
  submitter: Address;
  eventTime: number;
  submittedAt: number;
  /** 0 unless this record is a correction. */
  correctsRecordId: number;
  /** Kilometres, or null when the record carries no mileage. */
  mileage: number | null;
  /** Epoch at submission time; use derived epochs for comparisons (SPEC.md §4.3). */
  odometerEpochAtSubmission: number;
  detailsHash: Hex;
  /** null when no document was attached. */
  documentHash: Hex | null;
  /** Stated old odometer reading; only set for odometer replacements. */
  oldOdometerReading: number | null;
}

/** One flag as stored on-chain. */
export interface LedgerFlag {
  flagId: number;
  recordId: number;
  reason: FlagReasonName;
  raisedBy: Address;
  /** True when the contract itself raised the flag (rule M2). */
  raisedByContract: boolean;
  evidenceHash: Hex | null;
  raisedAt: number;
  /** "None" while the flag is open. */
  resolution: ResolutionName;
  resolvedBy: Address | null;
  resolutionNoteHash: Hex | null;
  resolvedAt: number | null;
}

/** A registry entry. */
export interface OrganisationInfo {
  account: Address;
  name: string;
  countryCode: string;
  role: OrganisationRoleName;
  active: boolean;
  registeredAt: number;
}

/** Everything known about one vehicle: its records, their flags and the submitting organisations. */
export interface VehicleHistory {
  vehicleId: Hex;
  /** In record ID order. */
  records: LedgerRecord[];
  flags: LedgerFlag[];
  /** Keyed by lowercase submitter address. */
  organisations: Readonly<Record<string, OrganisationInfo>>;
}
