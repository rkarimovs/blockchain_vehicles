import { demoVin } from "../config.ts";
import { connectedCarReading, service } from "./builders.ts";
import type { Scenario } from "./types.ts";

/** S10: a record dated between two existing readings arrives late and is lower than the first. */
export const s10BackfilledHistory: Scenario = {
  id: "S10",
  title: "Backfilled history",
  vin: demoVin("S10"),
  steps: [
    connectedCarReading("reading2022", "2022-01-10", 50_000),
    connectedCarReading("reading2023", "2023-01-10", 70_000),
    service("backfilled", "garageLv", "2022-07-10", 45_000),
    { kind: "expectVehicleState", lastMileageRecord: "reading2023", lastMileage: 70_000 },
  ],
  expectedFlags: [
    { record: "backfilled", reason: "MileageDecrease", raisedBy: "checker", crossBorder: true },
  ],
};
