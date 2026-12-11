import { z } from "zod";

/** VIN format from SPEC.md §4.1: 17 characters, letters I, O and Q excluded. */
export const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/;

/** Zod schema that trims and uppercases a VIN, then checks its format. */
export const vinSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(VIN_PATTERN, "A VIN has 17 characters: digits and letters except I, O and Q.");

/** Returns the normalised VIN, or throws a ZodError if the input is not a valid VIN. */
export function normaliseVin(rawVin: string): string {
  return vinSchema.parse(rawVin);
}
