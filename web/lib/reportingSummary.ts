// The vehicle page's "who reported this vehicle" card: which organisations reported records, from
// which countries, over what period, and how many flags are open. It counts; it rates nothing.
import { deriveReadings, type OrganisationInfo, type VehicleHistory } from "@vlh/shared";
import type { Address } from "viem";

/** How many of the vehicle's records one submitter reported. */
export interface Contribution {
  submitter: Address;
  /** Registry entry; undefined if the account was never registered. */
  organisation: OrganisationInfo | undefined;
  recordCount: number;
}

/** The counts the card shows. */
export interface ReportingSummary {
  recordCount: number;
  /** Most records first; ties by organisation name, then account. */
  contributions: Contribution[];
  /** Registry countries of the submitters, sorted; unregistered accounts have none. */
  countryCodes: string[];
  flagCount: number;
  openFlagCount: number;
  /** 1 plus the number of odometer replacements. */
  odometerCount: number;
  firstEventTime: number;
  lastEventTime: number;
}

/** Summarises who reported the vehicle's records, or returns null if there are none. */
export function buildReportingSummary(history: VehicleHistory): ReportingSummary | null {
  if (history.records.length === 0) return null;
  const contributions = contributionsBySubmitter(history);
  const eventTimes = history.records.map((record) => record.eventTime);
  const countryCodes = contributions.flatMap((contribution) =>
    contribution.organisation === undefined ? [] : [contribution.organisation.countryCode],
  );
  return {
    recordCount: history.records.length,
    contributions,
    countryCodes: [...new Set(countryCodes)].sort(),
    flagCount: history.flags.length,
    openFlagCount: history.flags.filter((flag) => flag.resolution === "None").length,
    odometerCount: (deriveReadings(history).at(-1)?.epoch ?? 0) + 1,
    firstEventTime: Math.min(...eventTimes),
    lastEventTime: Math.max(...eventTimes),
  };
}

function contributionsBySubmitter(history: VehicleHistory): Contribution[] {
  const bySubmitter = new Map<string, Contribution>();
  for (const record of history.records) {
    const key = record.submitter.toLowerCase();
    const contribution = bySubmitter.get(key) ?? {
      submitter: record.submitter,
      organisation: history.organisations[key],
      recordCount: 0,
    };
    contribution.recordCount += 1;
    bySubmitter.set(key, contribution);
  }
  return [...bySubmitter.values()].sort(
    (a, b) =>
      b.recordCount - a.recordCount ||
      (a.organisation?.name ?? "").localeCompare(b.organisation?.name ?? "") ||
      a.submitter.localeCompare(b.submitter),
  );
}
