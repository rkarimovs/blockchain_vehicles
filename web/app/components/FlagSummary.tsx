import { FLAG_REASON_LABELS, formatTime, RESOLUTION_LABELS } from "../../lib/labels.ts";
import type { TimelineFlag } from "../../lib/timeline.ts";
import { CheckerEvidence } from "./CheckerEvidence.tsx";
import { OrganisationLabel } from "./OrganisationLabel.tsx";
import { ReviewerNote } from "./ReviewerNote.tsx";

/**
 * A flag with its reason, who raised it and its status, in text as well as colour. The
 * "Raised by" and "Resolved on" lines are divs, not paragraphs, because they hold a pop-up
 * with block content, which a paragraph may not contain.
 */
export function FlagSummary({ flag }: { flag: TimelineFlag }) {
  const open = flag.resolution === "None";
  return (
    <div
      className={`rounded border px-3 py-2 text-sm ${open ? "border-red-300 bg-red-50" : "border-slate-300 bg-slate-100"}`}
    >
      <p className="font-medium">
        Flag {flag.flagId}: {FLAG_REASON_LABELS[flag.reason]}{" "}
        <span
          className={`ml-1 rounded px-1.5 py-0.5 text-xs ${open ? "bg-red-700 text-white" : "bg-slate-600 text-white"}`}
        >
          {open ? "Open" : `Resolved: ${RESOLUTION_LABELS[flag.resolution]}`}
        </span>
        {flag.crossBorder && (
          <span className="ml-1 rounded bg-purple-700 px-1.5 py-0.5 text-xs text-white">
            Cross-border
          </span>
        )}
      </p>
      <div className="text-slate-700">
        Raised by {flag.raisedByContract ? "the contract (rule M2)" : "the consistency checker"} on{" "}
        {formatTime(flag.raisedAt)}.
        {flag.evidenceHash !== null && (
          <>
            {" "}
            <CheckerEvidence flagId={flag.flagId} evidenceHash={flag.evidenceHash} />
          </>
        )}
      </div>
      {flag.resolvedAt !== null && flag.resolvedBy !== null && (
        <div className="text-slate-700">
          Resolved on {formatTime(flag.resolvedAt)} by{" "}
          <OrganisationLabel organisation={flag.resolver} />, account{" "}
          <code className="text-xs break-all">{flag.resolvedBy}</code>.
          {flag.resolutionNoteHash !== null && (
            <>
              {" "}
              <ReviewerNote flagId={flag.flagId} noteHash={flag.resolutionNoteHash} />
            </>
          )}
        </div>
      )}
    </div>
  );
}
