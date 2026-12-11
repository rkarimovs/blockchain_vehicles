// All scenarios from SPEC.md §9 in order (S12 is a stretch goal and not defined).
import { s01CleanHistory } from "./s01-clean-history.ts";
import { s02RollbackOneCountry } from "./s02-rollback-one-country.ts";
import { s03CrossBorderImport } from "./s03-cross-border-import.ts";
import { s04OdometerReplacement } from "./s04-odometer-replacement.ts";
import { s05TypoCorrection } from "./s05-typo-correction.ts";
import { s06MilesAsKm } from "./s06-miles-as-km.ts";
import { s07Unauthorised } from "./s07-unauthorised.ts";
import { s08TamperingAttempt } from "./s08-tampering-attempt.ts";
import { s09AlteredDocument } from "./s09-altered-document.ts";
import { s10BackfilledHistory } from "./s10-backfilled-history.ts";
import { s11Pause } from "./s11-pause.ts";
import { s13SuspiciousReplacement } from "./s13-suspicious-replacement.ts";
import type { Scenario } from "./types.ts";

/** Every defined scenario, in ID order. */
export const ALL_SCENARIOS: readonly Scenario[] = [
  s01CleanHistory,
  s02RollbackOneCountry,
  s03CrossBorderImport,
  s04OdometerReplacement,
  s05TypoCorrection,
  s06MilesAsKm,
  s07Unauthorised,
  s08TamperingAttempt,
  s09AlteredDocument,
  s10BackfilledHistory,
  s11Pause,
  s13SuspiciousReplacement,
];
