import { MILEAGE_REQUIRED, type RecordTypeName } from "@vlh/shared";
import { RECORD_TYPE_LABELS } from "../../lib/labels.ts";
import { DetailFields } from "./DetailFields.tsx";

const INPUT = "mt-1 rounded border border-slate-400 px-2 py-1";

/** One submission form for a record type, posted to /api/records. */
export function RecordFormSection({
  organisationKey,
  recordType,
}: {
  organisationKey: string;
  recordType: RecordTypeName;
}) {
  const id = (name: string) => `${recordType}-${name}`;
  const replacement = recordType === "OdometerReplacement";
  return (
    <details className="rounded border border-slate-300 bg-white p-4">
      <summary className="cursor-pointer font-semibold">{RECORD_TYPE_LABELS[recordType]}</summary>
      <form action="/api/records" method="post" encType="multipart/form-data" className="mt-3">
        <input type="hidden" name="as" value={organisationKey} />
        <input type="hidden" name="recordType" value={recordType} />
        <div className="flex flex-wrap gap-4">
          <div>
            <label htmlFor={id("vin")} className="block text-sm font-medium">
              VIN
            </label>
            <input
              id={id("vin")}
              name="vin"
              required
              minLength={17}
              maxLength={17}
              className={`${INPUT} w-56 font-mono uppercase`}
            />
          </div>
          <div>
            <label htmlFor={id("eventTime")} className="block text-sm font-medium">
              Event date and time (UTC)
            </label>
            <input
              id={id("eventTime")}
              name="eventTime"
              type="datetime-local"
              required
              className={INPUT}
            />
          </div>
          <div>
            <label htmlFor={id("mileage")} className="block text-sm font-medium">
              {replacement
                ? "New odometer reading (km)"
                : `Mileage (km${MILEAGE_REQUIRED[recordType] ? "" : ", optional"})`}
            </label>
            <input
              id={id("mileage")}
              name="mileage"
              type="number"
              min={0}
              required={MILEAGE_REQUIRED[recordType]}
              className={`${INPUT} w-36`}
            />
          </div>
        </div>
        <DetailFields recordType={recordType} />
        <div className="mt-3">
          <label htmlFor={id("document")} className="block text-sm font-medium">
            Supporting document ({replacement ? "required" : "optional"}; PDF, PNG, JPEG or text, up
            to 10 MB)
          </label>
          <input
            id={id("document")}
            name="document"
            type="file"
            required={replacement}
            accept=".pdf,.png,.jpg,.jpeg,.txt,application/pdf,image/png,image/jpeg,text/plain"
            className="mt-1 text-sm"
          />
        </div>
        {!replacement && (
          <div className="mt-3">
            <label htmlFor={id("corrects")} className="block text-sm font-medium">
              Corrects record ID (optional; only your own records)
            </label>
            <input
              id={id("corrects")}
              name="corrects"
              type="number"
              min={1}
              className={`${INPUT} w-28`}
            />
          </div>
        )}
        <button
          type="submit"
          className="mt-4 rounded bg-blue-700 px-4 py-2 text-white hover:bg-blue-800"
        >
          Submit {RECORD_TYPE_LABELS[recordType].toLowerCase()}
        </button>
      </form>
    </details>
  );
}
