import { describe, expect, it } from "vitest";
import { buildCommunityAdvisory } from "./community-advisory";

describe("buildCommunityAdvisory", () => {
  it("includes the selected city, category, source timestamp, and public precautions", () => {
    const advisory = buildCommunityAdvisory({
      city: "Delhi",
      aqi: 154,
      timestamp: "2026-11-24T20:00",
      source: "Open-Meteo",
      url: "https://airwise.example",
    });
    expect(advisory).toContain("Delhi");
    expect(advisory).toContain("AQI: 154 · Unhealthy");
    expect(advisory).toContain("2026-11-24T20:00");
    expect(advisory).toContain("not an official emergency alert");
    expect(advisory).toContain("https://airwise.example");
    expect(advisory).not.toContain("child");
  });

  it("handles missing readings without fabricating a category or value", () => {
    const advisory = buildCommunityAdvisory({
      city: "Unknown city",
      aqi: null,
      timestamp: null,
      source: "Open-Meteo",
    });
    expect(advisory).toContain("AQI: unavailable · Unavailable");
    expect(advisory).toContain("No current AQI is available");
    expect(advisory).not.toContain("undefined");
  });

  it("does not share stale AQI as a current value", () => {
    const advisory = buildCommunityAdvisory({
      city: "Delhi",
      aqi: 154,
      timestamp: "2026-11-24T20:00",
      source: "Open-Meteo",
      stale: true,
    });
    expect(advisory).toContain("AQI: unavailable · Unavailable");
    expect(advisory).toContain("may be stale");
    expect(advisory).not.toContain("AQI: 154");
  });
});
