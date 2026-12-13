import { RECORD_TYPES, REQUIRED_ROLE, type DevOrganisation } from "@vlh/shared";
import Link from "next/link";
import { FlagSummary } from "../components/FlagSummary.tsx";
import { Notice } from "../components/Notice.tsx";
import { actAsOrganisations } from "../../lib/devSigning.ts";
import { RECORD_TYPE_LABELS, ROLE_LABELS } from "../../lib/labels.ts";
import { connectLedger, vehicleIdOf } from "../../lib/ledger.ts";
import { buildTimeline } from "../../lib/timeline.ts";
import { RecordFormSection } from "./RecordFormSection.tsx";

export const dynamic = "force-dynamic";

const SUBMITTING_ROLES = new Set<string>(Object.values(REQUIRED_ROLE));

interface SubmitSearchParams {
  as?: string;
  error?: string;
  record?: string;
  vin?: string;
}

export default async function SubmitPage({
  searchParams,
}: {
  searchParams: Promise<SubmitSearchParams>;
}) {
  const params = await searchParams;
  const organisations = actAsOrganisations().filter((entry) => SUBMITTING_ROLES.has(entry.role));
  if (organisations.length === 0) {
    return (
      <Notice kind="info">
        Submitting from the browser is only available on the local demo chain. In a real deployment
        each organisation submits from its own systems and signs with its own key.
      </Notice>
    );
  }
  const selected = organisations.find((entry) => entry.key === params.as);
  return (
    <>
      <h1 className="text-2xl font-semibold">Submit a record</h1>
      <form method="get" className="mt-4 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="as" className="block text-sm font-medium">
            Act as (demo organisation)
          </label>
          <select
            id="as"
            name="as"
            defaultValue={selected?.key ?? ""}
            className="mt-1 rounded border border-slate-400 px-2 py-1"
          >
            <option value="" disabled>
              Choose an organisation
            </option>
            {organisations.map((entry) => (
              <option key={entry.key} value={entry.key}>
                {entry.name} ({entry.countryCode}, {ROLE_LABELS[entry.role]})
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="rounded border border-slate-500 px-3 py-1">
          Switch
        </button>
      </form>
      {params.error !== undefined && <Notice kind="error">{params.error}</Notice>}
      {params.record !== undefined && params.vin !== undefined && (
        <SubmissionResult recordId={Number(params.record)} vin={params.vin} />
      )}
      {selected !== undefined && <RecordForms organisation={selected} />}
    </>
  );
}

function RecordForms({ organisation }: { organisation: DevOrganisation }) {
  const recordTypes = RECORD_TYPES.filter((type) => REQUIRED_ROLE[type] === organisation.role);
  return (
    <section aria-labelledby="forms" className="mt-6">
      <h2 id="forms" className="text-lg font-semibold">
        Records {organisation.name} may submit
      </h2>
      <div className="mt-3 space-y-3">
        {recordTypes.map((recordType) => (
          <RecordFormSection
            key={recordType}
            organisationKey={organisation.key}
            recordType={recordType}
          />
        ))}
      </div>
    </section>
  );
}

async function SubmissionResult({ recordId, vin }: { recordId: number; vin: string }) {
  const history = await connectLedger().reader.readVehicleHistory(vehicleIdOf(vin));
  const entry = buildTimeline(history).find((candidate) => candidate.record.recordId === recordId);
  if (entry === undefined)
    return <Notice kind="error">Record {recordId} was not found for this VIN.</Notice>;
  return (
    <Notice kind="success">
      <p>
        Stored as record {recordId}: {RECORD_TYPE_LABELS[entry.record.recordType]} for{" "}
        <Link className="font-mono underline" href={`/vehicle/${vin}#record-${recordId}`}>
          {vin}
        </Link>
        .
      </p>
      {entry.flags.length === 0 ? (
        <p className="mt-1 text-sm">No flag was raised by the contract.</p>
      ) : (
        <div className="mt-2 space-y-2">
          {entry.flags.map((flag) => (
            <div key={flag.flagId}>
              <FlagSummary flag={flag} />
              {flag.resolution === "None" && (
                <Link
                  href={`/review#flag-${flag.flagId}`}
                  className="mt-2 inline-block rounded bg-blue-700 px-3 py-1.5 text-sm text-white hover:bg-blue-800"
                >
                  Open flag {flag.flagId} in review
                </Link>
              )}
            </div>
          ))}
        </div>
      )}
      <p className="mt-1 text-sm">
        The consistency checker reviews new records when it runs (<code>pnpm checker</code>); its
        flags appear on the vehicle page.
      </p>
    </Notice>
  );
}
