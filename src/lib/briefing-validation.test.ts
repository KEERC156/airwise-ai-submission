import { describe, expect, it } from "vitest";
import { isValidBriefingAnswer } from "./briefing-validation";

describe("isValidBriefingAnswer", () => {
  const points = [{ time: "2026-11-24T11:00", aqi: 55 }];
  const current = { aqi: 100, pm25: 12 };

  it("accepts labeled sections using only supplied AQI values and forecast hours", () => {
    expect(
      isValidBriefingAnswer(
        "Today: AQI 100. Activity timing: 11 AM, forecast AQI 55. At home: reduce smoke sources and consider PM2.5 guidance. Practical choice: try transit.",
        points,
        current,
      ),
    ).toBe(true);
  });

  it("rejects unstructured answers and numerical claims not present in the context", () => {
    expect(isValidBriefingAnswer("Advice without the required sections.", points, current)).toBe(false);
    expect(
      isValidBriefingAnswer(
        "Today: AQI 100. Activity timing: 11 AM AQI 55. At home: okay. Practical choice: 20% savings.",
        points,
        current,
      ),
    ).toBe(false);
  });
});
