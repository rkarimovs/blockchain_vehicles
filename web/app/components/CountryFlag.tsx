import { countryName } from "../../lib/countries.ts";

/**
 * A country code with its flag from flag-icons. The code stays as text, so the flag is decoration
 * and the country is readable without it; the full name shows on hover.
 */
export function CountryFlag({ countryCode }: { countryCode: string }) {
  const name = countryName(countryCode);
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap" title={name}>
      {name !== undefined && (
        <span
          className={`fi fi-${countryCode.toLowerCase()} rounded-sm shadow-sm`}
          aria-hidden="true"
        />
      )}
      {countryCode}
    </span>
  );
}
