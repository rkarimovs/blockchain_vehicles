// The generated fleet: 30 synthetic vehicles, each a normal life plus one or two episodes from
// SPEC.md §9 with random numbers, dates and organisations. The same seed gives the same fleet.
import type { DemoVehicles, DevOrganisations } from "@vlh/shared";
import type { Scenario } from "../scenarios/types.ts";
import {
  INSPECTOR,
  GARAGE,
  anyReporter,
  changeOwner,
  drive,
  normalDriving,
  report,
  startDrive,
  type Country,
  type Drive,
} from "./drive.ts";
import {
  backfilled,
  milesAsKm,
  quietCorrection,
  rateJump,
  rollback,
  rollbackLikeMiles,
  typoCorrection,
} from "./mileageEpisodes.ts";
import { legitimateReplacement, moveTo, suspiciousReplacement } from "./odometerEpisodes.ts";
import { createRandom, FLEET_SEED, type Random } from "./random.ts";

/** One kind of vehicle life: where it starts and what happens to it. */
interface Recipe {
  title: string;
  country: Country;
  play: (vehicle: Drive) => void;
}

/** A move to `destination`, then an inspection there soon after arrival. */
function importAndInspect(vehicle: Drive, destination: Country): void {
  moveTo(vehicle, destination);
  drive(vehicle, 10, 40);
  report(vehicle, INSPECTOR[destination]);
}

const RECIPES: Recipe[] = [
  { title: "Clean history", country: "LV", play: (v) => normalDriving(v, 9) },
  { title: "Clean history", country: "DE", play: (v) => normalDriving(v, 8) },
  { title: "Clean history", country: "LV", play: (v) => normalDriving(v, 5) },
  {
    title: "Clean history, three owners",
    country: "DE",
    play: (v) => {
      normalDriving(v, 3);
      changeOwner(v, "domestic");
      normalDriving(v, 3);
      changeOwner(v, "domestic");
      normalDriving(v, 2);
    },
  },
  {
    title: "Honest import",
    country: "DE",
    play: (v) => {
      normalDriving(v, 4);
      importAndInspect(v, "LV");
      normalDriving(v, 3);
    },
  },
  {
    title: "Honest export",
    country: "LV",
    play: (v) => {
      normalDriving(v, 5);
      importAndInspect(v, "DE");
      normalDriving(v, 2);
    },
  },
  {
    title: "Corrected reading",
    country: "LV",
    play: (v) => {
      normalDriving(v, 4);
      quietCorrection(v, GARAGE.LV);
      normalDriving(v, 2);
    },
  },
  {
    title: "Legitimate odometer replacement",
    country: "LV",
    play: (v) => {
      normalDriving(v, 5);
      legitimateReplacement(v);
      normalDriving(v, 3);
    },
  },
  {
    title: "Legitimate odometer replacement",
    country: "DE",
    play: (v) => {
      normalDriving(v, 4);
      legitimateReplacement(v);
      normalDriving(v, 3);
    },
  },
  ...rollbackRecipes(),
  ...mistakeRecipes(),
  ...comboRecipes(),
];

function rollbackRecipes(): Recipe[] {
  const inCountry = (country: Country, actor: "garage" | "inspector"): Recipe => ({
    title: `Rollback in ${country}`,
    country,
    play: (v) => {
      normalDriving(v, 5);
      rollback(v, actor === "garage" ? GARAGE[country] : INSPECTOR[country]);
      normalDriving(v, 2);
    },
  });
  const onImport = (from: Country, to: Country): Recipe => ({
    title: `Rollback on import to ${to}`,
    country: from,
    play: (v) => {
      normalDriving(v, 5);
      moveTo(v, to);
      rollback(v, v.random.pick([INSPECTOR[to], GARAGE[to]]));
      normalDriving(v, 2);
    },
  });
  return [
    inCountry("LV", "garage"),
    inCountry("LV", "inspector"),
    inCountry("DE", "garage"),
    onImport("DE", "LV"),
    onImport("DE", "LV"),
    onImport("LV", "DE"),
    {
      title: "Rollback that fits as miles",
      country: "LV",
      play: (v) => {
        normalDriving(v, 5);
        rollbackLikeMiles(v, GARAGE.LV);
        normalDriving(v, 1);
      },
    },
  ];
}

function mistakeRecipes(): Recipe[] {
  const after = (title: string, country: Country, episode: (v: Drive) => void): Recipe => ({
    title,
    country,
    play: (v) => {
      normalDriving(v, 4);
      episode(v);
      normalDriving(v, 2);
    },
  });
  return [
    after("Suspicious replacement", "LV", suspiciousReplacement),
    after("Suspicious replacement", "DE", suspiciousReplacement),
    after("Typo and correction", "LV", (v) => typoCorrection(v, GARAGE.LV)),
    after("Typo and correction", "DE", (v) => typoCorrection(v, INSPECTOR.DE)),
    after("Miles entered as km", "LV", (v) => milesAsKm(v, GARAGE.LV)),
    after("Miles entered as km", "DE", (v) => milesAsKm(v, INSPECTOR.DE)),
    after("Backfilled history", "LV", backfilled),
    after("Backfilled history", "DE", backfilled),
    after("Implausible jump", "LV", rateJump),
    after("Implausible jump", "DE", rateJump),
  ];
}

function comboRecipes(): Recipe[] {
  return [
    {
      title: "Replacement, then a rollback",
      country: "LV",
      play: (v) => {
        normalDriving(v, 4);
        legitimateReplacement(v);
        normalDriving(v, 2);
        rollback(v, GARAGE.LV);
      },
    },
    {
      title: "Typo, then a rollback on import",
      country: "DE",
      play: (v) => {
        normalDriving(v, 3);
        typoCorrection(v, GARAGE.DE);
        normalDriving(v, 1);
        moveTo(v, "LV");
        rollback(v, INSPECTOR.LV);
      },
    },
    {
      title: "Two rollbacks",
      country: "LV",
      play: (v) => {
        normalDriving(v, 4);
        rollback(v, GARAGE.LV);
        normalDriving(v, 2);
        rollback(v, anyReporter(v));
      },
    },
    {
      title: "Import, then a suspicious replacement",
      country: "DE",
      play: (v) => {
        normalDriving(v, 3);
        importAndInspect(v, "LV");
        normalDriving(v, 1);
        suspiciousReplacement(v);
        normalDriving(v, 1);
      },
    },
  ];
}

/** A generated vehicle: its scenario and the one-line description the home page shows. */
export type FleetVehicle = Scenario & { description: string };

/** The generated fleet, in a shuffled order, with IDs F01 to F30. */
export function generateFleet(organisations: DevOrganisations): FleetVehicle[] {
  const random = createRandom(FLEET_SEED);
  return shuffle(random, RECIPES).map((recipe, index) => {
    const number = String(index + 1).padStart(2, "0");
    const vehicle = startDrive(random, organisations, recipe.country);
    recipe.play(vehicle);
    return {
      id: `F${number}`,
      title: recipe.title,
      vin: `ZZZFLT00F${number}${String(random.int(0, 999_999)).padStart(6, "0")}`,
      steps: vehicle.steps,
      expectedFlags: vehicle.expectedFlags,
      description: describe(vehicle),
    };
  });
}

/** The fleet as config/demo-fleet.json lists it. */
export function fleetVehicles(fleet: readonly FleetVehicle[]): DemoVehicles {
  return fleet.map(({ id, vin, description }) => ({ scenarioId: id, vin, description }));
}

function describe(vehicle: Drive): string {
  const records = vehicle.steps.filter((step) => step.kind === "submit" || step.kind === "replace");
  const flags = vehicle.expectedFlags.length;
  const open = vehicle.expectedFlags.filter((flag) => flag.resolution === "None").length;
  const flagSummary = flags === 0 ? "no flags" : `${counted(flags, "flag")}, ${open} open`;
  const parts = [...vehicle.notes, counted(records.length, "record"), flagSummary];
  const description = parts.join("; ");
  return description.charAt(0).toUpperCase() + description.slice(1) + ".";
}

function counted(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/** The items in a random order: each gets a random sort key. */
function shuffle<T>(random: Random, items: readonly T[]): T[] {
  return items
    .map((item) => ({ item, key: random.between(0, 1) }))
    .sort((first, second) => first.key - second.key)
    .map(({ item }) => item);
}
