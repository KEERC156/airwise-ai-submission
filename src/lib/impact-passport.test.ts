import { describe, expect, it } from "vitest";
import { buildImpactPassport } from "./impact-passport";

describe("buildImpactPassport", () => {
  it("counts unique completed actions and unlocks only earned achievements", () => {
    const result = buildImpactPassport(
      ["plan-commute", "plan-commute", "move-indoors"],
      [],
      3,
    );
    expect(result.completedCount).toBe(2);
    expect(result.progressPercent).toBe(67);
    expect(result.achievements.filter(({ unlocked }) => unlocked).map(({ id }) => id)
      .sort()).toEqual(["clean-commute", "first-choice", "indoor-care"]);
  });

  it("deduplicates recorded trips and reports car-referenced estimated CO2e difference", () => {
    const trip = {
      id: "trip-1",
      distanceKm: 10,
      mode: "metro" as const,
      emissionsKg: 0.35,
    };
    const result = buildImpactPassport([], [trip, trip], 3);
    expect(result.estimatedDifferenceKg).toBeCloseTo(1.57);
    expect(result.achievements.every(({ unlocked }) => !unlocked)).toBe(true);
  });

  it("caps progress at the actual daily target and handles no target", () => {
    expect(buildImpactPassport(["plan-commute", "move-indoors"], [], 1).progressPercent).toBe(100);
    expect(buildImpactPassport(["unknown"], [], 3).progressPercent).toBe(0);
    expect(buildImpactPassport(["plan-commute"], [], 0).progressPercent).toBe(0);
  });
});
