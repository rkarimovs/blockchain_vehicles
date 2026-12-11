import { formatDate, formatKm, RECORD_TYPE_LABELS } from "../../lib/labels.ts";
import { flagStatus, type ChartPoint } from "../../lib/mileageChart.ts";
import { odometerDigits } from "../../lib/odometer.ts";

const DIGIT_FACES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
/** Height of one digit face in em; each wheel moves up by this much per digit. */
const DIGIT_HEIGHT_EM = 1.25;
/** Extra delay per wheel, so the digits settle one after another like a real odometer. */
const WHEEL_DELAY_MS = 90;

/**
 * The latest reported reading as rolling odometer wheels. The wheels are decoration; screen
 * readers get the reading as text.
 */
export function OdometerDisplay({ latest }: { latest: ChartPoint }) {
  const { reading } = latest;
  return (
    <section
      aria-labelledby="odometer-heading"
      className="rounded border border-slate-300 bg-white p-4 lg:w-80 lg:shrink-0"
    >
      <h2 id="odometer-heading" className="text-sm font-semibold text-slate-700">
        Latest reported reading
      </h2>
      <p className="sr-only">{formatKm(reading.mileage)}</p>
      <div
        aria-hidden="true"
        className="mt-2 inline-flex items-end gap-1 rounded-md bg-slate-900 p-2 font-mono text-3xl text-white shadow-inner"
      >
        {odometerDigits(reading.mileage).map((digit, index) => (
          <span
            key={index}
            className="w-[0.9em] overflow-hidden rounded-sm bg-slate-800 text-center"
            style={{ height: `${DIGIT_HEIGHT_EM}em`, lineHeight: `${DIGIT_HEIGHT_EM}em` }}
          >
            <span
              className="block motion-safe:animate-odometer-roll"
              style={{
                transform: `translateY(-${digit * DIGIT_HEIGHT_EM}em)`,
                animationDelay: `${index * WHEEL_DELAY_MS}ms`,
              }}
            >
              {DIGIT_FACES.map((face) => (
                <span key={face} className="block">
                  {face}
                </span>
              ))}
            </span>
          </span>
        ))}
        <span className="ml-1 text-base text-slate-300">km</span>
      </div>
      <p className="mt-2 text-sm text-slate-600">
        {RECORD_TYPE_LABELS[reading.recordType]} on {formatDate(reading.eventTime)}, odometer{" "}
        {reading.epoch + 1}. As reported; the ledger does not confirm that it is correct.
      </p>
      {flagStatus(latest) === "open" && (
        <p className="mt-1 text-sm font-medium text-red-800">This reading has an open flag.</p>
      )}
    </section>
  );
}
