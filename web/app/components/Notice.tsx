import type { ReactNode } from "react";

const STYLES = {
  error: "border-red-300 bg-red-50 text-red-900",
  success: "border-green-300 bg-green-50 text-green-900",
  info: "border-slate-300 bg-white text-slate-800",
} as const;

/** A message box; errors are announced to screen readers. */
export function Notice({ kind, children }: { kind: keyof typeof STYLES; children: ReactNode }) {
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={`my-4 rounded border px-4 py-3 ${STYLES[kind]}`}
    >
      {children}
    </div>
  );
}
