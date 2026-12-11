import { keccak256, stringToBytes, type Hex } from "viem";

// TypeScript mirrors of the VehicleHistory contract's enums, roles and record type → role
// mapping. Solidity is the source of truth (ADR-0003); tests check these against the build.

/** Record types, in Solidity enum order (index = on-chain value). */
export const RECORD_TYPES = [
  "VehicleReading",
  "Service",
  "Inspection",
  "Accident",
  "OwnershipTransfer",
  "OdometerReplacement",
] as const;
/** Name of a record type. */
export type RecordTypeName = (typeof RECORD_TYPES)[number];

/** Flag reasons, in Solidity enum order. */
export const FLAG_REASONS = [
  "MileageDecrease",
  "ImplausibleRate",
  "PossibleUnitError",
  "SuspiciousReplacement",
  "Other",
] as const;
/** Name of a flag reason. */
export type FlagReasonName = (typeof FLAG_REASONS)[number];

/** Resolutions, in Solidity enum order; "None" means the flag is open. */
export const RESOLUTIONS = [
  "None",
  "ConfirmedFraud",
  "OdometerReplaced",
  "DataEntryError",
  "UnitError",
  "Dismissed",
] as const;
/** Name of a resolution. */
export type ResolutionName = (typeof RESOLUTIONS)[number];

/** Organisation roles accepted by `registerOrganisation`, by constant name. */
export const ORGANISATION_ROLES = [
  "MANUFACTURER_ROLE",
  "GARAGE_ROLE",
  "INSPECTOR_ROLE",
  "INSURER_ROLE",
  "REGISTRY_ROLE",
  "CHECKER_ROLE",
  "REVIEWER_ROLE",
] as const;
/** Name of an organisation role constant. */
export type OrganisationRoleName = (typeof ORGANISATION_ROLES)[number];

/** On-chain role identifier: keccak256 of the constant's name, as in the contract. */
export function roleId(role: OrganisationRoleName): Hex {
  return keccak256(stringToBytes(role));
}

/** The role allowed to submit each record type (mirror of `requiredRole`). */
export const REQUIRED_ROLE: Readonly<Record<RecordTypeName, OrganisationRoleName>> = {
  VehicleReading: "MANUFACTURER_ROLE",
  Service: "GARAGE_ROLE",
  Inspection: "INSPECTOR_ROLE",
  Accident: "INSURER_ROLE",
  OwnershipTransfer: "REGISTRY_ROLE",
  OdometerReplacement: "GARAGE_ROLE",
};

/** Whether a record type must carry a mileage reading (mirror of rule V3 in the contract). */
export const MILEAGE_REQUIRED: Readonly<Record<RecordTypeName, boolean>> = {
  VehicleReading: true,
  Service: true,
  Inspection: true,
  Accident: false,
  OwnershipTransfer: false,
  OdometerReplacement: true,
};
