import type { CheckerConfig } from "./checkerConfig.ts";
import type { FlagReasonName } from "./contract.ts";
import { CHECKER_VERSION, type FlagEvidence } from "./evidence.ts";
import type { LedgerFlag, VehicleHistory } from "./ledgerTypes.ts";
import { countryOf, deriveReadings, type Reading } from "./readings.ts";

// Checker rules C1–C4 (SPEC.md §6.3) as pure functions. Machines detect; people decide: every
// result is a flag for a human reviewer, never a rejection or a change to a record.

/** International mile in kilometres (C3). */
export const MILES_TO_KM = 1.609344;
const SECONDS_PER_DAY = 86_400;

/** A flag the checker wants to raise, with the evidence to store off-chain. */
export interface ProposedFlag {
  recordId: number;
  reason: FlagReasonName;
  evidence: FlagEvidence;
}

/**
 * Evaluates a vehicle's whole history and returns the flags to raise: every rule violation that
 * does not already have a flag with the same reason on the same record, open or resolved.
 */
export function proposeFlags(history: VehicleHistory, config: CheckerConfig): ProposedFlag[] {
  const readings = deriveReadings(history);
  const mileageFlags = [
    ...checkDecreases(readings, history),
    ...checkRates(readings, history, config),
  ];
  const all = [
    ...mileageFlags,
    ...checkUnitErrors(readings, history, config, mileageFlags),
    ...checkReplacements(readings, history),
  ];
  return all.filter((proposed) => !hasFlag(history.flags, proposed.recordId, proposed.reason));
}

/** C1: a reading lower than the previous reading in the same epoch. */
function checkDecreases(readings: readonly Reading[], history: VehicleHistory): ProposedFlag[] {
  return consecutivePairs(readings)
    .filter(([previous, current]) => current.mileage < previous.mileage)
    .map(([previous, current]) =>
      proposal(
        current,
        "MileageDecrease",
        "C1",
        [previous, current],
        current.mileage - previous.mileage,
        history,
      ),
    );
}

/** C2: more distance between consecutive readings than the configured thresholds allow. */
function checkRates(
  readings: readonly Reading[],
  history: VehicleHistory,
  config: CheckerConfig,
): ProposedFlag[] {
  return consecutivePairs(readings).flatMap(([previous, current]) => {
    const rate = measureRate(previous, current, config);
    return rate.exceeds
      ? [proposal(current, "ImplausibleRate", "C2", [previous, current], rate.computed, history)]
      : [];
  });
}

/**
 * C3: for a reading flagged by M2, C1 or C2, would reading it as miles make it fit between its
 * neighbours? If so, hint at a unit error for the reviewer.
 */
function checkUnitErrors(
  readings: readonly Reading[],
  history: VehicleHistory,
  config: CheckerConfig,
  proposedMileageFlags: readonly ProposedFlag[],
): ProposedFlag[] {
  return readings.flatMap((current, index) => {
    if (!isMileageSuspect(current.recordId, history.flags, proposedMileageFlags)) return [];
    const previous = sameEpoch(readings[index - 1], current);
    const next = sameEpoch(readings[index + 1], current);
    const asKilometres = { ...current, mileage: Math.floor(current.mileage * MILES_TO_KM) };
    const fitsPrevious = previous === undefined || fits(previous, asKilometres, config);
    const fitsNext = next === undefined || fits(asKilometres, next, config);
    if (!fitsPrevious || !fitsNext) return [];
    const compared = [previous, current, next].filter((reading) => reading !== undefined);
    return [proposal(current, "PossibleUnitError", "C3", compared, asKilometres.mileage, history)];
  });
}

/** C4: a replacement whose stated old reading is below the last reading of the old epoch. */
function checkReplacements(readings: readonly Reading[], history: VehicleHistory): ProposedFlag[] {
  return readings.flatMap((replacement, index) => {
    const previous = readings[index - 1];
    const statedOld = replacement.oldOdometerReading;
    if (replacement.recordType !== "OdometerReplacement" || statedOld === null) return [];
    if (previous === undefined || previous.epoch !== replacement.epoch - 1) return [];
    if (statedOld >= previous.mileage) return [];
    return [
      {
        recordId: replacement.recordId,
        reason: "SuspiciousReplacement",
        evidence: evidence(
          "C4",
          [previous.recordId, replacement.recordId],
          [previous.mileage, statedOld],
          statedOld - previous.mileage,
          crossBorder(previous, replacement, history),
        ),
      },
    ];
  });
}

/** Distance per day (or same-day distance) between two readings, against the thresholds. */
function measureRate(
  previous: Reading,
  current: Reading,
  config: CheckerConfig,
): { exceeds: boolean; computed: number } {
  const distance = current.mileage - previous.mileage;
  const seconds = current.eventTime - previous.eventTime;
  if (seconds < SECONDS_PER_DAY) {
    return { exceeds: distance > config.maxKmSameDay, computed: distance };
  }
  const kmPerDay = distance / (seconds / SECONDS_PER_DAY);
  return { exceeds: kmPerDay > config.maxKmPerDay, computed: Math.round(kmPerDay * 100) / 100 };
}

/** True when `later` passes C1 and C2 against `earlier`. */
function fits(earlier: Reading, later: Reading, config: CheckerConfig): boolean {
  return later.mileage >= earlier.mileage && !measureRate(earlier, later, config).exceeds;
}

function isMileageSuspect(
  recordId: number,
  existing: readonly LedgerFlag[],
  proposed: readonly ProposedFlag[],
): boolean {
  const suspect = (reason: FlagReasonName) =>
    reason === "MileageDecrease" || reason === "ImplausibleRate";
  return (
    existing.some((flag) => flag.recordId === recordId && suspect(flag.reason)) ||
    proposed.some((flag) => flag.recordId === recordId && suspect(flag.reason))
  );
}

function hasFlag(flags: readonly LedgerFlag[], recordId: number, reason: FlagReasonName): boolean {
  return flags.some((flag) => flag.recordId === recordId && flag.reason === reason);
}

function consecutivePairs(readings: readonly Reading[]): [Reading, Reading][] {
  return readings.flatMap((current, index) => {
    const previous = sameEpoch(readings[index - 1], current);
    return previous === undefined ? [] : [[previous, current] as [Reading, Reading]];
  });
}

function sameEpoch(candidate: Reading | undefined, current: Reading): Reading | undefined {
  return candidate !== undefined && candidate.epoch === current.epoch ? candidate : undefined;
}

function crossBorder(first: Reading, second: Reading, history: VehicleHistory): boolean {
  return countryOf(history, first.submitter) !== countryOf(history, second.submitter);
}

function proposal(
  flagged: Reading,
  reason: FlagReasonName,
  rule: FlagEvidence["rule"],
  compared: readonly Reading[],
  computed: number,
  history: VehicleHistory,
): ProposedFlag {
  const [first, second] = compared;
  const isCrossBorder =
    first !== undefined && second !== undefined && crossBorder(first, second, history);
  return {
    recordId: flagged.recordId,
    reason,
    evidence: evidence(
      rule,
      compared.map((r) => r.recordId),
      compared.map((r) => r.mileage),
      computed,
      isCrossBorder,
    ),
  };
}

function evidence(
  rule: FlagEvidence["rule"],
  recordIds: number[],
  values: number[],
  computed: number,
  isCrossBorder: boolean,
): FlagEvidence {
  return {
    rule,
    recordIds,
    values,
    computed,
    crossBorder: isCrossBorder,
    checkerVersion: CHECKER_VERSION,
  };
}
