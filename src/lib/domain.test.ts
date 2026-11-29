import { describe, expect, it } from "vitest";
import {
  calculateEmissions,
  classifyAqi,
  compareEmissions,
  getDailyRecommendations,
  isAirDataStale,
} from "./domain";

describe("classifyAqi", () => {
  it.each([
    [0, "good"],
    [50, "good"],
    [51, "moderate"],
    [100, "moderate"],
    [101, "sensitive"],
    [150, "sensitive"],
    [151, "unhealthy"],
    [200, "unhealthy"],
    [201, "very-unhealthy"],
    [300, "very-unhealthy"],
    [301, "hazardous"],
    [null, "unavailable"],
    [-1, "unavailable"],
  ] as const)("classifies AQI %s as %s", (aqi, expected) => {
    expect(classifyAqi(aqi)).toBe(expected);
  });
});

describe("getDailyRecommendations", () => {
  it("adapts outdoor guidance to elevated air quality and sensitivity", () => {
    const recommendations = getDailyRecommendations(132, {
      sensitivity: "sensitive",
      routine: "exercise",
    });

    expect(recommendations).toHaveLength(3);
    expect(recommendations[0].id).toBe("move-indoors");
    expect(recommendations[1].id).toBe("check-symptoms");
    expect(recommendations[2].id).toBe("time-workout");
  });

  it("offers a cleaner-air outdoor suggestion when AQI is good", () => {
    expect(
      getDailyRecommendations(28, {
        sensitivity: "general",
        routine: "commute",
      })[0].id,
    ).toBe("enjoy-outdoors");
  });

  it("adds extra precaution guidance for child and elderly household profiles", () => {
    for (const profile of ["child", "elderly", "sensitive"] as const) {
      expect(
        getDailyRecommendations(
          80,
          { sensitivity: "general", routine: "commute" },
          profile,
        )[1].id,
      ).toBe("check-symptoms");
    }
  });
});

describe("calculateEmissions", () => {
  it("calculates trip emissions with the selected mode factor", () => {
    expect(calculateEmissions(10, "car")).toBeCloseTo(1.92);
    expect(calculateEmissions(10, "metro")).toBeCloseTo(0.35);
    expect(calculateEmissions(10, "cycling")).toBe(0);
  });

  it("rejects negative and non-finite distances", () => {
    expect(() => calculateEmissions(-1, "bus")).toThrow(RangeError);
    expect(() => calculateEmissions(Number.NaN, "bus")).toThrow(RangeError);
    expect(() => calculateEmissions(10, "invalid" as never)).toThrow(RangeError);
  });

  it("supports a zero-distance comparison", () => {
    expect(calculateEmissions(0, "car")).toBe(0);
  });

  it("compares modes without dividing by zero or penalizing identical choices", () => {
    const comparison = compareEmissions(10, "car", "metro");
    expect(comparison.selectedKg).toBeCloseTo(1.92);
    expect(comparison.alternativeKg).toBeCloseTo(0.35);
    expect(comparison.differenceKg).toBeCloseTo(1.57);
    expect(comparison.differencePercent).toBeCloseTo(81.77);
    expect(compareEmissions(10, "cycling", "walking").differencePercent).toBeNull();
    expect(compareEmissions(10, "bus", "bus").differenceKg).toBe(0);
    expect(() => compareEmissions(-2, "car", "metro")).toThrow(RangeError);
    expect(() => compareEmissions(2, "car", "invalid" as never)).toThrow(RangeError);
  });
});

describe("isAirDataStale", () => {
  it("accepts recent observations and rejects stale or invalid timestamps", () => {
    const now = Date.parse("2026-11-20T18:30:00Z");
    expect(isAirDataStale("2026-11-20T18:00:00Z", now)).toBe(false);
    expect(isAirDataStale("2026-11-20T16:00:00Z", now)).toBe(true);
    expect(isAirDataStale("not-a-timestamp", now)).toBe(true);
  });

  it("interprets source timestamps in the selected city timezone", () => {
    const now = Date.parse("2026-11-24T01:45:00Z");
    expect(isAirDataStale("2026-11-24T07:00", now, 90, "Asia/Kolkata")).toBe(false);
    expect(isAirDataStale("2026-11-24T05:00", now, 90, "Asia/Kolkata")).toBe(true);
    expect(isAirDataStale("2026-11-24T07:00", now, 90, "not-a-timezone")).toBe(true);
  });
});
