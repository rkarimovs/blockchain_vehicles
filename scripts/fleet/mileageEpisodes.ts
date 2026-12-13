// Episodes in which a reported mileage is wrong, on purpose or by mistake. Each adds its steps and
// the flags they must raise; the numbers are chosen so that exactly those rules fire (SPEC.md §6.3).
import { MILES_TO_KM } from "@vlh/shared";
import { readCheckerConfig } from "../config.ts";
import { correction } from "../scenarios/builders.ts";
import type { ActorKey } from "../scenarios/types.ts";
import {
  anyReporter,
  crossesBorder,
  drive,
  driveUntil,
  latestReading,
  report,
  reportLate,
  type Drive,
} from "./drive.ts";
import { decide, expectFlag, outcome, type Decision } from "./review.ts";

/** Ten times this, typed within 120 days of it, is over the checker's rate limit (C2). */
const TYPO_MINIMUM_KM = 25_000;
/** From this, a year of driving entered as miles still falls below the previous reading (M2). */
const MILES_MINIMUM_KM = 60_000;

/**
 * A rollback: the reading is about half the previous one, so the contract flags the decrease (M2).
 * Divided by more than 1.61, it does not fit as miles either, so no unit hint (C3).
 */
export function rollback(vehicle: Drive, actor: ActorKey): void {
  const previous = latestReading(vehicle);
  drive(vehicle, 20, 90);
  const mileage = Math.floor(previous.mileage / vehicle.random.between(1.8, 2.6));
  const { label } = report(vehicle, actor, mileage);
  const decision = decide(vehicle, [
    { resolution: "ConfirmedFraud", note: "Odometer wound back; the seller was reported." },
    { resolution: "ConfirmedFraud", note: "Instrument cluster manipulated; police case opened." },
  ]);
  const crossBorder = crossesBorder(vehicle, previous.actor, actor);
  expectFlag(
    vehicle,
    { record: label, reason: "MileageDecrease", raisedBy: "contract", crossBorder },
    decision,
  );
  vehicle.notes.push(`${kmChange(previous.mileage, mileage)} (${outcome(decision)})`);
}

/**
 * A smaller rollback, a month later, that would fit if it were read as miles: the contract flags
 * the decrease and the checker adds a unit hint (M2 and C3, as in S2).
 */
export function rollbackLikeMiles(vehicle: Drive, actor: ActorKey): void {
  const previous = latestReading(vehicle);
  drive(vehicle, 30, 60);
  const mileage = Math.floor(previous.mileage / vehicle.random.between(1.48, 1.55));
  const { label } = report(vehicle, actor, mileage);
  const fraud = decide(vehicle, [
    {
      resolution: "ConfirmedFraud",
      note: "The car has a km odometer; the reading was wound back.",
    },
  ]);
  const crossBorder = crossesBorder(vehicle, previous.actor, actor);
  expectFlag(
    vehicle,
    { record: label, reason: "MileageDecrease", raisedBy: "contract", crossBorder },
    fraud,
  );
  const hint: Decision | undefined =
    fraud === undefined ? undefined : { resolution: "Dismissed", note: "Not a unit error." };
  expectFlag(vehicle, { record: label, reason: "PossibleUnitError", raisedBy: "checker" }, hint);
  vehicle.notes.push(`${kmChange(previous.mileage, mileage)}, fits as miles (${outcome(fraud)})`);
}

/**
 * A typing error: ten times the real mileage, so the checker flags the rate (C2). The submitter
 * corrects it at once (C-1 to C-3), so later readings continue from the real value.
 */
export function typoCorrection(vehicle: Drive, actor: ActorKey): void {
  driveUntil(vehicle, TYPO_MINIMUM_KM);
  drive(vehicle, 60, 120);
  const real = vehicle.mileage;
  const typo = report(vehicle, actor, real * 10);
  vehicle.steps.push(correction(`${typo.label}Correction`, typo, real));
  vehicle.mileage = real;
  latestReading(vehicle).mileage = real;
  const decision = decide(vehicle, [
    { resolution: "DataEntryError", note: `Extra zero typed; corrected to ${km(real)}.` },
  ]);
  expectFlag(
    vehicle,
    { record: typo.label, reason: "ImplausibleRate", raisedBy: "checker" },
    decision,
  );
  vehicle.notes.push(`typed ${km(real * 10)}, corrected (${outcome(decision)})`);
}

/**
 * Miles entered as km: the entry is lower than the previous reading (M2) but fits once read as
 * miles (C3, as in S6). Sometimes the submitter corrects it before the review.
 */
export function milesAsKm(vehicle: Drive, actor: ActorKey): void {
  driveUntil(vehicle, MILES_MINIMUM_KM);
  const previous = latestReading(vehicle);
  drive(vehicle, 150, 400);
  const real = vehicle.mileage;
  const miles = Math.round(real / MILES_TO_KM);
  const entry = report(vehicle, actor, miles);
  const corrected = vehicle.random.chance(0.5);
  if (corrected) vehicle.steps.push(correction(`${entry.label}Correction`, entry, real));
  // The odometer keeps counting from the real value; the contract's state holds the latest value.
  vehicle.mileage = real;
  latestReading(vehicle).mileage = corrected ? real : miles;
  const decision = decide(vehicle, [
    { resolution: "UnitError", note: `Miles odometer: ${miles} mi is about ${km(real)}.` },
  ]);
  const crossBorder = crossesBorder(vehicle, previous.actor, actor);
  expectFlag(
    vehicle,
    { record: entry.label, reason: "MileageDecrease", raisedBy: "contract", crossBorder },
    decision,
  );
  expectFlag(
    vehicle,
    { record: entry.label, reason: "PossibleUnitError", raisedBy: "checker" },
    decision,
  );
  vehicle.notes.push(`miles entered as km${corrected ? ", corrected" : ""} (${outcome(decision)})`);
}

/**
 * A record dated between two readings arrives after both, lower than the first. The contract
 * skips backfilled records (M3), so the checker flags the decrease (C1, as in S10).
 */
export function backfilled(vehicle: Drive): void {
  const first = latestReading(vehicle);
  drive(vehicle, 300, 500);
  report(vehicle, anyReporter(vehicle));
  const lateDay = first.day + vehicle.random.int(30, 60);
  const lateMileage = Math.floor(first.mileage / vehicle.random.between(1.7, 2.0));
  const actor = anyReporter(vehicle);
  const label = reportLate(vehicle, actor, lateMileage, lateDay);
  const decision = decide(vehicle, [
    { resolution: "DataEntryError", note: "Old paper record keyed in late with a wrong mileage." },
    { resolution: "Dismissed", note: "Record belongs to another vehicle; reported to the garage." },
  ]);
  const crossBorder = crossesBorder(vehicle, first.actor, actor);
  expectFlag(
    vehicle,
    { record: label, reason: "MileageDecrease", raisedBy: "checker", crossBorder },
    decision,
  );
  vehicle.notes.push(`late record of ${km(lateMileage)} (${outcome(decision)})`);
}

/** A reading a few days after the previous one, further than the checker's rate limit (C2). */
export function rateJump(vehicle: Drive): void {
  const previous = latestReading(vehicle);
  drive(vehicle, 2, 6);
  const days = vehicle.day - previous.day;
  const limit = readCheckerConfig().maxKmPerDay * days;
  const jump = previous.mileage + limit + vehicle.random.int(2_000, 20_000);
  const { label } = report(vehicle, anyReporter(vehicle), jump);
  const decision = decide(vehicle, [
    {
      resolution: "Dismissed",
      note: "Earlier telematics unit under-reported; this is the catch-up.",
    },
    {
      resolution: "ConfirmedFraud",
      note: "Mileage inflated to hide a swapped instrument cluster.",
    },
  ]);
  expectFlag(vehicle, { record: label, reason: "ImplausibleRate", raisedBy: "checker" }, decision);
  vehicle.notes.push(`+${km(jump - previous.mileage)} in ${days} days (${outcome(decision)})`);
}

/** A typing error caught by the submitter before anything is flagged: still higher, then fixed. */
export function quietCorrection(vehicle: Drive, actor: ActorKey): void {
  drive(vehicle, 120, 300);
  const real = vehicle.mileage;
  const previous = latestReading(vehicle).mileage;
  const slip = Math.max(previous, real - vehicle.random.int(100, 900));
  const entry = report(vehicle, actor, slip);
  vehicle.steps.push(correction(`${entry.label}Correction`, entry, real));
  vehicle.mileage = real;
  latestReading(vehicle).mileage = real;
  vehicle.notes.push("a reading corrected by its submitter");
}

/** A mileage as the descriptions show it. */
export function km(mileage: number): string {
  return `${mileage.toLocaleString("en-GB")} km`;
}

/** A change between two readings, as the descriptions show it. */
export function kmChange(from: number, to: number): string {
  return `${from.toLocaleString("en-GB")} → ${km(to)}`;
}
