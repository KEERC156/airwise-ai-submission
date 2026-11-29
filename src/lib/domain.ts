export type AirQualityLevel =
  | "good"
  | "moderate"
  | "sensitive"
  | "unhealthy"
  | "very-unhealthy"
  | "hazardous"
  | "unavailable";

export type LifestylePreferences = {
  sensitivity: "general" | "sensitive";
  routine: "commute" | "exercise" | "indoors";
};

export type HouseholdProfile =
  | "general"
  | "child"
  | "elderly"
  | "sensitive"
  | "outdoor-worker";

export type Recommendation = {
  id: string;
  title: string;
  detail: string;
};

export type CommuteMode = "car" | "bus" | "metro" | "cycling" | "walking";

export const EMISSION_FACTORS: Record<CommuteMode, number> = {
  car: 0.192,
  bus: 0.105,
  metro: 0.035,
  cycling: 0,
  walking: 0,
};

export const COMMUTE_MODES: { id: CommuteMode; label: string }[] = [
  { id: "car", label: "Car" },
  { id: "bus", label: "Bus" },
  { id: "metro", label: "Metro" },
  { id: "cycling", label: "Cycling" },
  { id: "walking", label: "Walking" },
];

export function classifyAqi(aqi: number | null): AirQualityLevel {
  if (aqi === null || !Number.isFinite(aqi) || aqi < 0) return "unavailable";
  if (aqi <= 50) return "good";
  if (aqi <= 100) return "moderate";
  if (aqi <= 150) return "sensitive";
  if (aqi <= 200) return "unhealthy";
  if (aqi <= 300) return "very-unhealthy";
  return "hazardous";
}

export function getAqiLabel(level: AirQualityLevel): string {
  const labels: Record<AirQualityLevel, string> = {
    good: "Good",
    moderate: "Moderate",
    sensitive: "Unhealthy for sensitive groups",
    unhealthy: "Unhealthy",
    "very-unhealthy": "Very unhealthy",
    hazardous: "Hazardous",
    unavailable: "Unavailable",
  };
  return labels[level];
}

export function getDailyRecommendations(
  aqi: number,
  preferences: LifestylePreferences,
  profile: HouseholdProfile = "general",
): Recommendation[] {
  const extraCaution =
    profile === "child" || profile === "elderly" || profile === "sensitive";
  const first =
    aqi > 100
      ? {
          id: "move-indoors",
          title: "Move vigorous activity indoors",
          detail:
            "The current AQI is elevated. Choose an indoor workout and reduce time near busy roads while levels remain high.",
        }
      : aqi > 50
        ? {
            id: "choose-quieter-route",
            title: "Choose a lower-traffic route",
            detail:
              "Roadside pollution can be higher than nearby streets. Take a quieter parallel route for your next walk or ride.",
          }
        : {
            id: "enjoy-outdoors",
            title: "Make the most of cleaner air",
            detail:
              "Current AQI is in the good range. If it suits your routine, plan an outdoor break while conditions are favorable.",
          };

  const second =
    (preferences.sensitivity === "sensitive" || extraCaution) && aqi > 50
      ? {
          id: "check-symptoms",
          title: "Keep your personal limits in mind",
          detail:
            "If you are more sensitive to air pollution, scale back outdoor exertion if you notice symptoms and follow your clinician's advice.",
        }
      : {
          id: "check-forecast",
          title: "Check conditions before heading out",
          detail:
            "Air quality can change through the day. Recheck the live reading before a longer outdoor trip.",
        };

  const third =
    preferences.routine === "exercise"
      ? {
          id: "time-workout",
          title: "Time your next workout",
          detail:
            "Use the hourly trend to find a lower-AQI window, and consider an indoor option if readings rise.",
        }
      : preferences.routine === "commute"
        ? {
            id: "plan-commute",
            title: "Plan a cleaner commute",
            detail:
              "When practical, combine errands or choose transit, walking, or cycling to reduce your trip's transport emissions.",
          }
        : {
            id: "ventilate-wisely",
            title: "Ventilate when outdoor air is cleaner",
            detail:
              "Open windows for a short period when outdoor conditions are favorable; close them when nearby pollution is elevated.",
          };

  return [first, second, third];
}

export function calculateEmissions(
  distanceKm: number,
  mode: CommuteMode,
): number {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) {
    throw new RangeError("Distance must be a non-negative finite number.");
  }
  const factor = EMISSION_FACTORS[mode];
  if (typeof factor !== "number") {
    throw new RangeError("Invalid transport mode.");
  }
  return distanceKm * factor;
}

export function compareEmissions(
  distanceKm: number,
  selectedMode: CommuteMode,
  alternativeMode: CommuteMode,
): { selectedKg: number; alternativeKg: number; differenceKg: number; differencePercent: number | null } {
  const selectedKg = calculateEmissions(distanceKm, selectedMode);
  const alternativeKg = calculateEmissions(distanceKm, alternativeMode);
  return {
    selectedKg,
    alternativeKg,
    differenceKg: selectedKg - alternativeKg,
    differencePercent:
      selectedKg === 0 ? null : ((selectedKg - alternativeKg) / selectedKg) * 100,
  };
}

export function isAirDataStale(
  observationTime: string,
  now = Date.now(),
  staleAfterMinutes = 90,
  timeZone?: string,
): boolean {
  let observation: number;
  if (timeZone) {
    const match = observationTime.match(
      /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/,
    );
    if (!match) return true;
    try {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).formatToParts(now);
      const value = (type: string) => Number(parts.find((part) => part.type === type)?.value);
      const offset =
        Date.UTC(value("year"), value("month") - 1, value("day"), value("hour"), value("minute")) -
        Math.floor(now / 60_000) * 60_000;
      observation =
        Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5])) -
        offset;
    } catch {
      return true;
    }
  } else {
    observation = Date.parse(observationTime);
  }
  if (!Number.isFinite(observation) || !Number.isFinite(now)) return true;
  const ageMinutes = (now - observation) / 60_000;
  return ageMinutes > staleAfterMinutes || ageMinutes < -60;
}
