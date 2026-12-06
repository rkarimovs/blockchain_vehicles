// HTTP client for the baseline API, used by the scenario runner and the comparison. Every response
// is decoded with zod: the client treats the server as an outside boundary.
import {
  FLAG_REASONS,
  ORGANISATION_ROLES,
  RECORD_TYPES,
  RESOLUTIONS,
  type LedgerRecord,
  type OdometerReplacement,
  type OrganisationRoleName,
  type RecordSubmission,
  type ResolutionName,
  type VehicleHistory,
} from "@vlh/shared";
import type { Address, Hex } from "viem";
import { z } from "zod";

const hex = z
  .string()
  .regex(/^0x[0-9a-fA-F]+$/)
  .transform((value) => value as Hex);
const account = z
  .string()
  .regex(/^0x[0-9a-fA-F]{40}$/)
  .transform((value) => value as Address);
const integer = z.number().int();

const recordSchema = z.object({
  recordId: integer,
  vehicleId: hex,
  recordType: z.enum(RECORD_TYPES),
  submitter: account,
  eventTime: integer,
  submittedAt: integer,
  correctsRecordId: integer,
  mileage: integer.nullable(),
  odometerEpochAtSubmission: integer,
  detailsHash: hex,
  documentHash: hex.nullable(),
  oldOdometerReading: integer.nullable(),
});
const flagSchema = z.object({
  flagId: integer,
  recordId: integer,
  reason: z.enum(FLAG_REASONS),
  raisedBy: account,
  raisedByContract: z.boolean(),
  evidenceHash: hex.nullable(),
  raisedAt: integer,
  resolution: z.enum(RESOLUTIONS),
  resolvedBy: account.nullable(),
  resolutionNoteHash: hex.nullable(),
  resolvedAt: integer.nullable(),
});
const organisationSchema = z.object({
  account,
  name: z.string(),
  countryCode: z.string(),
  role: z.enum(ORGANISATION_ROLES),
  active: z.boolean(),
  registeredAt: integer,
});
const historySchema = z.object({
  vehicleId: hex,
  records: z.array(recordSchema),
  flags: z.array(flagSchema),
  organisations: z.record(z.string(), organisationSchema),
});
const stateSchema = z.object({
  last_mileage: integer,
  last_event_time: integer,
  last_mileage_record_id: integer,
  odometer_epoch: integer,
});
const errorSchema = z.object({ error: z.string(), message: z.string() });
const recordIdSchema = z.object({ recordId: integer });
const apiKeySchema = z.object({ apiKey: z.string().nullable() });

/** A request the baseline refused, carrying the contract-style error name it answered with. */
export class BaselineRequestError extends Error {
  readonly errorName: string;
  readonly status: number;
  constructor(errorName: string, status: number, message: string) {
    super(message);
    this.name = "BaselineRequestError";
    this.errorName = errorName;
    this.status = status;
  }
}

/** The baseline's VehicleState, as its API returns it. */
export type BaselineVehicleState = z.infer<typeof stateSchema>;

/** Talks to one baseline server at `baseUrl`; `apiKey` is null for unauthenticated calls. */
export function createBaselineClient(baseUrl: string) {
  async function call(
    method: "GET" | "POST",
    path: string,
    apiKey: string | null,
    body?: unknown,
  ): Promise<unknown> {
    const headers: Record<string, string> = {};
    if (apiKey !== null) headers.authorization = `Bearer ${apiKey}`;
    if (body !== undefined) headers["content-type"] = "application/json";
    const init: RequestInit = { method, headers };
    if (body !== undefined) init.body = JSON.stringify(body);
    const response = await fetch(`${baseUrl}${path}`, init);
    const payload: unknown = await response.json();
    if (!response.ok) {
      const { error, message } = errorSchema.parse(payload);
      throw new BaselineRequestError(error, response.status, message);
    }
    return payload;
  }
  const post = (path: string, apiKey: string | null, body: unknown = {}) =>
    call("POST", path, apiKey, body);

  return {
    submitRecord: async (apiKey: string | null, submission: RecordSubmission) =>
      recordIdSchema.parse(await post("/records", apiKey, submission)).recordId,
    recordOdometerReplacement: async (apiKey: string | null, replacement: OdometerReplacement) =>
      recordIdSchema.parse(await post("/odometer-replacements", apiKey, replacement)).recordId,
    resolveFlag: async (
      apiKey: string | null,
      flagId: number,
      resolution: ResolutionName,
      noteHash: Hex,
    ) => void (await post(`/flags/${flagId}/resolution`, apiKey, { resolution, noteHash })),
    registerOrganisation: async (
      apiKey: string | null,
      entry: { account: Address; role: OrganisationRoleName; name: string; countryCode: string },
    ) => apiKeySchema.parse(await post("/organisations", apiKey, entry)).apiKey,
    deactivateOrganisation: async (apiKey: string | null, target: Address) =>
      void (await post(`/organisations/${target}/deactivation`, apiKey)),
    setPaused: async (apiKey: string | null, paused: boolean) =>
      void (await post(paused ? "/pause" : "/unpause", apiKey)),
    vehicleHistory: async (vehicleId: Hex): Promise<VehicleHistory> =>
      historySchema.parse(await call("GET", `/vehicles/${vehicleId}/history`, null)),
    vehicleState: async (vehicleId: Hex) =>
      stateSchema.parse(await call("GET", `/vehicles/${vehicleId}/state`, null)),
    record: async (recordId: number): Promise<LedgerRecord> =>
      recordSchema.parse(await call("GET", `/records/${recordId}`, null)),
  };
}

/** The client's interface. */
export type BaselineClient = ReturnType<typeof createBaselineClient>;
