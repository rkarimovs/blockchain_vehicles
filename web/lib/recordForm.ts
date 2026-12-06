// Turns the submission form into a record or an odometer replacement. Validates with the shared
// detail schemas, so the portal accepts exactly what the scenarios and the checker accept.
import {
  DETAILS_SCHEMAS,
  eventTimeFromIso,
  MAX_MILEAGE_KM,
  normaliseVin,
  RECORD_TYPES,
  SERVICE_WORK_ITEMS,
  type RecordTypeName,
} from "@vlh/shared";
import { z } from "zod";

/** A validated submission, ready to hash and send. */
export type RecordForm =
  | {
      kind: "record";
      vin: string;
      recordType: Exclude<RecordTypeName, "OdometerReplacement">;
      mileage: number | null;
      eventTime: number;
      details: unknown;
      correctsRecordId: number;
    }
  | {
      kind: "replacement";
      vin: string;
      eventTime: number;
      oldReading: number;
      newReading: number;
      details: unknown;
    };

/** Plain messages for detail fields; other problems fall back to the schema's message. */
const FIELD_MESSAGES: Readonly<Record<string, string>> = {
  faultCodes: "Fault codes look like P0301: a letter P, C, B or U and four hex digits.",
  workItems: "Choose at least one work item.",
  note: "Keep the note under 200 characters.",
  result: "Choose pass or fail.",
  defects: "Choose defects from the list.",
  severity: "Choose a severity.",
  damageAreas: "Choose at least one damaged area.",
  transferDate: "Enter the transfer date.",
  countryCode: "Enter a two-letter country code, for example LV.",
  transferKind: "Choose domestic, export or import.",
  oldOdometerReading: "Enter the old odometer's last reading in kilometres.",
  reason: "Choose a replacement reason.",
};

const wholeNumberOrEmpty = (message: string) =>
  z
    .string()
    .regex(/^\d*$/, message)
    .transform((text) => (text === "" ? null : Number(text)));

const commonSchema = z.object({
  vin: z.string().transform((raw, context) => {
    try {
      return normaliseVin(raw);
    } catch {
      context.addIssue({ code: "custom", message: "Enter a valid 17-character VIN." });
      return z.NEVER;
    }
  }),
  recordType: z.enum(RECORD_TYPES, "Choose a record type."),
  // A datetime-local value, read as UTC.
  eventTime: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Enter the event date and time.")
    .transform((value) => eventTimeFromIso(`${value}:00Z`)),
  mileage: wholeNumberOrEmpty("Mileage must be a whole number of kilometres.").refine(
    (value) => value === null || value <= MAX_MILEAGE_KM,
    "Mileage is too large.",
  ),
  corrects: wholeNumberOrEmpty("The corrected record ID must be a number."),
});

/** Reads the details fields for `recordType` into the shape its schema expects. */
function rawDetails(recordType: RecordTypeName, form: FormData): unknown {
  const text = (name: string) => String(form.get(name) ?? "").trim();
  const list = (name: string) => form.getAll(name).map(String);
  switch (recordType) {
    case "VehicleReading": {
      const faultCodes = text("faultCodes")
        .toUpperCase()
        .split(/[\s,]+/)
        .filter(Boolean);
      return { source: "connected-car", ...(faultCodes.length > 0 ? { faultCodes } : {}) };
    }
    case "Service": {
      const workItems = list("workItems").map((code) => ({
        code,
        // The schema checks code and description together, so an unknown code fails there.
        description: (SERVICE_WORK_ITEMS as Record<string, string>)[code] ?? "",
      }));
      return { workItems, ...(text("note") === "" ? {} : { note: text("note") }) };
    }
    case "Inspection":
      return { result: text("result"), defects: list("defects") };
    case "Accident":
      return { severity: text("severity"), damageAreas: list("damageAreas") };
    case "OwnershipTransfer":
      return {
        transferDate: text("transferDate"),
        countryCode: text("countryCode").toUpperCase(),
        transferKind: text("transferKind"),
      };
    case "OdometerReplacement":
      return {
        oldOdometerReading:
          text("oldOdometerReading") === "" ? NaN : Number(text("oldOdometerReading")),
        reason: text("reason"),
      };
  }
}

function firstMessage(error: z.ZodError): string {
  const issue = error.issues[0];
  if (issue === undefined) return "The form is incomplete.";
  const field = issue.path[0];
  return (typeof field === "string" ? FIELD_MESSAGES[field] : undefined) ?? issue.message;
}

/** Parses the form, or returns a plain message naming the first problem. */
export function parseRecordForm(form: FormData): RecordForm | { error: string } {
  const field = (name: string) => String(form.get(name) ?? "").trim();
  const common = commonSchema.safeParse({
    vin: field("vin"),
    recordType: field("recordType"),
    eventTime: field("eventTime"),
    mileage: field("mileage"),
    corrects: field("corrects"),
  });
  if (!common.success) return { error: firstMessage(common.error) };
  const { vin, recordType, eventTime, mileage, corrects } = common.data;

  if (recordType === "OdometerReplacement") {
    if (mileage === null) return { error: "Enter the new odometer's reading as the mileage." };
    const details = DETAILS_SCHEMAS.OdometerReplacement.safeParse(rawDetails(recordType, form));
    if (!details.success) return { error: firstMessage(details.error) };
    const oldReading = details.data.oldOdometerReading;
    return {
      kind: "replacement",
      vin,
      eventTime,
      oldReading,
      newReading: mileage,
      details: details.data,
    };
  }
  const details = DETAILS_SCHEMAS[recordType].safeParse(rawDetails(recordType, form));
  if (!details.success) return { error: firstMessage(details.error) };
  return {
    kind: "record",
    vin,
    recordType,
    mileage,
    eventTime,
    details: details.data,
    correctsRecordId: corrects ?? 0,
  };
}
