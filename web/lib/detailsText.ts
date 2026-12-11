// Off-chain record details as label/value lines for the timeline.
import { DETAILS_SCHEMAS, type RecordTypeName } from "@vlh/shared";

/** Label/value lines for stored details, or undefined if they do not match the schema. */
export function describeDetails(
  recordType: RecordTypeName,
  stored: unknown,
): [string, string][] | undefined {
  const parsed = DETAILS_SCHEMAS[recordType].safeParse(stored);
  if (!parsed.success) return undefined;
  const details = parsed.data;
  if ("source" in details) {
    return [["Fault codes", details.faultCodes?.join(", ") || "none reported"]];
  }
  if ("workItems" in details) {
    const lines: [string, string][] = [
      ["Work", details.workItems.map((item) => item.description).join("; ")],
    ];
    return details.note === undefined ? lines : [...lines, ["Note", details.note]];
  }
  if ("result" in details) {
    return [
      ["Result", details.result],
      ["Defects", details.defects.join(", ") || "none"],
    ];
  }
  if ("severity" in details) {
    return [
      ["Severity", details.severity],
      ["Damage", details.damageAreas.join(", ")],
    ];
  }
  if ("transferKind" in details) {
    return [
      ["Transfer", `${details.transferKind} on ${details.transferDate}`],
      ["Country", details.countryCode],
    ];
  }
  return [
    ["Old odometer's last reading", `${details.oldOdometerReading.toLocaleString("en-GB")} km`],
    ["Reason", details.reason],
  ];
}
