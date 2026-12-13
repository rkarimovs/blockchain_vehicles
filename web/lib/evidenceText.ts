// The checker's evidence for a flag in words (SPEC.md §6.3), for the evidence pop-up.
import type { FlagEvidence } from "@vlh/shared";
import { formatKm } from "./labels.ts";

/** One labelled line of the evidence. */
export interface EvidenceRow {
  label: string;
  value: string;
}

const RULE_TEXT: Record<FlagEvidence["rule"], string> = {
  C1: "C1: the reading is lower than the previous reading on the same odometer",
  C2: "C2: more distance between two readings than the configured limit allows",
  C3: "C3: read as miles, the reading would fit between its neighbours",
  C4: "C4: the replacement states an old reading below the last reading",
};

/** The evidence as labelled lines: rule, records and values compared, and the result. */
export function evidenceRows(evidence: FlagEvidence): EvidenceRow[] {
  return [
    { label: "Rule", value: RULE_TEXT[evidence.rule] },
    {
      label: "Records compared",
      value: evidence.recordIds.map((recordId) => `record ${recordId}`).join(" → "),
    },
    { label: "Values compared", value: evidence.values.map(formatKm).join(" → ") },
    { label: "Result", value: computedText(evidence) },
    {
      label: "Organisations",
      value: evidence.crossBorder ? "in different countries" : "in one country",
    },
    { label: "Checker version", value: evidence.checkerVersion },
  ];
}

function computedText({ rule, computed }: FlagEvidence): string {
  switch (rule) {
    case "C1":
      return `${formatKm(Math.abs(computed))} lower than the previous reading`;
    case "C2":
      return `${computed.toLocaleString("en-GB")} km per day (km in total if under a day apart)`;
    case "C3":
      return `${formatKm(computed)} when read as miles`;
    case "C4":
      return `stated old reading ${formatKm(Math.abs(computed))} below the last reading`;
  }
}
