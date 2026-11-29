import { describe, expect, it } from "vitest";
import { calculateCadr } from "./cadr";

describe("calculateCadr", () => {
  it("calculates metric room volume and airflow estimate", () => {
    const result = calculateCadr(20, 2.5, 5, "metric");
    expect(result.roomVolumeM3).toBe(50);
    expect(result.cadrM3PerHour).toBe(250);
    expect(result.cadrCfm).toBeCloseTo(147.14, 1);
  });

  it("converts imperial area and height before calculating CADR", () => {
    const metric = calculateCadr(20, 2.5, 5, "metric");
    const imperial = calculateCadr(20 / 0.09290304, 2.5 / 0.3048, 5, "imperial");
    expect(imperial.roomVolumeM3).toBeCloseTo(metric.roomVolumeM3);
    expect(imperial.cadrM3PerHour).toBeCloseTo(metric.cadrM3PerHour);
  });

  it.each([
    [0, 2.5, 5, "metric"],
    [20, 0, 5, "metric"],
    [20, 2.5, 0, "metric"],
    [Number.NaN, 2.5, 5, "metric"],
    [12000, 10, 5, "imperial"],
    [20, 2.5, 13, "metric"],
  ] as const)("rejects invalid dimensions or ACH", (area, height, ach, units) => {
    expect(() => calculateCadr(area, height, ach, units)).toThrow(RangeError);
  });
});
