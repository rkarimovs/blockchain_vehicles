import { describe, expect, it } from "vitest";
import { odometerDigits } from "../lib/odometer.ts";

describe("odometerDigits", () => {
  it("pads a short reading with leading zeros", () => {
    expect(odometerDigits(4_250)).toEqual([0, 0, 4, 2, 5, 0]);
  });

  it("keeps every digit of a reading longer than the minimum", () => {
    expect(odometerDigits(1_234_567)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});
