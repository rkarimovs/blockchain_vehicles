import { demoVin } from "../config.ts";
import { connectedCarReading, correction, resolve, service } from "./builders.ts";
import type { Scenario } from "./types.ts";

const typo = service("typo", "garageLv", "2022-06-01", 412_000);

/** S5: the garage types 412,000 for 41,200, corrects it, and the reviewer resolves the flag. */
export const s05TypoCorrection: Scenario = {
  id: "S5",
  title: "Typo and correction",
  vin: demoVin("S5"),
  steps: [
    connectedCarReading("reading2021", "2021-03-01", 22_000),
    connectedCarReading("reading2022", "2022-03-01", 38_500),
    typo,
    correction("correction", typo, 41_200),
    resolve(
      "typo",
      "ImplausibleRate",
      "DataEntryError",
      "Garage confirmed a typing error; corrected to 41,200 km.",
    ),
    connectedCarReading("reading43000", "2022-09-01", 43_000),
    { kind: "read", record: "typo" },
    { kind: "expectRecord", record: "typo", effectiveMileage: 41_200 },
  ],
  expectedFlags: [
    {
      record: "typo",
      reason: "ImplausibleRate",
      raisedBy: "checker",
      resolution: "DataEntryError",
    },
  ],
};
