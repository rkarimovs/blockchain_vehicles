import {
  DAMAGE_AREAS,
  INSPECTION_DEFECTS,
  ODOMETER_REPLACEMENT_REASONS,
  SERVICE_WORK_ITEMS,
  type RecordTypeName,
} from "@vlh/shared";

const INPUT = "mt-1 rounded border border-slate-400 px-2 py-1";

function Checkboxes({
  name,
  legend,
  options,
}: {
  name: string;
  legend: string;
  options: readonly (readonly [string, string])[];
}) {
  return (
    <fieldset className="mt-3">
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
        {options.map(([value, label]) => (
          <label key={value} className="text-sm">
            <input type="checkbox" name={name} value={value} className="mr-1" />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Select({
  id,
  name,
  label,
  options,
}: {
  id: string;
  name: string;
  label: string;
  options: readonly string[];
}) {
  return (
    <div className="mt-3">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <select id={id} name={name} required className={INPUT}>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );
}

const pairs = (values: readonly string[]) => values.map((value) => [value, value] as const);

/** The detail fields for one record type; names match lib/recordForm.ts. */
export function DetailFields({ recordType }: { recordType: RecordTypeName }) {
  const id = (name: string) => `${recordType}-${name}`;
  switch (recordType) {
    case "VehicleReading":
      return (
        <div className="mt-3">
          <label htmlFor={id("faultCodes")} className="block text-sm font-medium">
            Fault codes (optional, comma-separated, e.g. P0301)
          </label>
          <input id={id("faultCodes")} name="faultCodes" className={`${INPUT} w-64`} />
        </div>
      );
    case "Service":
      return (
        <>
          <Checkboxes
            name="workItems"
            legend="Work done (at least one)"
            options={Object.entries(SERVICE_WORK_ITEMS)}
          />
          <div className="mt-3">
            <label htmlFor={id("note")} className="block text-sm font-medium">
              Note (optional; no names or personal data)
            </label>
            <input id={id("note")} name="note" maxLength={200} className={`${INPUT} w-full`} />
          </div>
        </>
      );
    case "Inspection":
      return (
        <>
          <Select id={id("result")} name="result" label="Result" options={["pass", "fail"]} />
          <Checkboxes name="defects" legend="Defects found" options={pairs(INSPECTION_DEFECTS)} />
        </>
      );
    case "Accident":
      return (
        <>
          <Select
            id={id("severity")}
            name="severity"
            label="Severity"
            options={["minor", "major", "total-loss"]}
          />
          <Checkboxes
            name="damageAreas"
            legend="Damaged areas (at least one)"
            options={pairs(DAMAGE_AREAS)}
          />
        </>
      );
    case "OwnershipTransfer":
      return (
        <>
          <div className="mt-3">
            <label htmlFor={id("transferDate")} className="block text-sm font-medium">
              Transfer date
            </label>
            <input
              id={id("transferDate")}
              name="transferDate"
              type="date"
              required
              className={INPUT}
            />
          </div>
          <div className="mt-3">
            <label htmlFor={id("countryCode")} className="block text-sm font-medium">
              Country code
            </label>
            <input
              id={id("countryCode")}
              name="countryCode"
              required
              pattern="[A-Za-z]{2}"
              maxLength={2}
              className={`${INPUT} w-16 uppercase`}
            />
          </div>
          <Select
            id={id("transferKind")}
            name="transferKind"
            label="Kind of transfer"
            options={["domestic", "export", "import"]}
          />
        </>
      );
    case "OdometerReplacement":
      return (
        <>
          <div className="mt-3">
            <label htmlFor={id("oldOdometerReading")} className="block text-sm font-medium">
              Last reading of the old odometer (km)
            </label>
            <input
              id={id("oldOdometerReading")}
              name="oldOdometerReading"
              type="number"
              min={0}
              required
              className={INPUT}
            />
          </div>
          <Select
            id={id("reason")}
            name="reason"
            label="Reason"
            options={ODOMETER_REPLACEMENT_REASONS}
          />
        </>
      );
  }
}
