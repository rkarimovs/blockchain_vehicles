import { demoVin } from "../config.ts";
import { connectedCarReading, inspection, replacement, service } from "./builders.ts";
import type { Scenario } from "./types.ts";

const REPLACEMENT_INVOICE =
  "Garage Alfa Riga - work order 2023-0915\nInstrument cluster replaced (cluster failure).\n" +
  "Old odometer final reading: 150,200 km. New odometer: 0 km.";

/** S4: a documented odometer replacement resets the reading; later low readings are not flagged. */
export const s04OdometerReplacement: Scenario = {
  id: "S4",
  title: "Legitimate odometer replacement",
  vin: demoVin("S4"),
  steps: [
    connectedCarReading("reading2019", "2019-02-01", 20_000),
    service("service2021", "garageLv", "2021-02-01", 85_000),
    inspection("inspection2023", "inspectorLv", "2023-01-10", 140_000),
    connectedCarReading("reading150k", "2023-09-01", 150_000),
    replacement("replacement", "garageLv", "2023-09-15", 150_200, 0, REPLACEMENT_INVOICE),
    connectedCarReading("reading4000", "2023-12-15", 4000),
    service("service9000", "garageLv", "2024-03-15", 9000),
    { kind: "expectRecord", record: "reading150k", epoch: 0 },
    { kind: "expectRecord", record: "replacement", epoch: 1, oldOdometerReading: 150_200 },
    { kind: "expectRecord", record: "reading4000", epoch: 1 },
    { kind: "expectRecord", record: "service9000", epoch: 1 },
  ],
  expectedFlags: [],
};
