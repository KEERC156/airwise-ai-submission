import { describe, expect, it } from "vitest";
import {
  buildDecisionPlans,
  getPlannerRecommendation,
  type ForecastPoint,
} from "./planner";

const forecast: ForecastPoint[] = [
  { time: "2026-11-24T11:00", aqi: 120 },
  { time: "2026-11-24T12:00", aqi: 78 },
  { time: "2026-11-24T13:00", aqi: 72 },
  { time: "2026-11-24T14:00", aqi: 150 },
];

describe("getPlannerRecommendation", () => {
  const now = Date.parse("2026-11-24T10:15:00Z");

  it("selects future lower-AQI windows and explains them for the selected activity", () => {
    const result = getPlannerRecommendation(
      forecast,
      "morning-walk",
      "general",
      "UTC",
      now,
    );

    expect(result.status).toBe("ready");
    if (result.status !== "ready") return;
    expect(result.future.map(({ time }) => time)).toEqual([
      "2026-11-24T11:00",
      "2026-11-24T12:00",
      "2026-11-24T13:00",
      "2026-11-24T14:00",
    ]);
    expect(result.windows.map(({ aqi }) => aqi)).toEqual([78, 72]);
    expect(result.message).toContain("walk");
  });

  it("uses the selected city's timezone to find future forecast hours", () => {
    const localHours: ForecastPoint[] = [
      { time: "2026-11-24T08:00", aqi: 30 },
      { time: "2026-11-24T09:00", aqi: 40 },
    ];
    const result = getPlannerRecommendation(
      localHours,
      "school-commute",
      "child",
      "Asia/Kolkata",
      Date.parse("2026-11-24T01:45:00Z"),
    );
    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.future.map(({ time }) => time)).toEqual(["2026-11-24T08:00", "2026-11-24T09:00"]);
    }
  });

  it("does not label unhealthy all-day forecasts as a suitable outdoor window", () => {
    const result = getPlannerRecommendation(
      forecast.map((point) => ({ ...point, aqi: 180 })),
      "outdoor-exercise",
      "general",
      "UTC",
      now,
    );
    expect(result.status).toBe("no-lower-window");
    expect(result.message).toContain("indoor alternative");
  });

  it("reports missing, stale, and invalid-timezone forecast data", () => {
    expect(
      getPlannerRecommendation([], "cycling", "general", "UTC", now).status,
    ).toBe("unavailable");
    expect(
      getPlannerRecommendation(forecast, "cycling", "general", "UTC", now, true).status,
    ).toBe("stale");
    expect(
      getPlannerRecommendation(forecast, "cycling", "general", "invalid-zone", now).status,
    ).toBe("unavailable");
  });

  it("uses a more cautious threshold for family-sensitive profiles", () => {
    const result = getPlannerRecommendation(
      forecast,
      "school-commute",
      "child",
      "UTC",
      now,
    );
    expect(result.status).toBe("no-lower-window");
  });

  it("prioritizes forecast windows in the user's preferred local time period", () => {
    const points: ForecastPoint[] = [
      { time: "2026-11-24T08:00", aqi: 72 },
      { time: "2026-11-24T13:00", aqi: 78 },
      { time: "2026-11-24T19:00", aqi: 82 },
    ];
    const result = getPlannerRecommendation(
      points,
      "shopping",
      "general",
      "UTC",
      Date.parse("2026-11-24T06:00:00Z"),
      false,
      "afternoon",
    );
    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.windows[0].time).toBe("2026-11-24T13:00");
    }
  });

  it("generates evidence-backed Plan A/B/C alternatives without calling windows safe", () => {
    const result = getPlannerRecommendation(
      forecast,
      "school-commute",
      "general",
      "UTC",
      now,
    );
    const plans = buildDecisionPlans(result, "school-commute", "general", 120);
    expect(plans.map(({ tier }) => tier)).toEqual(["A", "B", "C"]);
    expect(plans[0].evidence).toContain("Modeled US AQI");
    expect(plans[0].assumption).toContain("not a guarantee");
    expect(plans[2].action).toContain("indoors");
  });

  it("uses precautionary fallback plans when all forecast hours exceed the cautious threshold", () => {
    const result = getPlannerRecommendation(
      forecast.map((point) => ({ ...point, aqi: 180 })),
      "outdoor-exercise",
      "general",
      "UTC",
      now,
    );
    const [planA, planB, planC] = buildDecisionPlans(
      result,
      "outdoor-exercise",
      "general",
      165,
    );
    expect(planA.title).toBe("Adapt the activity");
    expect(planA.evidence).toContain("165 (Unhealthy)");
    expect(planB.action).toContain("indoor alternative");
    expect(planC.assumption).toContain("Recheck");
  });
});
