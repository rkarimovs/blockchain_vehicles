import type { Address } from "viem";
import type { RecordTypeName } from "./contract.ts";
import type { LedgerRecord, VehicleHistory } from "./ledgerTypes.ts";

/**
 * A mileage reading as the checker and the UI compare it: effective values (latest correction,
 * SPEC.md C-2) and the epoch derived from replacement event times (SPEC.md §4.3).
 */
export interface Reading {
  /** The record that carries the effective value: the latest correction, or the original. */
  recordId: number;
  /** The original record this reading belongs to. */
  originalRecordId: number;
  recordType: RecordTypeName;
  submitter: Address;
  eventTime: number;
  mileage: number;
  /** Derived epoch: the number of odometer replacements at or before this reading. */
  epoch: number;
  /** Stated old reading; only set for odometer replacements. */
  oldOdometerReading: number | null;
}

/** Returns each original record with its latest correction's values applied (highest ID wins). */
export function effectiveRecords(records: readonly LedgerRecord[]): LedgerRecord[] {
  const latestCorrection = new Map<number, LedgerRecord>();
  for (const record of records) {
    if (record.correctsRecordId === 0) continue;
    const current = latestCorrection.get(record.correctsRecordId);
    if (current === undefined || record.recordId > current.recordId) {
      latestCorrection.set(record.correctsRecordId, record);
    }
  }
  return records
    .filter((record) => record.correctsRecordId === 0)
    .map((original) => latestCorrection.get(original.recordId) ?? original);
}

/**
 * Returns the vehicle's mileage readings with effective values, sorted by event time (ties by
 * original record ID, i.e. submission order), each tagged with its derived epoch.
 */
export function deriveReadings(history: Pick<VehicleHistory, "records">): Reading[] {
  const sorted = effectiveRecords(history.records)
    .filter((record) => record.mileage !== null)
    .map((record) => ({ record, originalRecordId: originalIdOf(record) }))
    .sort(
      (a, b) => a.record.eventTime - b.record.eventTime || a.originalRecordId - b.originalRecordId,
    );

  let epoch = 0;
  return sorted.map(({ record, originalRecordId }) => {
    if (record.recordType === "OdometerReplacement") epoch += 1;
    return {
      recordId: record.recordId,
      originalRecordId,
      recordType: record.recordType,
      submitter: record.submitter,
      eventTime: record.eventTime,
      mileage: record.mileage ?? 0,
      epoch,
      oldOdometerReading: record.oldOdometerReading,
    };
  });
}

/** Returns the index of the reading for `recordId`, matching either the original or its correction. */
function readingIndex(readings: readonly Reading[], recordId: number): number {
  return readings.findIndex(
    (reading) => reading.recordId === recordId || reading.originalRecordId === recordId,
  );
}

/**
 * Returns the reading just before `recordId` in event-time order and in the same derived epoch,
 * or undefined. This is the comparison partner for C1, C2 and the cross-border badge.
 */
export function previousReadingInEpoch(
  readings: readonly Reading[],
  recordId: number,
): Reading | undefined {
  const index = readingIndex(readings, recordId);
  const current = readings[index];
  const previous = readings[index - 1];
  if (current === undefined || previous === undefined || previous.epoch !== current.epoch) {
    return undefined;
  }
  return previous;
}

/**
 * Cross-border badge (SPEC.md §6.3): true when the flagged reading and its previous reading in the
 * same epoch (the pair C1 compares) were submitted by organisations in different countries.
 * Works for on-chain M2 flags too, which carry no evidence.
 */
export function isCrossBorderDecrease(
  history: Pick<VehicleHistory, "records" | "organisations">,
  recordId: number,
): boolean {
  const readings = deriveReadings(history);
  const current = readings[readingIndex(readings, recordId)];
  const previous = previousReadingInEpoch(readings, recordId);
  if (current === undefined || previous === undefined) return false;
  return countryOf(history, current.submitter) !== countryOf(history, previous.submitter);
}

/** The submitter's registry country, or "unknown" if the organisation is not in the history. */
export function countryOf(
  history: Pick<VehicleHistory, "organisations">,
  account: Address,
): string {
  return history.organisations[account.toLowerCase()]?.countryCode ?? "unknown";
}

function originalIdOf(record: LedgerRecord): number {
  return record.correctsRecordId === 0 ? record.recordId : record.correctsRecordId;
}
