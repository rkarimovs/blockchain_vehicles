import { demoVin } from "../config.ts";
import { connectedCarReading, service } from "./builders.ts";
import type { Scenario } from "./types.ts";

/**
 * S2: a garage reports 80,000 km a month after the manufacturer reported 120,000 km. The contract
 * flags the decrease (M2); C3 adds a unit-error hint because 80,000 miles would fit (SPEC.md §9).
 */
export const s02RollbackOneCountry: Scenario = {
  id: "S2",
  title: "Rollback in one country",
  vin: demoVin("S2"),
  steps: [
    connectedCarReading("reading2022", "2022-05-01", 98_000),
    connectedCarReading("reading120k", "2023-05-01", 120_000),
    service("rollback", "garageLv", "2023-06-01", 80_000),
  ],
  expectedFlags: [
    { record: "rollback", reason: "MileageDecrease", raisedBy: "contract", crossBorder: true },
    { record: "rollback", reason: "PossibleUnitError", raisedBy: "checker" },
  ],
};
