// Compares the flags a vehicle ended up with against a scenario's expected flags (resolution 3.16:
// the flag set must match exactly, no missing and no extra flags).
import { isCrossBorderDecrease, type VehicleHistory } from "@vlh/shared";
import type { ExpectedFlag, Scenario } from "./types.ts";

/** One flag as found on-chain, described in the same terms as an expected flag. */
export interface ActualFlag {
  record: string;
  reason: string;
  raisedBy: "contract" | "checker";
  resolution: string;
  crossBorder: boolean;
}

/** The vehicle's flags, with record IDs replaced by the scenario's step labels. */
export function actualFlags(
  history: VehicleHistory,
  recordIds: ReadonlyMap<string, number>,
): ActualFlag[] {
  const labels = new Map([...recordIds].map(([label, recordId]) => [recordId, label]));
  return history.flags.map((flag) => ({
    record: labels.get(flag.recordId) ?? `record ${flag.recordId}`,
    reason: flag.reason,
    raisedBy: flag.raisedByContract ? "contract" : "checker",
    resolution: flag.resolution,
    crossBorder: isCrossBorderDecrease(history, flag.recordId),
  }));
}

/** Returns one line per mismatch; an empty list means the flags match exactly. */
export function compareFlags(scenario: Scenario, actual: readonly ActualFlag[]): string[] {
  const unmatched = [...actual];
  const problems: string[] = [];
  for (const expected of scenario.expectedFlags) {
    const index = unmatched.findIndex((candidate) => matches(expected, candidate));
    if (index === -1) problems.push(`missing: ${describeFlag(expected)}`);
    else unmatched.splice(index, 1);
  }
  for (const extra of unmatched) problems.push(`unexpected: ${describeFlag(extra)}`);
  return problems;
}

function matches(expected: ExpectedFlag, actual: ActualFlag): boolean {
  return (
    expected.record === actual.record &&
    expected.reason === actual.reason &&
    expected.raisedBy === actual.raisedBy &&
    (expected.resolution ?? "None") === actual.resolution &&
    (expected.crossBorder === undefined || expected.crossBorder === actual.crossBorder)
  );
}

/** One line describing a flag, for reports. */
export function describeFlag(flag: ExpectedFlag | ActualFlag): string {
  const resolution = flag.resolution ?? "None";
  const crossBorder = flag.crossBorder === undefined ? "" : `, crossBorder ${flag.crossBorder}`;
  return `${flag.reason} on "${flag.record}" by ${flag.raisedBy} (${resolution}${crossBorder})`;
}
