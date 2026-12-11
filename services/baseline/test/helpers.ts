import { openContentStore, type RecordSubmission } from "@vlh/shared";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Address, Hex } from "viem";
import { createRepository, openDatabase } from "../src/repository.ts";
import { createBaselineService } from "../src/service.ts";

// Fixed accounts and times keep the tests deterministic.
export const NOW = 1_800_000_000;
export const DAY = 86_400;
export const VEHICLE: Hex = `0x${"11".repeat(32)}`;
export const DETAILS: Hex = `0x${"22".repeat(32)}`;
export const DOCUMENT: Hex = `0x${"33".repeat(32)}`;
export const NOTE: Hex = `0x${"44".repeat(32)}`;
export const ADMIN: Address = "0x000000000000000000000000000000000000Ad00";
export const MANUFACTURER: Address = "0x00000000000000000000000000000000000000D1";
export const GARAGE: Address = "0x00000000000000000000000000000000000000A2";
export const OTHER_GARAGE: Address = "0x00000000000000000000000000000000000000A3";
export const INSURER: Address = "0x00000000000000000000000000000000000000a6";
export const CHECKER: Address = "0x00000000000000000000000000000000000000C9";
export const REVIEWER: Address = "0x00000000000000000000000000000000000000ca";
export const OUTSIDER: Address = "0x00000000000000000000000000000000000000eE";

/** A fresh service with an admin and one organisation per role used in the tests. */
export function freshBaseline() {
  const database = openDatabase(":memory:");
  const repository = createRepository(database);
  const store = openContentStore(mkdtempSync(join(tmpdir(), "vlh-baseline-test-")));
  const service = createBaselineService({
    repository,
    store,
    checkerConfig: { maxKmPerDay: 1500, maxKmSameDay: 1500, pollIntervalMs: 1000 },
    now: () => NOW,
  });
  const adminKey = service.initialise(ADMIN);
  const keys: Record<string, string | null> = { admin: adminKey };
  const register = (
    account: Address,
    role: Parameters<typeof service.registerOrganisation>[1]["role"],
    country = "LV",
  ) =>
    (keys[account] = service.registerOrganisation(ADMIN, {
      account,
      role,
      name: `Org ${account.slice(-2)}`,
      countryCode: country,
    }));
  register(MANUFACTURER, "MANUFACTURER_ROLE", "DE");
  register(GARAGE, "GARAGE_ROLE");
  register(OTHER_GARAGE, "GARAGE_ROLE");
  register(INSURER, "INSURER_ROLE");
  register(CHECKER, "CHECKER_ROLE");
  register(REVIEWER, "REVIEWER_ROLE");
  return { database, repository, service, keys };
}

/** A submission with sensible defaults. */
export function submission(overrides: Partial<RecordSubmission> = {}): RecordSubmission {
  return {
    vehicleId: VEHICLE,
    recordType: "Service",
    mileage: 50_000,
    eventTime: NOW - 30 * DAY,
    detailsHash: DETAILS,
    documentHash: null,
    correctsRecordId: 0,
    ...overrides,
  };
}

/** Runs `action` and returns the BaselineError name it throws. */
export function errorNameOf(action: () => unknown): string | undefined {
  try {
    action();
  } catch (error) {
    if (error instanceof Error && "errorName" in error) return String(error.errorName);
    throw error;
  }
  return undefined;
}
