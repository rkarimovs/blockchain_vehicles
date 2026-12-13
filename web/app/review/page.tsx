import {
  deriveReadings,
  flagEvidenceSchema,
  previousReadingInEpoch,
  RESOLUTIONS,
  type LedgerFlag,
  type VehicleHistory,
} from "@vlh/shared";
import Link from "next/link";
import type { Hex } from "viem";
import { FlagSummary } from "../components/FlagSummary.tsx";
import { Notice } from "../components/Notice.tsx";
import { formatKm, formatTime, RECORD_TYPE_LABELS, RESOLUTION_LABELS } from "../../lib/labels.ts";
import { connectLedger, contentStore, demoVinsByVehicleId } from "../../lib/ledger.ts";
import { canResolveFlags, currentLogin, loginAccounts } from "../../lib/login.ts";
import { buildTimeline } from "../../lib/timeline.ts";

export const dynamic = "force-dynamic";

/** Open flags with the vehicle history each one needs. */
async function openFlagsWithHistories(): Promise<{ flag: LedgerFlag; history: VehicleHistory }[]> {
  const { reader } = connectLedger();
  const openFlags = (await reader.readAllFlags()).filter((flag) => flag.resolution === "None");
  const histories = new Map<Hex, Promise<VehicleHistory>>();
  return Promise.all(
    openFlags.map(async (flag) => {
      const { vehicleId } = await reader.readRecord(flag.recordId);
      if (!histories.has(vehicleId)) histories.set(vehicleId, reader.readVehicleHistory(vehicleId));
      const history = await (histories.get(vehicleId) ?? reader.readVehicleHistory(vehicleId));
      return { flag, history };
    }),
  );
}

export default async function ReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; resolved?: string }>;
}) {
  const params = await searchParams;
  const items = await openFlagsWithHistories();
  const canResolve = canResolveFlags(await currentLogin());
  const demoVins = demoVinsByVehicleId();
  return (
    <>
      <h1 className="text-2xl font-semibold">Review open flags</h1>
      <p className="mt-2 max-w-2xl text-slate-700">
        Machines raise flags; a reviewer decides what each one means. Resolving a flag adds a
        decision and a note. The flag itself stays on the record.
      </p>
      {params.error !== undefined && <Notice kind="error">{params.error}</Notice>}
      {params.resolved !== undefined && (
        <Notice kind="success">Flag {params.resolved} resolved.</Notice>
      )}
      {!canResolve && (
        <Notice kind="info">
          {loginAccounts().length === 0 ? (
            "Resolving from the browser is only available on the local demo chain."
          ) : (
            <>
              <Link className="text-blue-700 underline" href="/login">
                Log in
              </Link>{" "}
              as a reviewer (Review Desk) to resolve flags.
            </>
          )}
        </Notice>
      )}
      {items.length === 0 ? (
        <Notice kind="info">There are no open flags.</Notice>
      ) : (
        <ul className="mt-6 space-y-4">
          {items.map(({ flag, history }) => (
            <FlagReviewItem
              key={flag.flagId}
              flag={flag}
              history={history}
              vin={demoVins.get(history.vehicleId)}
              canResolve={canResolve}
            />
          ))}
        </ul>
      )}
    </>
  );
}

function FlagReviewItem(props: {
  flag: LedgerFlag;
  history: VehicleHistory;
  vin: string | undefined;
  canResolve: boolean;
}) {
  const { flag, history, vin, canResolve } = props;
  const entry = buildTimeline(history).find(
    (candidate) => candidate.record.recordId === flag.recordId,
  );
  const timelineFlag = entry?.flags.find((candidate) => candidate.flagId === flag.flagId);
  if (entry === undefined || timelineFlag === undefined) return null;
  const previous = previousReadingInEpoch(deriveReadings(history), flag.recordId);
  const evidence =
    flag.evidenceHash === null
      ? undefined
      : flagEvidenceSchema.safeParse(contentStore().getJson(flag.evidenceHash));
  const { record, organisation } = entry;
  return (
    // The anchor lets the submission result link straight to this flag; :target highlights it.
    <li
      id={`flag-${flag.flagId}`}
      className="scroll-mt-4 rounded border border-slate-300 bg-white p-4 target:ring-2 target:ring-blue-600"
    >
      <FlagSummary flag={timelineFlag} />
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-slate-600">Vehicle</dt>
        <dd>
          {vin === undefined ? (
            <code className="break-all text-xs">{history.vehicleId}</code>
          ) : (
            <Link
              className="font-mono text-blue-700 underline"
              href={`/vehicle/${vin}#record-${record.recordId}`}
            >
              {vin}
            </Link>
          )}
        </dd>
        <dt className="text-slate-600">Flagged record</dt>
        <dd>
          Record {record.recordId}: {RECORD_TYPE_LABELS[record.recordType]}
          {record.mileage !== null && `, ${formatKm(record.mileage)}`} on{" "}
          {formatTime(record.eventTime)}, reported by{" "}
          {organisation?.name ?? "an unregistered account"}
        </dd>
        <dt className="text-slate-600">Previous reading</dt>
        <dd>
          {previous === undefined
            ? "None on the same odometer"
            : `${formatKm(previous.mileage)} on ${formatTime(previous.eventTime)}, reported by ${
                history.organisations[previous.submitter.toLowerCase()]?.name ??
                "an unregistered account"
              }`}
        </dd>
        {evidence !== undefined && (
          <>
            <dt className="text-slate-600">Checker evidence</dt>
            <dd>
              {evidence.success
                ? `Rule ${evidence.data.rule}: records ${evidence.data.recordIds.join(", ")}, values ${evidence.data.values
                    .map((value) => formatKm(value))
                    .join(
                      " → ",
                    )}, computed ${evidence.data.computed} (checker ${evidence.data.checkerVersion})`
                : "The evidence document is missing or not in the expected format."}
            </dd>
          </>
        )}
      </dl>
      {canResolve && (
        <form
          action="/api/flags/resolve"
          method="post"
          className="mt-4 flex flex-wrap items-end gap-3 border-t border-slate-200 pt-3"
        >
          <input type="hidden" name="flagId" value={flag.flagId} />
          <div>
            <label htmlFor={`resolution-${flag.flagId}`} className="block text-sm font-medium">
              Resolution
            </label>
            <select
              id={`resolution-${flag.flagId}`}
              name="resolution"
              required
              defaultValue=""
              className="mt-1 rounded border border-slate-400 px-2 py-1"
            >
              <option value="" disabled>
                Choose
              </option>
              {RESOLUTIONS.filter((name) => name !== "None").map((name) => (
                <option key={name} value={name}>
                  {RESOLUTION_LABELS[name]}
                </option>
              ))}
            </select>
          </div>
          <div className="grow">
            <label htmlFor={`note-${flag.flagId}`} className="block text-sm font-medium">
              Note (up to 200 characters; no personal data)
            </label>
            <input
              id={`note-${flag.flagId}`}
              name="note"
              required
              maxLength={200}
              className="mt-1 w-full rounded border border-slate-400 px-2 py-1"
            />
          </div>
          <button
            type="submit"
            className="rounded bg-blue-700 px-4 py-2 text-white hover:bg-blue-800"
          >
            Resolve flag {flag.flagId}
          </button>
        </form>
      )}
    </li>
  );
}
