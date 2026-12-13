import type { ReactNode } from "react";

/**
 * A link-styled button that opens a stored document in a pop-up. Uses the browser's popover
 * attribute, so it needs no client-side JavaScript and closes with Esc or a click outside.
 */
export function StoredDocumentPopover({
  popoverId,
  buttonLabel,
  title,
  documentHash,
  children,
}: {
  popoverId: string;
  buttonLabel: string;
  title: string;
  documentHash: string;
  children: ReactNode;
}) {
  return (
    <>
      <button type="button" popoverTarget={popoverId} className="text-blue-700 underline">
        {buttonLabel}
      </button>
      <div
        id={popoverId}
        popover="auto"
        className="m-auto w-[min(36rem,90vw)] rounded border border-slate-300 bg-white p-5 text-left text-slate-900 shadow-xl backdrop:bg-slate-900/40"
      >
        <h3 className="font-semibold">{title}</h3>
        <div className="mt-2">{children}</div>
        <p className="mt-3 text-xs text-slate-600">
          Stored off-chain; the ledger holds only its hash:{" "}
          <code className="break-all">{documentHash}</code>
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
