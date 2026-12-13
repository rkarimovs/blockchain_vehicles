import { readResolutionNote } from "../../lib/storedDocuments.ts";
import { StoredDocumentPopover } from "./StoredDocumentPopover.tsx";

/** A "Reviewer note" button that opens the note on a resolved flag in a pop-up. */
export function ReviewerNote({ flagId, noteHash }: { flagId: number; noteHash: string }) {
  const note = readResolutionNote(noteHash);
  return (
    <StoredDocumentPopover
      popoverId={`reviewer-note-${flagId}`}
      buttonLabel="Reviewer note"
      title={`Reviewer note on flag ${flagId}`}
      documentHash={noteHash}
    >
      <p className="whitespace-pre-wrap">
        {note ?? "The note document is missing from the store or is not in the expected format."}
      </p>
    </StoredDocumentPopover>
  );
}
