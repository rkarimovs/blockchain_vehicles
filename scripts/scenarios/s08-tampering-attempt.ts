import { demoVin } from "../config.ts";
import { service } from "./builders.ts";
import type { Scenario } from "./types.ts";

/**
 * S8: the admin cannot edit the original (no such function; checked by the G3 contract test). A
 * grantRole-only submission reverts (AC1). After registering itself, its record is stored under
 * the admin's own address and registry entry, visible in the history.
 */
export const s08TamperingAttempt: Scenario = {
  id: "S8",
  title: "Tampering attempt",
  vin: demoVin("S8"),
  steps: [
    service("original", "garageLv", "2022-02-01", 30_000),
    { kind: "grantRole", role: "GARAGE_ROLE", account: "admin" },
    {
      kind: "expectRevert",
      error: "NotRegisteredOrganisation",
      attempt: service("grantRoleOnly", "admin", "2023-02-01", 45_000),
    },
    {
      kind: "register",
      account: "admin",
      role: "GARAGE_ROLE",
      name: "Consortium Secretariat",
      countryCode: "LV",
    },
    service("adminRecord", "admin", "2023-02-01", 45_000),
    { kind: "read", record: "original" },
    { kind: "expectRecord", record: "original", submitter: "garageLv", effectiveMileage: 30_000 },
    { kind: "expectRecord", record: "adminRecord", submitter: "admin" },
    { kind: "expectRecordCount", count: 2 },
  ],
  expectedFlags: [],
  baselineSkip:
    "Tests contract mechanics (grantRole versus registration). The baseline's counterpart is the tamper script: an operator edits rows directly.",
};
