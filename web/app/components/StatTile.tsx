import type { ReactNode } from "react";

/** One labelled number in a row of statistics; use inside a <dl>. */
export function StatTile({
  label,
  children,
  warning = false,
}: {
  label: string;
  children: ReactNode;
  /** Shows the value in red, for counts such as open flags; the label still says what it is. */
  warning?: boolean;
}) {
  return (
    <div className="rounded bg-slate-50 px-3 py-2">
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className={`mt-1 text-xl font-semibold ${warning ? "text-red-700" : "text-slate-900"}`}>
        {children}
      </dd>
    </div>
  );
}
