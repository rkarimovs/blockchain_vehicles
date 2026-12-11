import { countOf, formatDate } from "../../lib/labels.ts";
import type { ReportingSummary } from "../../lib/reportingSummary.ts";
import { CountryFlag } from "./CountryFlag.tsx";
import { OrganisationLabel } from "./OrganisationLabel.tsx";
import { StatTile } from "./StatTile.tsx";

/** Who reported the vehicle's records, from where and when, with the open flag count. */
export function ReportingSummaryCard({ summary }: { summary: ReportingSummary }) {
  return (
    <section
      aria-labelledby="summary-heading"
      className="flex-1 rounded border border-slate-300 bg-white p-4"
    >
      <h2 id="summary-heading" className="text-sm font-semibold text-slate-700">
        Who reported this vehicle
      </h2>
      <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatTile label="Records">{summary.recordCount}</StatTile>
        <StatTile label="Organisations">{summary.contributions.length}</StatTile>
        <StatTile label="Countries">
          <span className="flex flex-wrap gap-x-2 text-base">
            {summary.countryCodes.map((countryCode) => (
              <CountryFlag key={countryCode} countryCode={countryCode} />
            ))}
          </span>
        </StatTile>
        <StatTile label="Open flags" warning={summary.openFlagCount > 0}>
          {summary.openFlagCount}
          <span className="text-sm font-normal text-slate-600"> of {summary.flagCount}</span>
        </StatTile>
      </dl>
      <p className="mt-3 text-sm text-slate-600">
        Reported between {formatDate(summary.firstEventTime)} and{" "}
        {formatDate(summary.lastEventTime)}
        {summary.odometerCount > 1 && `, across ${summary.odometerCount} odometers`}.
      </p>
      <ul className="mt-2 divide-y divide-slate-200 text-sm">
        {summary.contributions.map((contribution) => (
          <li key={contribution.submitter} className="flex justify-between gap-4 py-1">
            <span>
              <OrganisationLabel organisation={contribution.organisation} />
            </span>
            <span className="whitespace-nowrap text-slate-600">
              {countOf(contribution.recordCount, "record")}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
