// Synthetic vehicle histories for the vehicle page's unit tests (timeline and mileage chart).
import type { LedgerFlag, LedgerRecord, OrganisationInfo, VehicleHistory } from "@vlh/shared";
import type { Address } from "viem";

export const DAY = 86_400;
const BASE_TIME = 1_600_000_000;
export const MANUFACTURER_DE: Address = "0x00000000000000000000000000000000000000d1";
const GARAGE_LV: Address = "0x00000000000000000000000000000000000000a2";
const CONTRACT: Address = "0x00000000000000000000000000000000000000cc";

function organisation(account: Address, countryCode: string): OrganisationInfo {
  const role = countryCode === "DE" ? "MANUFACTURER_ROLE" : "GARAGE_ROLE";
  return { account, name: `Org ${countryCode}`, countryCode, role, active: true, registeredAt: 1 };
}

/** A Latvian garage's service record at 10,000 km, `days` after a fixed base time. */
export function record(
  recordId: number,
  days: number,
  overrides: Partial<LedgerRecord> = {},
): LedgerRecord {
  return {
    recordId,
    vehicleId: `0x${"11".repeat(32)}`,
    recordType: "Service",
    submitter: GARAGE_LV,
    eventTime: BASE_TIME + days * DAY,
    submittedAt: BASE_TIME,
    correctsRecordId: 0,
    mileage: 10_000,
    odometerEpochAtSubmission: 0,
    detailsHash: `0x${"22".repeat(32)}`,
    documentHash: null,
    oldOdometerReading: null,
    ...overrides,
  };
}

/** An open mileage-decrease flag raised by the contract on `recordId`. */
export function decreaseFlag(
  flagId: number,
  recordId: number,
  overrides: Partial<LedgerFlag> = {},
): LedgerFlag {
  return {
    flagId,
    recordId,
    reason: "MileageDecrease",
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

/** A history with the given records and flags, reported by a German manufacturer and a Latvian garage. */
export function history(records: LedgerRecord[], flags: LedgerFlag[] = []): VehicleHistory {
  return {
    vehicleId: `0x${"11".repeat(32)}`,
    records,
    flags,
    organisations: {
      [MANUFACTURER_DE]: organisation(MANUFACTURER_DE, "DE"),
      [GARAGE_LV]: organisation(GARAGE_LV, "LV"),
    },
  };
}
