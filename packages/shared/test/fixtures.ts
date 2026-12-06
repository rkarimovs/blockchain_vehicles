import type { Address } from "viem";
import type {
  LedgerFlag,
  LedgerRecord,
  OrganisationInfo,
  VehicleHistory,
} from "../src/ledgerTypes.ts";

// Builders for rule-engine tests. Fixed timestamps keep tests deterministic.

export const DAY = 86_400;
export const BASE_TIME = 1_600_000_000;
export const VEHICLE_ID = `0x${"11".repeat(32)}` as const;

export const MANUFACTURER_DE: Address = "0x00000000000000000000000000000000000000d1";
export const GARAGE_LV: Address = "0x00000000000000000000000000000000000000a2";
export const INSPECTOR_LV: Address = "0x00000000000000000000000000000000000000a4";
export const CONTRACT: Address = "0x00000000000000000000000000000000000000cc";
export const CHECKER: Address = "0x00000000000000000000000000000000000000c9";

const ORGANISATIONS: Record<string, OrganisationInfo> = {
  [MANUFACTURER_DE]: organisation(MANUFACTURER_DE, "MANUFACTURER_ROLE", "DE"),
  [GARAGE_LV]: organisation(GARAGE_LV, "GARAGE_ROLE", "LV"),
  [INSPECTOR_LV]: organisation(INSPECTOR_LV, "INSPECTOR_ROLE", "LV"),
};

function organisation(
  account: Address,
  role: OrganisationInfo["role"],
  countryCode: string,
): OrganisationInfo {
  return { account, name: `Org ${countryCode}`, countryCode, role, active: true, registeredAt: 1 };
}

let nextRecordId = 1;

/** Resets record IDs so each test starts at 1. Call in beforeEach. */
export function resetIds(): void {
  nextRecordId = 1;
}

/** A garage service reading `days` after BASE_TIME. */
export function reading(
  mileage: number,
  days: number,
  overrides: Partial<LedgerRecord> = {},
): LedgerRecord {
  return {
    recordId: nextRecordId++,
    vehicleId: VEHICLE_ID,
    recordType: "Service",
    submitter: GARAGE_LV,
    eventTime: BASE_TIME + days * DAY,
    submittedAt: BASE_TIME,
    correctsRecordId: 0,
    mileage,
    odometerEpochAtSubmission: 0,
    detailsHash: `0x${"22".repeat(32)}`,
    documentHash: null,
    oldOdometerReading: null,
    ...overrides,
  };
}

/** An odometer replacement `days` after BASE_TIME. */
export function replacement(oldReading: number, newReading: number, days: number): LedgerRecord {
  return reading(newReading, days, {
    recordType: "OdometerReplacement",
    oldOdometerReading: oldReading,
    documentHash: `0x${"33".repeat(32)}`,
  });
}

/** A correction of `original` with a new mileage. */
export function correction(original: LedgerRecord, mileage: number): LedgerRecord {
  return reading(mileage, 0, {
    eventTime: original.eventTime,
    correctsRecordId: original.recordId,
    submitter: original.submitter,
    recordType: original.recordType,
  });
}

/** An open flag on `recordId`. */
export function flag(
  recordId: number,
  reason: LedgerFlag["reason"],
  overrides: Partial<LedgerFlag> = {},
): LedgerFlag {
  return {
    flagId: recordId * 10,
    recordId,
    reason,
    raisedBy: CONTRACT,
    raisedByContract: true,
    evidenceHash: null,
    raisedAt: BASE_TIME,
    resolution: "None",
    resolvedBy: null,
    resolutionNoteHash: null,
    resolvedAt: null,
    ...overrides,
  };
}

/** A vehicle history with the fixture organisations. */
export function historyOf(records: LedgerRecord[], flags: LedgerFlag[] = []): VehicleHistory {
  return { vehicleId: VEHICLE_ID, records, flags, organisations: ORGANISATIONS };
}
