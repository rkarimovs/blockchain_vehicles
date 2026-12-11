import { demoVin } from "../config.ts";
import { connectedCarReading, inspection, replacement } from "./builders.ts";
import type { Scenario } from "./types.ts";

const WORK_ORDER =
  "Garage Alfa Riga - work order 2023-0601\nInstrument cluster replaced.\n" +
  "Old odometer final reading: 90,000 km. New odometer: 0 km.";

/** S13: a replacement states an old reading of 90,000 km after a reading of 150,000 km (C4). */
export const s13SuspiciousReplacement: Scenario = {
  id: "S13",
  title: "Suspicious replacement",
  vin: demoVin("S13"),
  steps: [
    connectedCarReading("reading2020", "2020-05-01", 60_000),
    inspection("inspection2022", "inspectorLv", "2022-05-01", 120_000),
    connectedCarReading("reading150k", "2023-05-01", 150_000),
    replacement("replacement", "garageLv", "2023-06-01", 90_000, 0, WORK_ORDER),
  ],
  expectedFlags: [{ record: "replacement", reason: "SuspiciousReplacement", raisedBy: "checker" }],
};
