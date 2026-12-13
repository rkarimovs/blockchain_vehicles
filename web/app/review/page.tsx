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
import { LoginRequired } from "../components/LoginRequired.tsx";
import { Notice } from "../components/Notice.tsx";
import { formatKm, formatTime, RECORD_TYPE_LABELS, RESOLUTION_LABELS } from "../../lib/labels.ts";
import { connectLedger, contentStore } from "../../lib/ledger.ts";
import { canResolveFlags, currentLogin } from "../../lib/login.ts";
import { vehicleLink } from "../../lib/vehiclePath.ts";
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
  if (!canResolveFlags(await currentLogin())) return <LoginRequired account="the review desk" />;
  const items = await openFlagsWithHistories();
  return (
    <>
      <h1 className="text-2xl font-semibold">Review open flags</h1>
      <p className="mt-2 max-w-2xl text-slate-700">
        Machines raise flags; a reviewer decides what each one means. Resolving a flag adds a
        decision and a note. The flag itself stays on the record.
      </p>
      {params.error !== undefined && <Notice kind="error">{params.error}</Notice>}
      {params.resolved !== undefined && <ResolvedNotice flagId={Number(params.resolved)} />}
      {items.length === 0 ? (
        <Notice kind="info">There are no open flags.</Notice>
      ) : (
        <ul className="mt-6 space-y-4">
          {items.map(({ flag, history }) => (
            <FlagReviewItem key={flag.flagId} flag={flag} history={history} />
          ))}
        </ul>
      )}
    </>
  );
}

function FlagReviewItem({ flag, history }: { flag: LedgerFlag; history: VehicleHistory }) {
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
    <li className="rounded border border-slate-300 bg-white p-4">
      <FlagSummary flag={timelineFlag} />
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-slate-600">Vehicle ID</dt>
        <dd>
          <VehicleIdLink vehicleId={history.vehicleId} anchor={`record-${record.recordId}`} />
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
    </li>
  );
}

/** A vehicle ID linking to the vehicle's page; the VIN is never stored, so the ID names it. */
function VehicleIdLink({ vehicleId, anchor }: { vehicleId: Hex; anchor: string }) {
  return (
    <Link
      className="font-mono text-xs break-all text-blue-700 underline"
      href={vehicleLink(vehicleId, anchor)}
    >
      {vehicleId}
    </Link>
  );
}

/** What was just resolved: the flag with its decision and resolver, and a link to the vehicle. */
async function ResolvedNotice({ flagId }: { flagId: number }) {
  const { reader } = connectLedger();
  const flag = (await reader.readAllFlags()).find((candidate) => candidate.flagId === flagId);
  if (flag === undefined) return <Notice kind="error">Flag {flagId} was not found.</Notice>;
  const { vehicleId } = await reader.readRecord(flag.recordId);
  const entry = buildTimeline(await reader.readVehicleHistory(vehicleId)).find(
    (candidate) => candidate.record.recordId === flag.recordId,
  );
  const resolved = entry?.flags.find((candidate) => candidate.flagId === flagId);
  return (
    <Notice kind="success">
      <p>Flag {flagId} resolved. It stays on the record, now with your decision.</p>
      {resolved !== undefined && (
        <div className="mt-2">
          <FlagSummary flag={resolved} />
        </div>
      )}
      <p className="mt-2 text-sm">
        Vehicle ID: <VehicleIdLink vehicleId={vehicleId} anchor={`flag-${flagId}`} />
      </p>
    </Notice>
  );
}
