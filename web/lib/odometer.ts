// Digits for the vehicle page's odometer display.

/** Digits a car odometer shows at least; shorter readings get leading zeros, as on a dashboard. */
export const MIN_ODOMETER_DIGITS = 6;

/** The digits of a reading in kilometres, padded with leading zeros: 4,250 → [0, 0, 4, 2, 5, 0]. */
export function odometerDigits(kilometres: number): number[] {
  return String(kilometres).padStart(MIN_ODOMETER_DIGITS, "0").split("").map(Number);
}
