// The review desk's side of a generated vehicle: each flag an episode raises is expected on the
// vehicle, and some are resolved with a reason and a note, as a reviewer would (rule 9: people
// decide). The rest stay open, so the review queue has work in it.
import type { ResolutionName } from "@vlh/shared";
import { resolve } from "../scenarios/builders.ts";
import type { ExpectedFlag } from "../scenarios/types.ts";
import type { Drive } from "./drive.ts";

/** Share of flags the review desk has not looked at yet. */
const OPEN_SHARE = 0.4;

/** A decision the review desk may take on a flag, with the note it writes. */
export interface Decision {
  resolution: ResolutionName;
  note: string;
}

/** The decision for an episode's flags: one of `options`, or undefined to leave them open. */
export function decide(vehicle: Drive, options: readonly Decision[]): Decision | undefined {
  return vehicle.random.chance(OPEN_SHARE) ? undefined : vehicle.random.pick(options);
}

/**
 * Expects a flag on `record` and, when there is a decision, resolves it. Call it after the step
 * that raises the flag (the checker runs after every step).
 */
export function expectFlag(
  vehicle: Drive,
  flag: Omit<ExpectedFlag, "resolution">,
  decision: Decision | undefined,
): void {
  vehicle.expectedFlags.push({ ...flag, resolution: decision?.resolution ?? "None" });
  if (decision !== undefined) {
    vehicle.steps.push(resolve(flag.record, flag.reason, decision.resolution, decision.note));
  }
}

/** How the description shows a decision: "open", or the resolution in words. */
export function outcome(decision: Decision | undefined): string {
  return decision === undefined ? "open" : RESOLUTION_WORDS[decision.resolution];
}

const RESOLUTION_WORDS: Record<ResolutionName, string> = {
  None: "open",
  ConfirmedFraud: "fraud confirmed",
  OdometerReplaced: "replacement accepted",
  DataEntryError: "typing error",
  UnitError: "unit error",
  Dismissed: "dismissed",
};
