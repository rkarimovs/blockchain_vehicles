// The home page's ledger statistics: what the whole deployment holds right now.
import type { LedgerFlag, OrganisationInfo } from "@vlh/shared";
import type { Hex } from "viem";

/** Counts across the whole deployment. */
export interface LedgerTotals {
  vehicleCount: number;
  recordCount: number;
  flagCount: number;
  openFlagCount: number;
  /** Organisations that can still submit; deactivated ones keep their records but are not counted. */
  activeOrganisationCount: number;
  /** Countries of the active organisations, sorted. */
  countryCodes: string[];
}

/** Counts what the deployment holds from what the ledger reader returned. */
export function summariseLedger(ledger: {
  vehicleIds: readonly Hex[];
  recordCount: number;
  flags: readonly LedgerFlag[];
  organisations: readonly OrganisationInfo[];
}): LedgerTotals {
  const active = ledger.organisations.filter((organisation) => organisation.active);
  return {
    vehicleCount: ledger.vehicleIds.length,
    recordCount: ledger.recordCount,
    flagCount: ledger.flags.length,
    openFlagCount: ledger.flags.filter((flag) => flag.resolution === "None").length,
    activeOrganisationCount: active.length,
    countryCodes: [...new Set(active.map((organisation) => organisation.countryCode))].sort(),
  };
}
