// One generated vehicle's life: a clock and an odometer that move forward at normal driving rates,
// and the scenario steps that report them. Episodes (episodes.ts) add the problems.
import { DAMAGE_AREAS, SERVICE_WORK_ITEMS, type DevOrganisations } from "@vlh/shared";
import {
  accident,
  connectedCarReading,
  inspection,
  service,
  transfer,
} from "../scenarios/builders.ts";
import type { ActorKey, ExpectedFlag, Step, SubmitStep } from "../scenarios/types.ts";
import type { Random } from "./random.ts";

const DAY_MS = 86_400_000;
/** Latest event date the generator writes: well before today, since rule V2 refuses the future. */
const LATEST_DAY = Date.UTC(2026, 5, 30) / DAY_MS;

/** Countries the demo organisations cover. */
export type Country = "LV" | "DE";

/** Who reports mileage in each country; the German manufacturer's cars report from anywhere. */
const READING_ACTORS: Record<Country, ActorKey[]> = {
  LV: ["manufacturerDe", "garageLv", "inspectorLv"],
  DE: ["manufacturerDe", "garageDe", "inspectorDe"],
};
/** Each country's garage, inspection centre and vehicle register. */
export const GARAGE: Record<Country, ActorKey> = { LV: "garageLv", DE: "garageDe" };
export const INSPECTOR: Record<Country, ActorKey> = { LV: "inspectorLv", DE: "inspectorDe" };
export const REGISTER: Record<Country, ActorKey> = { LV: "registryLv", DE: "registryDe" };

/** The latest mileage reading in the current odometer epoch. */
export interface LastReading {
  label: string;
  actor: ActorKey;
  mileage: number;
  /** Days since 1970-01-01 (UTC). */
  day: number;
}

/** One generated vehicle in progress. */
export interface Drive {
  random: Random;
  organisations: DevOrganisations;
  steps: Step[];
  expectedFlags: ExpectedFlag[];
  /** What happened to the vehicle beyond normal driving, in order, for its description. */
  notes: string[];
  country: Country;
  /** Days since 1970-01-01 (UTC) of the latest event. */
  day: number;
  /** The odometer now, in km. */
  mileage: number;
  kmPerYear: number;
  lastReading: LastReading | undefined;
  stepCount: number;
}

/** A new vehicle in `country`, first registered between 2015 and 2019. */
export function startDrive(
  random: Random,
  organisations: DevOrganisations,
  country: Country,
): Drive {
  return {
    random,
    organisations,
    steps: [],
    expectedFlags: [],
    notes: [],
    country,
    day: Date.UTC(random.int(2015, 2019), random.int(0, 11), random.int(1, 28)) / DAY_MS,
    mileage: random.int(2_000, 15_000),
    kmPerYear: random.int(9_000, 24_000),
    lastReading: undefined,
    stepCount: 0,
  };
}

/** Moves the clock on by `minDays` to `maxDays`, and the odometer by normal driving in that time. */
export function drive(vehicle: Drive, minDays: number, maxDays: number): void {
  const days = vehicle.random.int(minDays, maxDays);
  vehicle.day += days;
  if (vehicle.day > LATEST_DAY) {
    throw new Error("A generated history runs past June 2026; shorten its episodes.");
  }
  const kilometres = (vehicle.kmPerYear * days) / 365;
  vehicle.mileage += Math.round(kilometres * vehicle.random.between(0.8, 1.2));
}

/** Today's date of the drive as an ISO date. */
export function today(vehicle: Drive): string {
  return isoDate(vehicle.day);
}

function isoDate(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** A fresh step label. */
export function nextLabel(vehicle: Drive): string {
  vehicle.stepCount += 1;
  return `step${vehicle.stepCount}`;
}

/**
 * Reports `mileage` (by default the odometer now) as a record of `actor`'s type, and makes it the
 * latest reading: later readings continue from it, as the contract's state does (rule M3).
 */
export function report(vehicle: Drive, actor: ActorKey, mileage = vehicle.mileage): SubmitStep {
  const step = readingStep(vehicle, nextLabel(vehicle), actor, today(vehicle), mileage);
  vehicle.steps.push(step);
  vehicle.mileage = mileage;
  vehicle.lastReading = { label: step.label, actor, mileage, day: vehicle.day };
  return step;
}

/**
 * Reports a reading dated `day`, in the past, without moving the clock or the latest reading: a
 * backfilled record, which the contract stores without its on-chain check (rule M3).
 */
export function reportLate(vehicle: Drive, actor: ActorKey, mileage: number, day: number): string {
  const label = nextLabel(vehicle);
  vehicle.steps.push(readingStep(vehicle, label, actor, isoDate(day), mileage));
  return label;
}

/** The latest reading; episodes that compare with it need one. */
export function latestReading(vehicle: Drive): LastReading {
  if (vehicle.lastReading === undefined) throw new Error("This episode needs an earlier reading.");
  return vehicle.lastReading;
}

/** An organisation of the vehicle's country that reports mileage, chosen at random. */
export function anyReporter(vehicle: Drive): ActorKey {
  return vehicle.random.pick(READING_ACTORS[vehicle.country]);
}

/** `count` normal readings a few months to a year apart, with the odd accident or new owner. */
export function normalDriving(vehicle: Drive, count: number): void {
  for (let index = 0; index < count; index += 1) {
    drive(vehicle, 120, 330);
    report(vehicle, anyReporter(vehicle));
    if (vehicle.random.chance(0.15)) recordAccident(vehicle);
    if (vehicle.random.chance(0.12)) changeOwner(vehicle, "domestic");
  }
}

/** Normal driving until the latest reading is at least `minimum` km; some episodes need it. */
export function driveUntil(vehicle: Drive, minimum: number): void {
  while ((vehicle.lastReading?.mileage ?? 0) < minimum) normalDriving(vehicle, 1);
}

/** An insurer's accident record without a mileage. */
export function recordAccident(vehicle: Drive): void {
  drive(vehicle, 5, 40);
  const severity = vehicle.random.pick(["minor", "minor", "major"] as const);
  const area = vehicle.random.pick(DAMAGE_AREAS);
  vehicle.steps.push(accident(nextLabel(vehicle), today(vehicle), null, severity, [area]));
}

/** A register's ownership transfer: within the country, or the export or import half of a move. */
export function changeOwner(vehicle: Drive, kind: "domestic" | "export" | "import"): void {
  drive(vehicle, 5, 40);
  const register = REGISTER[vehicle.country];
  vehicle.steps.push(transfer(nextLabel(vehicle), register, today(vehicle), vehicle.country, kind));
}

/** True when two organisations are registered in different countries (the cross-border badge). */
export function crossesBorder(vehicle: Drive, first: ActorKey, second: ActorKey): boolean {
  return countryOf(vehicle, first) !== countryOf(vehicle, second);
}

function countryOf(vehicle: Drive, actor: ActorKey): string {
  return organisationOf(vehicle, actor).countryCode;
}

function organisationOf(vehicle: Drive, actor: ActorKey) {
  const organisation = vehicle.organisations.organisations.find((entry) => entry.key === actor);
  if (organisation === undefined) throw new Error(`orgs.dev.json has no organisation ${actor}.`);
  return organisation;
}

function readingStep(
  vehicle: Drive,
  label: string,
  actor: ActorKey,
  at: string,
  mileage: number,
): SubmitStep {
  const role = organisationOf(vehicle, actor).role;
  switch (role) {
    case "MANUFACTURER_ROLE":
      return connectedCarReading(label, at, mileage, actor);
    case "GARAGE_ROLE": {
      const codes = Object.keys(SERVICE_WORK_ITEMS) as (keyof typeof SERVICE_WORK_ITEMS)[];
      return service(label, actor, at, mileage, [vehicle.random.pick(codes)]);
    }
    case "INSPECTOR_ROLE":
      return inspection(label, actor, at, mileage);
    default:
      throw new Error(`${actor} (${role}) does not report readings in the generated fleet.`);
  }
}
