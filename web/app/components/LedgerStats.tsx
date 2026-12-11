import { connectLedger } from "../../lib/ledger.ts";
import { summariseLedger, type LedgerTotals } from "../../lib/ledgerTotals.ts";
import { CountryFlag } from "./CountryFlag.tsx";
import { Notice } from "./Notice.tsx";
import { StatTile } from "./StatTile.tsx";

/**
 * What the whole ledger holds right now. If the chain cannot be reached, the rest of the home
 * page still shows, with a note in place of the numbers.
 */
export async function LedgerStats() {
  let totals: LedgerTotals;
  try {
    totals = await readTotals();
  } catch (error) {
    console.error(
      `Reading ledger statistics failed: ${error instanceof Error ? error.name : "unknown"}`,
    );
    return (
      <Notice kind="info">
        Ledger statistics are not available: the ledger could not be reached. Try again in a moment.
      </Notice>
    );
  }
  return (
    <section aria-labelledby="ledger-stats" className="mt-10">
      <h2 id="ledger-stats" className="text-lg font-semibold">
        On the ledger now
      </h2>
      <dl className="mt-3 grid grid-cols-2 gap-2 rounded border border-slate-200 bg-white p-3 sm:grid-cols-5">
        <StatTile label="Vehicles">{totals.vehicleCount}</StatTile>
        <StatTile label="Records">{totals.recordCount}</StatTile>
        <StatTile label="Open flags" warning={totals.openFlagCount > 0}>
          {totals.openFlagCount}
          <span className="text-sm font-normal text-slate-600"> of {totals.flagCount}</span>
        </StatTile>
        <StatTile label="Organisations">{totals.activeOrganisationCount}</StatTile>
        <StatTile label="Countries">
          <span className="flex flex-wrap gap-x-2 text-base">
            {totals.countryCodes.map((countryCode) => (
              <CountryFlag key={countryCode} countryCode={countryCode} />
            ))}
          </span>
        </StatTile>
      </dl>
    </section>
  );
}

async function readTotals(): Promise<LedgerTotals> {
  const { reader } = connectLedger();
  const [vehicleIds, recordCount, flags, organisations] = await Promise.all([
    reader.readVehicleIds(),
    reader.readRecordCount(),
    reader.readAllFlags(),
    reader.readOrganisations(),
  ]);
  return summariseLedger({ vehicleIds, recordCount, flags, organisations });
}
