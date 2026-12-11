import { normaliseVin } from "@vlh/shared";
import type { Hex } from "viem";
import { CountryFlag } from "../../components/CountryFlag.tsx";
import { FlagSummary } from "../../components/FlagSummary.tsx";
import { MileageChart } from "../../components/MileageChart.tsx";
import { Notice } from "../../components/Notice.tsx";
import { OdometerDisplay } from "../../components/OdometerDisplay.tsx";
import { describeDetails } from "../../../lib/detailsText.ts";
import {
  countOf,
  formatKm,
  formatTime,
  RECORD_TYPE_LABELS,
  ROLE_LABELS,
} from "../../../lib/labels.ts";
import { connectLedger, contentStore, vehicleIdOf } from "../../../lib/ledger.ts";
import { buildMileageChart } from "../../../lib/mileageChart.ts";
import { buildTimeline, type TimelineEntry } from "../../../lib/timeline.ts";

// Always read the chain on request; histories change as records arrive.
export const dynamic = "force-dynamic";

export default async function VehiclePage({ params }: { params: Promise<{ vin: string }> }) {
  const { vin: rawVin } = await params;
  let vin: string;
  try {
    vin = normaliseVin(decodeURIComponent(rawVin));
  } catch {
    return <Notice kind="error">That is not a valid VIN. A VIN has 17 letters and digits.</Notice>;
  }
  const vehicleId = vehicleIdOf(vin);
  const { reader } = connectLedger();
  const [history, transactions] = await Promise.all([
    reader.readVehicleHistory(vehicleId),
    reader.readRecordTransactions(vehicleId),
  ]);
  const timeline = buildTimeline(history);
  const mileageChart = buildMileageChart(history);
  const latestReading = mileageChart?.points.at(-1);
  const openFlags = history.flags.filter((flag) => flag.resolution === "None").length;

  return (
    <>
      <h1 className="text-2xl font-semibold">
        History of <span className="font-mono">{vin}</span>
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        Ledger vehicle ID (keyed hash; the VIN itself is never stored on-chain):{" "}
        <code className="break-all">{vehicleId}</code>
      </p>
      {timeline.length === 0 ? (
        <Notice kind="info">No organisation has reported anything about this VIN.</Notice>
      ) : (
        <>
          <p className="mt-4 text-slate-700">
            {countOf(timeline.length, "record")} reported, {countOf(history.flags.length, "flag")} (
            {openFlags} open). Each record shows who reported it; the ledger does not confirm that a
            reading is correct.
          </p>
          {latestReading !== undefined && (
            <div className="mt-6">
              <OdometerDisplay latest={latestReading} />
            </div>
          )}
          {mileageChart !== null && <MileageChart chart={mileageChart} />}
          <ol className="mt-6 space-y-4">
            {timeline.map((entry) => (
              <TimelineItem
                key={entry.record.recordId}
                entry={entry}
                transactionHash={transactions.get(entry.record.recordId)}
              />
            ))}
          </ol>
        </>
      )}
    </>
  );
}

function TimelineItem({
  entry,
  transactionHash,
}: {
  entry: TimelineEntry;
  transactionHash: Hex | undefined;
}) {
  const { record, organisation } = entry;
  const details = describeDetails(record.recordType, contentStore().getJson(record.detailsHash));
  const superseded = entry.supersededBy !== null;
  return (
    <li id={`record-${record.recordId}`}>
      {entry.startsEpoch !== null && (
        <p className="mb-2 border-t-2 border-dashed border-slate-400 pt-1 text-sm font-semibold text-slate-700">
          Odometer replaced: readings from here on belong to odometer {entry.startsEpoch + 1}
        </p>
      )}
      <article
        className={`rounded border bg-white p-4 ${superseded ? "border-slate-200 opacity-70" : "border-slate-300"}`}
      >
        <header className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">
            {RECORD_TYPE_LABELS[record.recordType]}
            {record.mileage !== null && (
              <span className="ml-2 font-mono">{formatKm(record.mileage)}</span>
            )}
          </h2>
          <time className="text-sm text-slate-600">{formatTime(record.eventTime)}</time>
        </header>
        <p className="text-sm text-slate-700">
          Reported by{" "}
          {organisation === undefined ? (
            "an unregistered account"
          ) : (
            <>
              {organisation.name} (<CountryFlag countryCode={organisation.countryCode} />,{" "}
              {ROLE_LABELS[organisation.role]})
            </>
          )}
        </p>
        {superseded && (
          <p className="mt-1 text-sm font-medium text-amber-800">
            Superseded: corrected by{" "}
            <a className="underline" href={`#record-${entry.supersededBy}`}>
              record {entry.supersededBy}
            </a>
          </p>
        )}
        {entry.correctionOf !== null && (
          <p className="mt-1 text-sm font-medium text-blue-800">
            Correction of{" "}
            <a className="underline" href={`#record-${entry.correctionOf}`}>
              record {entry.correctionOf}
            </a>
          </p>
        )}
        {record.oldOdometerReading !== null && (
          <p className="mt-1 text-sm">
            Stated last reading of the old odometer: {formatKm(record.oldOdometerReading)}
          </p>
        )}
        {details === undefined ? (
          <p className="mt-2 text-sm text-slate-500">
            Details are not available in the document store.
          </p>
        ) : (
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 text-sm">
            {details.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-slate-600">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {record.documentHash !== null && (
          <p className="mt-2 text-sm">
            Supporting document:{" "}
            <a className="text-blue-700 underline" href={`/api/store/${record.documentHash}`}>
              download
            </a>
            {" · "}
            <a className="text-blue-700 underline" href={`/verify?record=${record.recordId}`}>
              check a copy against this record
            </a>
          </p>
        )}
        {entry.flags.length > 0 && (
          <div className="mt-3 space-y-2">
            {entry.flags.map((flag) => (
              <FlagSummary key={flag.flagId} flag={flag} />
            ))}
          </div>
        )}
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-slate-600">Ledger details</summary>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 break-all font-mono text-xs">
            <dt>Record ID</dt>
            <dd>{record.recordId}</dd>
            <dt>Transaction</dt>
            <dd>{transactionHash ?? "not found"}</dd>
            <dt>Submitter</dt>
            <dd>{record.submitter}</dd>
            <dt>Stored at</dt>
            <dd>{formatTime(record.submittedAt)}</dd>
            <dt>Details hash</dt>
            <dd>{record.detailsHash}</dd>
            {record.documentHash !== null && (
              <>
                <dt>Document hash</dt>
                <dd>{record.documentHash}</dd>
              </>
            )}
          </dl>
        </details>
      </article>
    </li>
  );
}
