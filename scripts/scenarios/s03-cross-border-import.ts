import { demoVin } from "../config.ts";
import { connectedCarReading, inspection, transfer } from "./builders.ts";
import type { Scenario } from "./types.ts";

/** S3: German history up to 180,000 km, export to Latvia, then a Latvian inspection at 92,000 km. */
export const s03CrossBorderImport: Scenario = {
  id: "S3",
  title: "Cross-border import rollback",
  vin: demoVin("S3"),
  steps: [
    connectedCarReading("reading2019", "2019-04-01", 45_000),
    inspection("inspectionDe2020", "inspectorDe", "2020-04-01", 98_000),
    connectedCarReading("reading2021", "2021-04-01", 140_000),
    inspection("inspectionDe2022", "inspectorDe", "2022-03-15", 180_000),
    transfer("exportDe", "registryDe", "2022-05-02", "DE", "export"),
    transfer("importLv", "registryLv", "2022-05-20", "LV", "import"),
    inspection("inspectionLv", "inspectorLv", "2022-06-01", 92_000),
  ],
  expectedFlags: [
    { record: "inspectionLv", reason: "MileageDecrease", raisedBy: "contract", crossBorder: true },
  ],
};
