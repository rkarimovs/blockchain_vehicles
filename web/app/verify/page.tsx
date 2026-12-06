import Link from "next/link";
import { Notice } from "../components/Notice.tsx";
import { formatTime, RECORD_TYPE_LABELS } from "../../lib/labels.ts";
import { connectLedger, demoVinsByVehicleId } from "../../lib/ledger.ts";

export const dynamic = "force-dynamic";

interface VerifySearchParams {
  record?: string;
  result?: string;
  hash?: string;
  error?: string;
}

export default async function VerifyPage({
  searchParams,
}: {
  searchParams: Promise<VerifySearchParams>;
}) {
  const params = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-semibold">Check a document against a record</h1>
      <p className="mt-2 max-w-2xl text-slate-700">
        Upload a copy of a document, such as an invoice, and the ID of the record it belongs to. The
        file is hashed on the server and compared with the hash in the record; it is not stored.
      </p>
      {params.error !== undefined && <Notice kind="error">{params.error}</Notice>}
      {params.record !== undefined && params.result !== undefined && (
        <CheckResult recordId={Number(params.record)} result={params.result} hash={params.hash} />
      )}
      <form
        action="/api/verify"
        method="post"
        encType="multipart/form-data"
        className="mt-6 space-y-3 rounded border border-slate-300 bg-white p-4"
      >
        <div>
          <label htmlFor="record" className="block text-sm font-medium">
            Record ID
          </label>
          <input
            id="record"
            name="record"
            type="number"
            min={1}
            required
            defaultValue={params.record}
            className="mt-1 w-32 rounded border border-slate-400 px-2 py-1"
          />
        </div>
        <div>
          <label htmlFor="document" className="block text-sm font-medium">
            Document (PDF, PNG, JPEG or text, up to 10 MB)
          </label>
          <input id="document" name="document" type="file" required className="mt-1 text-sm" />
        </div>
        <button
          type="submit"
          className="rounded bg-blue-700 px-4 py-2 text-white hover:bg-blue-800"
        >
          Check document
        </button>
      </form>
    </>
  );
}

async function CheckResult({
  recordId,
  result,
  hash,
}: {
  recordId: number;
  result: string;
  hash: string | undefined;
}) {
  const { reader } = connectLedger();
  const record = await reader.readRecord(recordId);
  const organisation = await reader.readOrganisation(record.submitter);
  const vin = demoVinsByVehicleId().get(record.vehicleId);
  const recordName = (
    <>
      record {recordId} ({RECORD_TYPE_LABELS[record.recordType]}, reported by{" "}
      {organisation?.name ?? "an unregistered account"} on {formatTime(record.submittedAt)})
      {vin !== undefined && (
        <>
          {" "}
          for{" "}
          <Link className="font-mono underline" href={`/vehicle/${vin}#record-${recordId}`}>
            {vin}
          </Link>
        </>
      )}
    </>
  );
  if (result === "no-document")
    return <Notice kind="info">No document hash was recorded for {recordName}.</Notice>;
  if (result === "match") {
    return (
      <Notice kind="success">
        <p>
          Match: this file is identical to the document whose hash was recorded in {recordName}.
        </p>
        <p className="mt-1 text-sm">
          This shows the file has not changed since it was recorded. It does not show that what the
          document says is correct.
        </p>
      </Notice>
    );
  }
  return (
    <Notice kind="error">
      <p>No match: this file differs from the document whose hash was recorded in {recordName}.</p>
      <p className="mt-1 break-all text-sm">
        Hash of the uploaded file: <code>{hash}</code>
        <br />
        Hash in the record: <code>{record.documentHash}</code>
      </p>
    </Notice>
  );
}
