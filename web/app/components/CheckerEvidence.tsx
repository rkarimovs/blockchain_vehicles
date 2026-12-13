import { evidenceRows } from "../../lib/evidenceText.ts";
import { readFlagEvidence } from "../../lib/storedDocuments.ts";
import { StoredDocumentPopover } from "./StoredDocumentPopover.tsx";

/** An "Evidence" button that opens the checker's reasoning for a flag in a pop-up. */
export function CheckerEvidence({
  flagId,
  evidenceHash,
}: {
  flagId: number;
  evidenceHash: string;
}) {
  const evidence = readFlagEvidence(evidenceHash);
  return (
    <StoredDocumentPopover
      popoverId={`checker-evidence-${flagId}`}
      buttonLabel="Evidence"
      title={`Checker evidence for flag ${flagId}`}
      documentHash={evidenceHash}
    >
      {evidence === undefined ? (
        <p>The evidence document is missing from the store or is not in the expected format.</p>
      ) : (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          {evidenceRows(evidence).map((row) => (
            <div key={row.label} className="contents">
              <dt className="text-slate-600">{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </StoredDocumentPopover>
  );
}
