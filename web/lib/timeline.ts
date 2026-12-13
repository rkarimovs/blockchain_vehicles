// The vehicle page's timeline (SPEC.md §6.4): records in event-time order with their reporting
// organisation, flags, correction links and odometer epoch markers.
import {
  deriveReadings,
  isCrossBorderDecrease,
  type LedgerFlag,
  type LedgerRecord,
  type OrganisationInfo,
  type VehicleHistory,
} from "@vlh/shared";

/** A flag as the timeline shows it. */
export interface TimelineFlag extends LedgerFlag {
  /** Cross-border badge; only decreases can be cross-border. */
  crossBorder: boolean;
  /** Registry entry of the account that resolved the flag; undefined while open. */
  resolver: OrganisationInfo | undefined;
}

/** One record on the timeline. */
export interface TimelineEntry {
  record: LedgerRecord;
  /** Registry entry of the submitter; undefined if it was never registered. */
  organisation: OrganisationInfo | undefined;
  flags: TimelineFlag[];
  /** For an original with corrections: the correction whose values now apply (highest ID). */
  supersededBy: number | null;
  /** For a correction: the original it corrects. */
  correctionOf: number | null;
  /** For an odometer replacement: the odometer number it starts (derived epoch). */
  startsEpoch: number | null;
}

/** Builds the timeline, sorted by event time and then record ID. */
export function buildTimeline(history: VehicleHistory): TimelineEntry[] {
  const readings = deriveReadings(history);
  const latestCorrection = new Map<number, number>();
  for (const record of history.records) {
    if (record.correctsRecordId === 0) continue;
    const current = latestCorrection.get(record.correctsRecordId) ?? 0;
    latestCorrection.set(record.correctsRecordId, Math.max(current, record.recordId));
  }
  return [...history.records]
    .sort((a, b) => a.eventTime - b.eventTime || a.recordId - b.recordId)
    .map((record) => ({
      record,
      organisation: history.organisations[record.submitter.toLowerCase()],
      flags: history.flags
        .filter((flag) => flag.recordId === record.recordId)
        .map((flag) => ({
          ...flag,
          crossBorder:
            flag.reason === "MileageDecrease" && isCrossBorderDecrease(history, flag.recordId),
          resolver:
            flag.resolvedBy === null
              ? undefined
              : history.organisations[flag.resolvedBy.toLowerCase()],
        })),
      supersededBy: latestCorrection.get(record.recordId) ?? null,
      correctionOf: record.correctsRecordId === 0 ? null : record.correctsRecordId,
      startsEpoch:
        record.recordType === "OdometerReplacement"
          ? (readings.find((reading) => reading.recordId === record.recordId)?.epoch ?? null)
          : null,
    }));
}
