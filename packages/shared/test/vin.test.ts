import { describe, expect, it } from "vitest";
import { normaliseVin } from "../src/vin.ts";

describe("normaliseVin", () => {
  it("trims and uppercases a valid VIN", () => {
    expect(normaliseVin("  zzzdem00000000001 ")).toBe("ZZZDEM00000000001");
  });

  it("rejects a VIN that is not 17 characters long", () => {
    expect(() => normaliseVin("ZZZDEM0000000001")).toThrow();
  });

  it.each(["I", "O", "Q"])("rejects a VIN containing the letter %s", (letter) => {
    expect(() => normaliseVin(`ZZZDEM0000000000${letter}`)).toThrow();
  });
});
