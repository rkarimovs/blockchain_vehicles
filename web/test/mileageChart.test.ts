import { describe, expect, it } from "vitest";
import {
  buildMileageChart,
  CHART_HEIGHT,
  CHART_MARGIN,
  CHART_WIDTH,
  flagStatus,
  pointPosition,
} from "../lib/mileageChart.ts";
import { decreaseFlag, history, record } from "./historyFixtures.ts";

const PLOT_RIGHT = CHART_WIDTH - CHART_MARGIN.right;

describe("buildMileageChart", () => {
  it("returns no chart when no record carries a mileage", () => {
    const chart = buildMileageChart(
      history([record(1, 0, { recordType: "Accident", mileage: null })]),
    );
    expect(chart).toBeNull();
  });

  it("places readings by event time, earliest at the left edge and latest at the right", () => {
    const chart = buildMileageChart(
      history([
        record(1, 40, { mileage: 30_000 }),
        record(2, 0, { mileage: 10_000 }),
        record(3, 10, { mileage: 20_000 }),
      ]),
    );
    expect(chart?.points.map((point) => point.reading.recordId)).toEqual([2, 3, 1]);
    expect(chart?.points.map((point) => point.x)).toEqual([
      CHART_MARGIN.left,
      CHART_MARGIN.left + (PLOT_RIGHT - CHART_MARGIN.left) / 4,
      PLOT_RIGHT,
    ]);
  });

  it("centres a single reading on the time axis", () => {
    const chart = buildMileageChart(history([record(1, 0)]));
    expect(chart?.points[0]?.x).toBe((CHART_MARGIN.left + PLOT_RIGHT) / 2);
  });

  it("plots the latest correction's mileage instead of the original's (C-2)", () => {
    const chart = buildMileageChart(
      history([
        record(1, 0, { mileage: 412_000 }),
        record(2, 0, { mileage: 41_000, correctsRecordId: 1 }),
        record(3, 0, { mileage: 41_200, correctsRecordId: 1 }),
      ]),
    );
    expect(chart?.points.map((point) => [point.reading.recordId, point.reading.mileage])).toEqual([
      [3, 41_200],
    ]);
  });

  it("keeps a flag raised on the original visible on its corrected reading", () => {
    const chart = buildMileageChart(
      history(
        [
          record(1, 0, { mileage: 412_000 }),
          record(2, 0, { mileage: 41_200, correctsRecordId: 1 }),
        ],
        [decreaseFlag(7, 1)],
      ),
    );
    expect(chart?.points[0]?.flags.map((flag) => flag.flagId)).toEqual([7]);
  });

  it("starts a new line at an odometer replacement and marks where it happened", () => {
    const chart = buildMileageChart(
      history([
        record(1, 0, { mileage: 150_000 }),
        record(2, 10, { mileage: 150_100 }),
        record(3, 20, {
          recordType: "OdometerReplacement",
          mileage: 0,
          oldOdometerReading: 150_200,
        }),
        record(4, 30, { mileage: 4_000 }),
      ]),
    );
    const [oldOdometer, newOdometer] = chart?.points ?? [];
    expect(chart?.odometerLines).toHaveLength(2);
    expect(chart?.odometerLines.map((line) => line.split(" L ").length)).toEqual([2, 2]);
    expect(chart?.odometerLines[0]).toBe(
      `M ${oldOdometer?.x.toFixed(1)},${oldOdometer?.y.toFixed(1)} L ${newOdometer?.x.toFixed(1)},${newOdometer?.y.toFixed(1)}`,
    );
    expect(chart?.replacementXs).toEqual([chart?.points[2]?.x]);
  });

  it("rounds the mileage axis up to a readable step above the highest reading", () => {
    const chart = buildMileageChart(
      history([record(1, 0, { mileage: 80_000 }), record(2, 10, { mileage: 120_000 })]),
    );
    expect(chart?.mileageTicks.map((tick) => tick.kilometres)).toEqual([
      0, 50_000, 100_000, 150_000, 200_000,
    ]);
  });

  it("gives readings near zero an axis of at least 1,000 km", () => {
    const chart = buildMileageChart(history([record(1, 0, { mileage: 0 })]));
    expect(chart?.mileageTicks.at(-1)?.kilometres).toBe(1_000);
  });
});

describe("flagStatus", () => {
  it("is open while any flag on the reading is unresolved", () => {
    const chart = buildMileageChart(
      history(
        [record(1, 0)],
        [decreaseFlag(1, 1, { resolution: "Dismissed" }), decreaseFlag(2, 1)],
      ),
    );
    expect(chart?.points.map(flagStatus)).toEqual(["open"]);
  });

  it("is resolved once every flag on the reading is resolved, and none without flags", () => {
    const chart = buildMileageChart(
      history(
        [record(1, 0), record(2, 10)],
        [decreaseFlag(1, 1, { resolution: "DataEntryError" })],
      ),
    );
    expect(chart?.points.map(flagStatus)).toEqual(["resolved", "none"]);
  });
});

describe("pointPosition", () => {
  it("gives a point's place as percentages of the chart, for the hover label over it", () => {
    const chart = buildMileageChart(history([record(1, 0, { mileage: 10_000 })]));
    const point = chart?.points[0];
    expect(point).toBeDefined();
    if (point === undefined) return;
    expect(pointPosition(point)).toEqual({
      leftPercent: (point.x / CHART_WIDTH) * 100,
      topPercent: (point.y / CHART_HEIGHT) * 100,
    });
  });
});
