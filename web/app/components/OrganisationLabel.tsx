import type { OrganisationInfo } from "@vlh/shared";
import { ROLE_LABELS } from "../../lib/labels.ts";
import { CountryFlag } from "./CountryFlag.tsx";

/** "Name (LV, Garage)" with the country's flag, or a note that the account was never registered. */
export function OrganisationLabel({
  organisation,
}: {
  organisation: OrganisationInfo | undefined;
}) {
  if (organisation === undefined) return <>an unregistered account</>;
  return (
    <>
      {organisation.name} (<CountryFlag countryCode={organisation.countryCode} />,{" "}
      {ROLE_LABELS[organisation.role]})
    </>
  );
}
