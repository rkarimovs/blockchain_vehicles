import { demoVin } from "../config.ts";
import { accident, connectedCarReading, inspection, service, transfer } from "./builders.ts";
import type { Scenario } from "./types.ts";

/** S1: five years of consistent records from every kind of organisation; no flags. */
export const s01CleanHistory: Scenario = {
  id: "S1",
  title: "Clean history",
  vin: demoVin("S1"),
  steps: [
    transfer("firstRegistration", "registryLv", "2020-03-10", "LV", "domestic"),
    connectedCarReading("reading2020", "2020-09-10", 9800),
    service("service2021", "garageLv", "2021-03-15", 18_500),
    inspection("inspection2022", "inspectorLv", "2022-03-20", 37_200),
    accident("minorAccident", "2022-08-05", 44_100, "minor", ["rear"]),
    service("service2023", "garageLv", "2023-03-18", 55_300, ["oil-change", "brakes"]),
    connectedCarReading("reading2023", "2023-09-01", 63_900),
    inspection("inspection2024", "inspectorLv", "2024-03-22", 74_800),
    transfer("domesticSale", "registryLv", "2024-11-12", "LV", "domestic"),
    service("service2025", "garageLv", "2025-03-25", 92_000),
  ],
  expectedFlags: [],
};
