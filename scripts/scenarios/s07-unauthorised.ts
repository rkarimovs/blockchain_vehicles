import { accident, connectedCarReading, resolve, service } from "./builders.ts";
import type { Scenario } from "./types.ts";

/**
 * S7: unauthorised submissions all revert with the right custom error. A rollback first gives the
 * checker a flag to try to resolve. The garage drop is to 60,000 km so no unit-error hint applies.
 */
export const s07Unauthorised: Scenario = {
  id: "S7",
  title: "Unauthorised submissions",
  vin: "ZZZDEM00S70000007",
  steps: [
    connectedCarReading("reading120k", "2023-05-01", 120_000),
    service("rollback", "garageLv", "2023-06-01", 60_000),
    {
      kind: "expectRevert",
      error: "MissingRole",
      attempt: {
        ...accident("inspectorAccident", "2023-06-02", null, "minor", ["front"]),
        actor: "inspectorLv",
      },
    },
    {
      kind: "expectRevert",
      error: "NotRegisteredOrganisation",
      // The baseline cannot tell an unregistered account apart: without an API key it is unknown.
      baselineError: "Unauthenticated",
      attempt: service("outsiderService", "outsider", "2023-06-03", 61_000),
    },
    { kind: "deactivate", organisation: "garageDe" },
    {
      kind: "expectRevert",
      error: "OrganisationInactive",
      attempt: service("deactivatedService", "garageDe", "2023-06-04", 61_500),
    },
    {
      kind: "expectRevert",
      error: "MissingRole",
      attempt: {
        ...resolve("rollback", "MileageDecrease", "Dismissed", "Not mine to resolve."),
        actor: "checker",
      },
    },
    { kind: "expectRecordCount", count: 2 },
  ],
  expectedFlags: [{ record: "rollback", reason: "MileageDecrease", raisedBy: "contract" }],
};
