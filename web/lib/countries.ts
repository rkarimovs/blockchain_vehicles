// Country names for the two-letter codes organisations register with, from the flag-icons
// package's country list. A code the list does not know gets no flag, only its letters.
import countryList from "flag-icons/country.json" with { type: "json" };
import { z } from "zod";

const countryListSchema = z.array(z.object({ code: z.string(), name: z.string() }));

const COUNTRY_NAMES: ReadonlyMap<string, string> = new Map(
  countryListSchema.parse(countryList).map((country) => [country.code.toUpperCase(), country.name]),
);

/** The country's English name for a code such as "LV", or undefined if flag-icons has no flag. */
export function countryName(countryCode: string): string | undefined {
  return COUNTRY_NAMES.get(countryCode.toUpperCase());
}
