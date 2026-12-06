import { z } from "zod";
import {
  DAMAGE_AREAS,
  INSPECTION_DEFECTS,
  ODOMETER_REPLACEMENT_REASONS,
  SERVICE_WORK_ITEMS,
} from "./codeLists.ts";
import type { RecordTypeName } from "./contract.ts";
import { MAX_MILEAGE_KM } from "./limits.ts";

// Off-chain detail schemas per record type (SPEC.md §4.2). All objects are strict, so an extra
// field (for example an owner's name) is rejected rather than stored and hashed.

const MAX_NOTE_LENGTH = 200;
const OBD_FAULT_CODE = /^[PCBU][0-9A-F]{4}$/;
const COUNTRY_CODE = /^[A-Z]{2}$/;

type WorkItemCode = keyof typeof SERVICE_WORK_ITEMS;
const workItemCodes = Object.keys(SERVICE_WORK_ITEMS) as [WorkItemCode, ...WorkItemCode[]];

/** Details of a connected-car reading submitted by a manufacturer. */
export const vehicleReadingDetailsSchema = z.strictObject({
  source: z.literal("connected-car"),
  faultCodes: z.array(z.string().regex(OBD_FAULT_CODE)).optional(),
});

/** Details of a garage service record; each work item's description must match the code list. */
export const serviceDetailsSchema = z.strictObject({
  workItems: z
    .array(
      z
        .strictObject({ code: z.enum(workItemCodes), description: z.string() })
        .refine((item) => item.description === SERVICE_WORK_ITEMS[item.code], {
          message: "The description must match the fixed list for this work item code.",
        }),
    )
    .min(1),
  note: z.string().max(MAX_NOTE_LENGTH).optional(),
});

/** Details of a roadworthiness inspection. */
export const inspectionDetailsSchema = z.strictObject({
  result: z.enum(["pass", "fail"]),
  defects: z.array(z.enum(INSPECTION_DEFECTS)),
});

/** Details of an accident record from an insurer. */
export const accidentDetailsSchema = z.strictObject({
  severity: z.enum(["minor", "major", "total-loss"]),
  damageAreas: z.array(z.enum(DAMAGE_AREAS)).min(1),
});

/** Details of an ownership transfer; never includes owner identities. */
export const ownershipTransferDetailsSchema = z.strictObject({
  transferDate: z.iso.date(),
  countryCode: z.string().regex(COUNTRY_CODE),
  transferKind: z.enum(["domestic", "export", "import"]),
});

/** Details of an odometer replacement; the new reading is the record's on-chain mileage. */
export const odometerReplacementDetailsSchema = z.strictObject({
  oldOdometerReading: z.number().int().min(0).max(MAX_MILEAGE_KM),
  reason: z.enum(ODOMETER_REPLACEMENT_REASONS),
});

/** The details schema for each record type, so callers can validate details before hashing. */
export const DETAILS_SCHEMAS = {
  VehicleReading: vehicleReadingDetailsSchema,
  Service: serviceDetailsSchema,
  Inspection: inspectionDetailsSchema,
  Accident: accidentDetailsSchema,
  OwnershipTransfer: ownershipTransferDetailsSchema,
  OdometerReplacement: odometerReplacementDetailsSchema,
} as const satisfies Record<RecordTypeName, z.ZodType>;
