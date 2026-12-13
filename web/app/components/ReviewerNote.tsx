import { readResolutionNote } from "../../lib/resolutionNote.ts";

/**
 * A "Reviewer note" button that opens the note in a pop-up. Uses the browser's popover attribute,
 * so it needs no client-side JavaScript and closes with Esc or a click outside.
 */
export function ReviewerNote({ flagId, noteHash }: { flagId: number; noteHash: string }) {
  const popoverId = `reviewer-note-${flagId}`;
  const note = readResolutionNote(noteHash);
  return (
    <>
      <button type="button" popoverTarget={popoverId} className="text-blue-700 underline">
        Reviewer note
      </button>
      <div
        id={popoverId}
        popover="auto"
        className="m-auto w-[min(32rem,90vw)] rounded border border-slate-300 bg-white p-5 text-left text-slate-900 shadow-xl backdrop:bg-slate-900/40"
      >
        <h3 className="font-semibold">Reviewer note on flag {flagId}</h3>
        <p className="mt-2 whitespace-pre-wrap">
          {note ?? "The note document is missing from the store or is not in the expected format."}
        </p>
        <p className="mt-3 text-xs text-slate-600">
          Stored off-chain; the ledger holds only its hash:{" "}
          <code className="break-all">{noteHash}</code>
        </p>
        <button
          type="button"
          popoverTarget={popoverId}
          popoverTargetAction="hide"
          className="mt-4 rounded border border-slate-400 px-3 py-1 text-sm"
        >
          Close
        </button>
      </div>
    </>
  );
}
