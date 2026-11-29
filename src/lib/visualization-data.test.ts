import { describe, expect, it } from "vitest";
import {
  buildAqiForecastSeries,
  buildPollutantSeries,
  buildTransportChartSeries,
} from "./visualization-data";

describe("buildAqiForecastSeries", () => {
  it("uses at most 24 actual points and marks relative low/high windows and current time", () => {
    const hourly = Array.from({ length: 26 }, (_, index) => ({
      time: `2026-11-24T${String(index).padStart(2, "0")}:00`,
      aqi: index,
    }));
    const result = buildAqiForecastSeries(hourly, hourly[2].time);

    expect(result.points).toHaveLength(24);
    expect(result.points[0].isCurrent).toBe(true);
    expect(result.points[0].time).toBe(hourly[2].time);
    expect(result.points[0].relativeLevel).toBe("lower");
    expect(result.points[21].relativeLevel).toBe("higher");
    expect(result.minimum).toBe(2);
    expect(result.maximum).toBe(25);
    expect(result.points[0].category).toBe("Good");
  });

  it("preserves unavailable forecast points instead of plotting them as zero", () => {
    const result = buildAqiForecastSeries(
      [{ time: "2026-11-24T10:00", aqi: null }],
      null,
    );
    expect(result.points[0].aqi).toBeNull();
    expect(result.points[0].category).toBe("Unavailable");
    expect(result.minimum).toBeNull();
    expect(result.maximum).toBeNull();
  });
});

describe("buildPollutantSeries", () => {
  it("retains real non-negative concentrations and marks missing/invalid values unavailable", () => {
    const result = buildPollutantSeries({
      pm25: 12.5,
      pm10: null,
      co: 350,
      no2: -1,
      so2: Number.NaN,
      o3: 21,
    });

    expect(result.map(({ value }) => value)).toEqual([12.5, null, 350, null, null, 21]);
    expect(result.every(({ unit }) => unit === "µg/m³")).toBe(true);
    expect(result[0].displayMaximum).toBe(20);
    expect(result[2].displayMaximum).toBe(500);
    expect(result[1].displayMaximum).toBeNull();
    expect(result[0].displayPercent).toBeCloseTo(62.5);
  });
});

describe("buildTransportChartSeries", () => {
  it("reuses the emissions factors and responds to distance changes", () => {
    const series = buildTransportChartSeries(10);
    expect(series.map(({ mode, name }) => [mode, name])).toEqual([
      ["car", "Car"],
      ["bus", "Bus"],
      ["metro", "Metro"],
      ["cycling", "Cycling"],
      ["walking", "Walking"],
    ]);
    expect(series[0].emissions).toBeCloseTo(1.92);
    expect(series[1].emissions).toBeCloseTo(1.05);
    expect(series[2].emissions).toBeCloseTo(0.35);
    expect(series[3].emissions).toBe(0);
    expect(series[4].emissions).toBe(0);
  });
});
