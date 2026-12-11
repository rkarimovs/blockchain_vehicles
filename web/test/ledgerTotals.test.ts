import type { OrganisationInfo } from "@vlh/shared";
import { describe, expect, it } from "vitest";
import { summariseLedger } from "../lib/ledgerTotals.ts";
import { decreaseFlag } from "./historyFixtures.ts";

function organisation(countryCode: string, active: boolean): OrganisationInfo {
  return {
    account: "0x00000000000000000000000000000000000000a1",
    name: `Org ${countryCode}`,
    countryCode,
    role: "GARAGE_ROLE",
    active,
    registeredAt: 1,
  };
}

describe("summariseLedger", () => {
  it("counts vehicles, records and open flags apart from resolved ones", () => {
    const totals = summariseLedger({
      vehicleIds: [`0x${"11".repeat(32)}`, `0x${"22".repeat(32)}`],
      recordCount: 7,
      flags: [decreaseFlag(1, 3), decreaseFlag(2, 5, { resolution: "UnitError" })],
      organisations: [],
    });
    expect(totals).toMatchObject({
      vehicleCount: 2,
      recordCount: 7,
      flagCount: 2,
      openFlagCount: 1,
    });
  });

  it("counts only active organisations and lists their countries once, sorted", () => {
    const totals = summariseLedger({
      vehicleIds: [],
      recordCount: 0,
      flags: [],
      organisations: [
        organisation("LV", true),
        organisation("DE", true),
        organisation("LV", true),
        organisation("EE", false),
      ],
    });
    expect([totals.activeOrganisationCount, totals.countryCodes]).toEqual([3, ["DE", "LV"]]);
  });
});
