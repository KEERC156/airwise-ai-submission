import { describe, expect, it } from "vitest";
import { getIndoorGuidance } from "./indoor-guidance";

describe("getIndoorGuidance", () => {
  it("provides room-aware cooking source control and longer-term guidance", () => {
    const result = getIndoorGuidance("kitchen", ["cooking-smoke"], 45);
    expect(result.some((action) => action.priority === "now")).toBe(true);
    expect(result[0].detail).toContain("range hood");
    expect(result[1].why).toContain("kitchen");
  });

  it("does not assume ventilation is appropriate when outdoor AQI is high or missing", () => {
    expect(
      getIndoorGuidance("bedroom", ["poor-ventilation"], 160)[0].detail,
    ).toContain("elevated");
    expect(
      getIndoorGuidance("bedroom", ["outdoor-pollution"], null)[0].detail,
    ).toContain("unavailable");
  });

  it("offers source reduction and HEPA guidance without claiming indoor measurement", () => {
    const result = getIndoorGuidance(
      "living-room",
      ["dust", "no-purifier", "incense-candle"],
      null,
    );
    expect(result.some(({ title }) => title.includes("Damp-dust"))).toBe(true);
    expect(result.some(({ title }) => title.includes("HEPA"))).toBe(true);
    expect(result.every(({ why }) => !why.toLowerCase().includes("measured"))).toBe(true);
  });

  it("supports classroom-specific guidance selection", () => {
    const result = getIndoorGuidance("classroom", ["dust"], null);
    expect(result[1].why).toContain("classroom");
  });
});
