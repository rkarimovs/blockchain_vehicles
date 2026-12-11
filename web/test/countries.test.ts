import { describe, expect, it } from "vitest";
import { countryName } from "../lib/countries.ts";

describe("countryName", () => {
  it("names the countries of the demo organisations, whatever the letter case", () => {
    expect([countryName("LV"), countryName("de")]).toEqual(["Latvia", "Germany"]);
  });

  it("returns undefined for a code that has no flag", () => {
    expect(countryName("QQ")).toBeUndefined();
  });
});
