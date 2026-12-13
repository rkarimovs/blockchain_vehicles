import type { LedgerFlag } from "@vlh/shared";
import {
  formatDate,
  formatKm,
  FLAG_REASON_LABELS,
  RECORD_TYPE_LABELS,
  RESOLUTION_LABELS,
} from "../../lib/labels.ts";
import {
  CHART_HEIGHT,
  CHART_MARGIN,
  CHART_WIDTH,
  flagStatus,
  pointPosition,
  type ChartPoint,
  type MileageChart as MileageChartData,
} from "../../lib/mileageChart.ts";

/** Radius of an unflagged reading's circle, in SVG units. */
const CIRCLE_RADIUS = 4;
/** Half the width of a flagged reading's diamond; larger, so flagged readings stand out. */
const DIAMOND_SIZE = 8;
/** Gap between an axis and its labels, in SVG units. */
const LABEL_GAP = 8;

/**
 * Reported mileage over time as plain SVG. Shape as well as colour marks flagged readings, and the
 * table underneath gives the same data as text.
 */
export function MileageChart({ chart }: { chart: MileageChartData }) {
  return (
    <figure className="mt-6 rounded border border-slate-300 bg-white p-4">
      <figcaption>
        <span className="font-semibold">Reported mileage over time</span>
        <span className="mt-1 block text-sm text-slate-600">
          One line per odometer; a dashed line marks a replacement. A corrected reading shows the
          latest correction&apos;s value. Circle: no flag. Red diamond: open flag. Grey diamond: all
          flags resolved. Point at a reading to see its exact mileage.
        </span>
      </figcaption>
      <div className="relative mt-3">
        <svg
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          className="block w-full"
          role="img"
          aria-label={`Mileage chart of ${chart.points.length} readings; the table below lists them.`}
        >
          <Axes chart={chart} />
          {chart.replacementXs.map((x, index) => (
            <line
              key={`replacement-${index}`}
              x1={x}
              x2={x}
              y1={CHART_MARGIN.top}
              y2={CHART_HEIGHT - CHART_MARGIN.bottom}
              className="stroke-slate-500"
              strokeDasharray="4 3"
            />
          ))}
          {chart.odometerLines.map((line, index) => (
            // pathLength 1 lets one dash cover the whole line, so animating its offset draws it.
            <path
              key={`odometer-${index}`}
              d={line}
              pathLength={1}
              strokeDasharray={1}
              fill="none"
              className="stroke-blue-700 motion-safe:animate-draw-line"
              strokeWidth={2}
            />
          ))}
          {chart.points.map((point) => (
            <Marker key={point.reading.recordId} point={point} />
          ))}
        </svg>
        {/* Hidden from screen readers: the table below gives the same values. */}
        <div aria-hidden="true">
          {chart.points.map((point) => (
            <ReadingLabel key={point.reading.recordId} point={point} />
          ))}
        </div>
      </div>
      <ReadingsTable points={chart.points} />
    </figure>
  );
}

function Axes({ chart }: { chart: MileageChartData }) {
  const plotRight = CHART_WIDTH - CHART_MARGIN.right;
  const labelY = CHART_HEIGHT - CHART_MARGIN.bottom + LABEL_GAP * 2;
  const singleDate = chart.firstTime === chart.lastTime;
  return (
    <g className="fill-slate-600 text-[11px]">
      {chart.mileageTicks.map((tick) => (
        <g key={tick.kilometres}>
          <line
            x1={CHART_MARGIN.left}
            x2={plotRight}
            y1={tick.y}
            y2={tick.y}
            className="stroke-slate-200"
          />
          <text
            x={CHART_MARGIN.left - LABEL_GAP}
            y={tick.y}
            textAnchor="end"
            dominantBaseline="middle"
          >
            {formatKm(tick.kilometres)}
          </text>
        </g>
      ))}
      <text
        x={singleDate ? (CHART_MARGIN.left + plotRight) / 2 : CHART_MARGIN.left}
        y={labelY}
        textAnchor={singleDate ? "middle" : "start"}
      >
        {formatDate(chart.firstTime)}
      </text>
      {!singleDate && (
        <text x={plotRight} y={labelY} textAnchor="end">
          {formatDate(chart.lastTime)}
        </text>
      )}
    </g>
  );
}

function Marker({ point }: { point: ChartPoint }) {
  const { x, y } = point;
  const status = flagStatus(point);
  if (status === "none") {
    return (
      <circle
        cx={x}
        cy={y}
        r={CIRCLE_RADIUS}
        className="fill-white stroke-blue-700 motion-safe:animate-marker-in"
        strokeWidth={2}
      />
    );
  }
  const diamond = `${x},${y - DIAMOND_SIZE} ${x + DIAMOND_SIZE},${y} ${x},${y + DIAMOND_SIZE} ${x - DIAMOND_SIZE},${y}`;
  return (
    <g className="motion-safe:animate-marker-in">
      {status === "open" && (
        // A ring that keeps pulsing out of an open flag; left out when motion is reduced.
        <circle
          cx={x}
          cy={y}
          r={DIAMOND_SIZE}
          className="origin-center fill-red-700 opacity-50 [transform-box:fill-box] motion-safe:animate-ping motion-reduce:hidden"
        />
      )}
      <polygon points={diamond} className={status === "open" ? "fill-red-700" : "fill-slate-500"} />
    </g>
  );
}

/**
 * An area over one reading that shows its exact mileage, date, record type and flags while the
 * pointer is on it. Plain CSS, so the chart needs no client-side JavaScript.
 */
function ReadingLabel({ point }: { point: ChartPoint }) {
  const { leftPercent, topPercent } = pointPosition(point);
  const { reading } = point;
  return (
    <div
      className="group absolute size-6 -translate-x-1/2 -translate-y-1/2"
      style={{ left: `${leftPercent}%`, top: `${topPercent}%` }}
    >
      <div className="pointer-events-none invisible absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 rounded bg-slate-900 px-2 py-1 text-xs whitespace-nowrap text-white opacity-0 shadow transition-opacity group-hover:visible group-hover:opacity-100">
        <p className="font-mono text-sm font-semibold">{formatKm(reading.mileage)}</p>
        <p>
          {formatDate(reading.eventTime)}, {RECORD_TYPE_LABELS[reading.recordType]}
        </p>
        <p>{flagText(point.flags)}</p>
      </div>
    </div>
  );
}

function ReadingsTable({ points }: { points: readonly ChartPoint[] }) {
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer text-slate-600">Readings as a table</summary>
      <table className="mt-2 w-full text-left">
        <thead className="text-slate-600">
          <tr>
            <th className="pr-4 font-medium">Date (UTC)</th>
            <th className="pr-4 font-medium">Mileage</th>
            <th className="pr-4 font-medium">Record</th>
            <th className="pr-4 font-medium">Odometer</th>
            <th className="font-medium">Flags</th>
          </tr>
        </thead>
        <tbody>
          {points.map(({ reading, flags }) => (
            <tr key={reading.recordId} className="border-t border-slate-200">
              <td className="pr-4">{formatDate(reading.eventTime)}</td>
              <td className="pr-4 font-mono">{formatKm(reading.mileage)}</td>
              <td className="pr-4">
                <a className="text-blue-700 underline" href={`#record-${reading.recordId}`}>
                  {RECORD_TYPE_LABELS[reading.recordType]}, record {reading.recordId}
                </a>
              </td>
              <td className="pr-4">{reading.epoch + 1}</td>
              <td>{flagText(flags)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

/** "Mileage decrease (Open)", one per flag, or "No flags". */
function flagText(flags: readonly LedgerFlag[]): string {
  if (flags.length === 0) return "No flags";
  return flags
    .map((flag) => `${FLAG_REASON_LABELS[flag.reason]} (${RESOLUTION_LABELS[flag.resolution]})`)
    .join("; ");
}
