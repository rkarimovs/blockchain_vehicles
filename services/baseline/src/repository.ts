// Database access for the baseline: prepared statements with parameters only, and zod decoding
// of every row into the same domain types the ledger reader returns. Accounts are stored in
// checksummed form so lookups match whatever case a caller uses.
import {
  FLAG_REASONS,
  ORGANISATION_ROLES,
  RECORD_TYPES,
  RESOLUTIONS,
  type FlagReasonName,
  type LedgerFlag,
  type LedgerRecord,
  type OrganisationInfo,
  type OrganisationRoleName,
  type RecordTypeName,
  type ResolutionName,
} from "@vlh/shared";
import Database from "better-sqlite3";
import { getAddress, type Address, type Hex } from "viem";
import { z } from "zod";
import { SCHEMA_SQL } from "./schema.ts";

const hex = z
  .string()
  .regex(/^0x[0-9a-f]+$/i)
  .transform((value) => value as Hex);
const account = z
  .string()
  .regex(/^0x[0-9a-fA-F]{40}$/)
  .transform((value) => value as Address);
const integer = z.number().int();

const recordRow = z.object({
  record_id: integer,
  vehicle_id: hex,
  record_type: z.enum(RECORD_TYPES),
  submitter: account,
  event_time: integer,
  submitted_at: integer,
  corrects_record_id: integer,
  mileage: integer.nullable(),
  odometer_epoch: integer,
  details_hash: hex,
  document_hash: hex.nullable(),
  old_odometer_reading: integer.nullable(),
});

const flagRow = z.object({
  flag_id: integer,
  record_id: integer,
  reason: z.enum(FLAG_REASONS),
  raised_by: account,
  raised_by_system: integer,
  evidence_hash: hex.nullable(),
  raised_at: integer,
  resolution: z.enum(RESOLUTIONS),
  resolved_by: account.nullable(),
  resolution_note_hash: hex.nullable(),
  resolved_at: integer.nullable(),
});

const organisationRow = z.object({
  account,
  name: z.string(),
  role: z.enum(ORGANISATION_ROLES),
  country_code: z.string(),
  active: integer,
  registered_at: integer,
});

const vehicleStateRow = z.object({
  last_mileage: integer,
  last_event_time: integer,
  last_mileage_record_id: integer,
  odometer_epoch: integer,
});

/** The baseline's mirror of the contract's VehicleState. */
export type VehicleState = z.infer<typeof vehicleStateRow>;

/** A record about to be inserted (the database assigns its ID). */
export type NewRecord = Omit<LedgerRecord, "recordId">;

function toRecord(row: unknown): LedgerRecord {
  const r = recordRow.parse(row);
  return {
    recordId: r.record_id,
    vehicleId: r.vehicle_id,
    recordType: r.record_type,
    submitter: r.submitter,
    eventTime: r.event_time,
    submittedAt: r.submitted_at,
    correctsRecordId: r.corrects_record_id,
    mileage: r.mileage,
    odometerEpochAtSubmission: r.odometer_epoch,
    detailsHash: r.details_hash,
    documentHash: r.document_hash,
    oldOdometerReading: r.old_odometer_reading,
  };
}

function toFlag(row: unknown): LedgerFlag {
  const f = flagRow.parse(row);
  return {
    flagId: f.flag_id,
    recordId: f.record_id,
    reason: f.reason,
    raisedBy: f.raised_by,
    // In the baseline this marks the built-in decrease rule (the contract's M2 equivalent).
    raisedByContract: f.raised_by_system === 1,
    evidenceHash: f.evidence_hash,
    raisedAt: f.raised_at,
    resolution: f.resolution,
    resolvedBy: f.resolved_by,
    resolutionNoteHash: f.resolution_note_hash,
    resolvedAt: f.resolved_at,
  };
}

function toOrganisation(row: unknown): OrganisationInfo {
  const o = organisationRow.parse(row);
  return {
    account: o.account,
    name: o.name,
    role: o.role,
    countryCode: o.country_code,
    active: o.active === 1,
    registeredAt: o.registered_at,
  };
}

/** Opens (and creates if needed) the baseline database at `path`; ":memory:" for tests. */
export function openDatabase(path: string): Database.Database {
  const database = new Database(path);
  database.pragma("journal_mode = WAL");
  database.pragma("foreign_keys = ON");
  database.exec(SCHEMA_SQL);
  return database;
}

/** Typed access to the baseline tables. */
export function createRepository(database: Database.Database) {
  const statements = {
    getSetting: database.prepare("SELECT value FROM settings WHERE key = ?"),
    setSetting: database.prepare(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    ),
    getKeyHash: database.prepare("SELECT secret_hash FROM api_keys WHERE account = ?"),
    putKeyHash: database.prepare(
      "INSERT INTO api_keys (account, secret_hash) VALUES (?, ?) ON CONFLICT (account) DO UPDATE SET secret_hash = excluded.secret_hash",
    ),
    getOrganisation: database.prepare("SELECT * FROM organisations WHERE account = ?"),
    allOrganisations: database.prepare(
      "SELECT * FROM organisations ORDER BY registered_at, account",
    ),
    insertOrganisation: database.prepare(
      "INSERT INTO organisations (account, name, role, country_code, active, registered_at) VALUES (?, ?, ?, ?, 1, ?)",
    ),
    deactivateOrganisation: database.prepare(
      "UPDATE organisations SET active = 0 WHERE account = ?",
    ),
    insertRecord: database.prepare(
      `INSERT INTO records (vehicle_id, record_type, submitter, event_time, submitted_at, corrects_record_id,
        mileage, odometer_epoch, details_hash, document_hash, old_odometer_reading)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ),
    getRecord: database.prepare("SELECT * FROM records WHERE record_id = ?"),
    vehicleRecords: database.prepare(
      "SELECT * FROM records WHERE vehicle_id = ? ORDER BY record_id",
    ),
    insertFlag: database.prepare(
      `INSERT INTO flags (record_id, reason, raised_by, raised_by_system, evidence_hash, raised_at, resolution)
       VALUES (?, ?, ?, ?, ?, ?, 'None')`,
    ),
    getFlag: database.prepare("SELECT * FROM flags WHERE flag_id = ?"),
    vehicleFlags: database.prepare(
      "SELECT flags.* FROM flags JOIN records USING (record_id) WHERE records.vehicle_id = ? ORDER BY flag_id",
    ),
    openFlagCount: database.prepare(
      "SELECT COUNT(*) AS count FROM flags WHERE record_id = ? AND reason = ? AND resolution = 'None'",
    ),
    resolveFlag: database.prepare(
      "UPDATE flags SET resolution = ?, resolved_by = ?, resolution_note_hash = ?, resolved_at = ? WHERE flag_id = ?",
    ),
    getVehicleState: database.prepare("SELECT * FROM vehicle_states WHERE vehicle_id = ?"),
    putVehicleState: database.prepare(
      `INSERT INTO vehicle_states (vehicle_id, last_mileage, last_event_time, last_mileage_record_id, odometer_epoch)
       VALUES (?, ?, ?, ?, ?) ON CONFLICT (vehicle_id) DO UPDATE SET last_mileage = excluded.last_mileage,
       last_event_time = excluded.last_event_time, last_mileage_record_id = excluded.last_mileage_record_id,
       odometer_epoch = excluded.odometer_epoch`,
    ),
    insertAudit: database.prepare(
      "INSERT INTO audit_log (at, actor, action, detail) VALUES (?, ?, ?, ?)",
    ),
  };
  const countRow = z.object({ count: integer });
  const keyRow = z.object({ secret_hash: z.instanceof(Buffer) });
  const settingRow = z.object({ value: z.string() });

  return {
    transaction: <T>(work: () => T): T => database.transaction(work)(),
    setting: (key: string) => settingRow.optional().parse(statements.getSetting.get(key))?.value,
    setSetting: (key: string, value: string) => void statements.setSetting.run(key, value),
    keyHash: (owner: string) =>
      keyRow.optional().parse(statements.getKeyHash.get(getAddress(owner)))?.secret_hash,
    putKeyHash: (owner: string, hash: Buffer) =>
      void statements.putKeyHash.run(getAddress(owner), hash),
    organisation: (owner: string) => {
      const row = statements.getOrganisation.get(getAddress(owner));
      return row === undefined ? undefined : toOrganisation(row);
    },
    organisations: () => statements.allOrganisations.all().map(toOrganisation),
    insertOrganisation: (
      owner: Address,
      role: OrganisationRoleName,
      name: string,
      country: string,
      at: number,
    ) => void statements.insertOrganisation.run(getAddress(owner), name, role, country, at),
    deactivateOrganisation: (owner: string) =>
      void statements.deactivateOrganisation.run(getAddress(owner)),
    insertRecord: (r: NewRecord): number =>
      Number(
        statements.insertRecord.run(
          r.vehicleId,
          r.recordType,
          getAddress(r.submitter),
          r.eventTime,
          r.submittedAt,
          r.correctsRecordId,
          r.mileage,
          r.odometerEpochAtSubmission,
          r.detailsHash,
          r.documentHash,
          r.oldOdometerReading,
        ).lastInsertRowid,
      ),
    record: (recordId: number) => {
      const row = statements.getRecord.get(recordId);
      return row === undefined ? undefined : toRecord(row);
    },
    vehicleRecords: (vehicleId: Hex) => statements.vehicleRecords.all(vehicleId).map(toRecord),
    insertFlag: (
      recordId: number,
      reason: FlagReasonName,
      raisedBy: Address,
      bySystem: boolean,
      evidenceHash: Hex | null,
      at: number,
    ): number =>
      Number(
        statements.insertFlag.run(
          recordId,
          reason,
          getAddress(raisedBy),
          bySystem ? 1 : 0,
          evidenceHash,
          at,
        ).lastInsertRowid,
      ),
    flag: (flagId: number) => {
      const row = statements.getFlag.get(flagId);
      return row === undefined ? undefined : toFlag(row);
    },
    vehicleFlags: (vehicleId: Hex) => statements.vehicleFlags.all(vehicleId).map(toFlag),
    openFlagExists: (recordId: number, reason: FlagReasonName) =>
      countRow.parse(statements.openFlagCount.get(recordId, reason)).count > 0,
    resolveFlag: (
      flagId: number,
      resolution: ResolutionName,
      by: Address,
      noteHash: Hex,
      at: number,
    ) => void statements.resolveFlag.run(resolution, getAddress(by), noteHash, at, flagId),
    vehicleState: (vehicleId: Hex): VehicleState | undefined =>
      vehicleStateRow.optional().parse(statements.getVehicleState.get(vehicleId)),
    putVehicleState: (vehicleId: Hex, s: VehicleState) =>
      void statements.putVehicleState.run(
        vehicleId,
        s.last_mileage,
        s.last_event_time,
        s.last_mileage_record_id,
        s.odometer_epoch,
      ),
    audit: (at: number, actor: string, action: string, detail: Record<string, unknown>) =>
      void statements.insertAudit.run(at, actor, action, JSON.stringify(detail)),
  };
}

/** The repository's interface. */
export type Repository = ReturnType<typeof createRepository>;
/** A record type that goes through `submitRecord` (not a replacement). */
export type SubmittableRecordType = Exclude<RecordTypeName, "OdometerReplacement">;
