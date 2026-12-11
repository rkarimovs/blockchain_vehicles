import { demoVin } from "../config.ts";
import { connectedCarReading, inspection, resolve, service } from "./builders.ts";
import type { Scenario } from "./types.ts";

const NOTE = "Imported car with a miles odometer; 34,800 mi = 56,005 km.";

/** S6: a garage enters 34,800 (miles) a year after an inspection at 52,000 km. */
export const s06MilesAsKm: Scenario = {
  id: "S6",
  title: "Miles entered as km",
  vin: demoVin("S6"),
  steps: [
    connectedCarReading("reading2020", "2020-04-01", 21_000),
    inspection("inspection52000", "inspectorLv", "2022-04-01", 52_000),
    service("milesEntry", "garageLv", "2023-04-03", 34_800),
    resolve("milesEntry", "MileageDecrease", "UnitError", NOTE),
    resolve("milesEntry", "PossibleUnitError", "UnitError", NOTE),
  ],
  expectedFlags: [
    {
      record: "milesEntry",
      reason: "MileageDecrease",
      raisedBy: "contract",
      resolution: "UnitError",
    },
    {
      record: "milesEntry",
      reason: "PossibleUnitError",
      raisedBy: "checker",
      resolution: "UnitError",
    },
  ],
};
