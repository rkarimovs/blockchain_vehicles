// The vehicle page's mileage chart (SPEC.md §2, stretch): effective mileage readings over event
// time, one line per odometer, with flagged readings marked. Layout maths only, so it can be
// tested without rendering.
import { deriveReadings, type LedgerFlag, type Reading, type VehicleHistory } from "@vlh/shared";

/** Size of the chart in SVG units; the SVG scales to the page width. */
export const CHART_WIDTH = 640;
/** Height of the chart in SVG units. */
export const CHART_HEIGHT = 240;
/** Space around the plot area for the axis labels, in SVG units. */
export const CHART_MARGIN = { top: 16, right: 24, bottom: 32, left: 88 } as const;

/** Gridlines above zero on the mileage axis. */
const MILEAGE_TICK_COUNT = 4;
/** Lowest top of the mileage axis, so readings near zero still get readable steps. */
const MIN_AXIS_TOP_KM = 1_000;
/** Step sizes per power of ten that read well on an axis (1,000, 2,000, 2,500, 5,000 …). */
const READABLE_STEP_FACTORS = [1, 2, 2.5, 5] as const;

const PLOT_LEFT = CHART_MARGIN.left;
const PLOT_WIDTH = CHART_WIDTH - CHART_MARGIN.left - CHART_MARGIN.right;
const PLOT_BOTTOM = CHART_HEIGHT - CHART_MARGIN.bottom;
const PLOT_HEIGHT = PLOT_BOTTOM - CHART_MARGIN.top;

/** Whether a reading has open flags, only resolved flags, or none. */
export type FlagStatus = "open" | "resolved" | "none";

/** One mileage reading placed on the chart. */
export interface ChartPoint {
  reading: Reading;
  x: number;
  y: number;
  /** Flags on this reading's record or on the original it corrects; a correction hides none. */
  flags: LedgerFlag[];
}

/** Everything the chart component draws. */
export interface MileageChart {
  points: ChartPoint[];
  /** SVG path data ("M x,y L x,y …"), one line per odometer: a replacement starts a new line. */
  odometerLines: string[];
  /** x positions of the odometer replacements. */
  replacementXs: number[];
  /** Mileage gridlines from zero up to the top of the axis. */
  mileageTicks: { kilometres: number; y: number }[];
  /** Event times of the first and last reading, labelled on the time axis. */
  firstTime: number;
  lastTime: number;
}

/** Lays out the vehicle's mileage readings, or returns null if no record carries a mileage. */
export function buildMileageChart(history: VehicleHistory): MileageChart | null {
  const readings = deriveReadings(history);
  const first = readings[0];
  const last = readings.at(-1);
  if (first === undefined || last === undefined) return null;

  const axisTop = mileageAxisTop(Math.max(...readings.map((reading) => reading.mileage)));
  const timeSpan = last.eventTime - first.eventTime;
  const xOf = (eventTime: number) =>
    timeSpan === 0
      ? PLOT_LEFT + PLOT_WIDTH / 2
      : PLOT_LEFT + ((eventTime - first.eventTime) / timeSpan) * PLOT_WIDTH;
  const yOf = (kilometres: number) => PLOT_BOTTOM - (kilometres / axisTop) * PLOT_HEIGHT;

  const points = readings.map((reading) => ({
    reading,
    x: xOf(reading.eventTime),
    y: yOf(reading.mileage),
    flags: history.flags.filter(
      (flag) => flag.recordId === reading.recordId || flag.recordId === reading.originalRecordId,
    ),
  }));
  const step = axisTop / MILEAGE_TICK_COUNT;
  return {
    points,
    odometerLines: linesByOdometer(points),
    replacementXs: points
      .filter((point) => point.reading.recordType === "OdometerReplacement")
      .map((point) => point.x),
    mileageTicks: Array.from({ length: MILEAGE_TICK_COUNT + 1 }, (_, index) => ({
      kilometres: index * step,
      y: yOf(index * step),
    })),
    firstTime: first.eventTime,
    lastTime: last.eventTime,
  };
}

/** "open" if any flag on the point is unresolved, "resolved" if all are, "none" without flags. */
export function flagStatus(point: ChartPoint): FlagStatus {
  if (point.flags.length === 0) return "none";
  return point.flags.some((flag) => flag.resolution === "None") ? "open" : "resolved";
}

/**
 * Where a point sits as percentages of the chart's width and height. The hover labels are HTML laid
 * over the SVG, and the SVG keeps its aspect ratio, so percentages line them up at any width.
 */
export function pointPosition(point: ChartPoint): { leftPercent: number; topPercent: number } {
  return { leftPercent: (point.x / CHART_WIDTH) * 100, topPercent: (point.y / CHART_HEIGHT) * 100 };
}

/** The top of the mileage axis: the highest reading rounded up to a readable step. */
function mileageAxisTop(highestMileage: number): number {
  const rawStep = Math.max(highestMileage, MIN_AXIS_TOP_KM) / MILEAGE_TICK_COUNT;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  // Past the largest factor, the step becomes the next power of ten.
  const factor = READABLE_STEP_FACTORS.find((candidate) => candidate * magnitude >= rawStep) ?? 10;
  return factor * magnitude * MILEAGE_TICK_COUNT;
}

/** Joins the points of each odometer (derived epoch) into one SVG path. */
function linesByOdometer(points: readonly ChartPoint[]): string[] {
  const coordinatesByEpoch = new Map<number, string[]>();
  for (const point of points) {
    const coordinates = coordinatesByEpoch.get(point.reading.epoch) ?? [];
    coordinates.push(`${point.x.toFixed(1)},${point.y.toFixed(1)}`);
    coordinatesByEpoch.set(point.reading.epoch, coordinates);
  }
  return [...coordinatesByEpoch.values()].map((coordinates) => `M ${coordinates.join(" L ")}`);
}
