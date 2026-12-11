// Display wording for ledger values. Plain and factual: records are "reported", never "verified".
import type {
  FlagReasonName,
  OrganisationRoleName,
  RecordTypeName,
  ResolutionName,
} from "@vlh/shared";

/** Record type names as people say them. */
export const RECORD_TYPE_LABELS: Readonly<Record<RecordTypeName, string>> = {
  VehicleReading: "Connected-car reading",
  Service: "Service",
  Inspection: "Inspection",
  Accident: "Accident",
  OwnershipTransfer: "Ownership transfer",
  OdometerReplacement: "Odometer replacement",
};

/** Organisation roles as people say them. */
export const ROLE_LABELS: Readonly<Record<OrganisationRoleName, string>> = {
  MANUFACTURER_ROLE: "Manufacturer",
  GARAGE_ROLE: "Garage",
  INSPECTOR_ROLE: "Inspection centre",
  INSURER_ROLE: "Insurer",
  REGISTRY_ROLE: "Vehicle register",
  CHECKER_ROLE: "Consistency checker",
  REVIEWER_ROLE: "Review desk",
};

/** Flag reasons. */
export const FLAG_REASON_LABELS: Readonly<Record<FlagReasonName, string>> = {
  MileageDecrease: "Mileage decrease",
  ImplausibleRate: "Implausible mileage rate",
  PossibleUnitError: "Possible unit error (miles entered as km)",
  SuspiciousReplacement: "Suspicious odometer replacement",
  Other: "Other",
};

/** Resolutions; "None" means the flag is still open. */
export const RESOLUTION_LABELS: Readonly<Record<ResolutionName, string>> = {
  None: "Open",
  ConfirmedFraud: "Confirmed fraud",
  OdometerReplaced: "Odometer replaced",
  DataEntryError: "Data entry error",
  UnitError: "Unit error",
  Dismissed: "Dismissed",
};

/** Unix seconds as "2026-03-01 10:30 UTC". */
export function formatTime(seconds: number): string {
  return `${new Date(seconds * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

/** Unix seconds as "2026-03-01" (UTC). */
export function formatDate(seconds: number): string {
  return formatTime(seconds).slice(0, 10);
}

/** A number of kilometres with thousands separators. */
export function formatKm(kilometres: number): string {
  return `${kilometres.toLocaleString("en-GB")} km`;
}

/** "1 flag", "2 flags". */
export function countOf(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}
