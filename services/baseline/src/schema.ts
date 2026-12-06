// SQLite schema of the shared-database baseline (SPEC.md §6.5): the same entities as the
// contract. The API only ever inserts records and flags, but nothing stops the database
// operator from running any SQL; that is the point of the comparison.

/** Statements that create the tables if they do not exist yet. */
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- One API key per account; only the SHA-256 hash of its secret part is stored.
CREATE TABLE IF NOT EXISTS api_keys (
  account TEXT PRIMARY KEY,
  secret_hash BLOB NOT NULL
);

CREATE TABLE IF NOT EXISTS organisations (
  account TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  country_code TEXT NOT NULL,
  active INTEGER NOT NULL,
  registered_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS records (
  record_id INTEGER PRIMARY KEY,
  vehicle_id TEXT NOT NULL,
  record_type TEXT NOT NULL,
  submitter TEXT NOT NULL,
  event_time INTEGER NOT NULL,
  submitted_at INTEGER NOT NULL,
  corrects_record_id INTEGER NOT NULL,
  mileage INTEGER,
  odometer_epoch INTEGER NOT NULL,
  details_hash TEXT NOT NULL,
  document_hash TEXT,
  old_odometer_reading INTEGER
);
CREATE INDEX IF NOT EXISTS records_by_vehicle ON records (vehicle_id);

CREATE TABLE IF NOT EXISTS flags (
  flag_id INTEGER PRIMARY KEY,
  record_id INTEGER NOT NULL REFERENCES records (record_id),
  reason TEXT NOT NULL,
  raised_by TEXT NOT NULL,
  raised_by_system INTEGER NOT NULL,
  evidence_hash TEXT,
  raised_at INTEGER NOT NULL,
  resolution TEXT NOT NULL,
  resolved_by TEXT,
  resolution_note_hash TEXT,
  resolved_at INTEGER
);
CREATE INDEX IF NOT EXISTS flags_by_record ON flags (record_id);

-- Mirror of the contract's VehicleState (rules M2-M4, C-3).
CREATE TABLE IF NOT EXISTS vehicle_states (
  vehicle_id TEXT PRIMARY KEY,
  last_mileage INTEGER NOT NULL,
  last_event_time INTEGER NOT NULL,
  last_mileage_record_id INTEGER NOT NULL,
  odometer_epoch INTEGER NOT NULL
);

-- Written by the API for every change. The operator can edit this table too (tamper demo).
CREATE TABLE IF NOT EXISTS audit_log (
  entry_id INTEGER PRIMARY KEY,
  at INTEGER NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL
);
`;
