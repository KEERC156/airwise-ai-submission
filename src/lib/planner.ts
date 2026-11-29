import { classifyAqi, getAqiLabel, type HouseholdProfile } from "./domain";

export type { HouseholdProfile } from "./domain";

export const HOUSEHOLD_PROFILES: {
  id: HouseholdProfile;
  label: string;
  description: string;
}[] = [
  { id: "general", label: "General adult", description: "General precautionary guidance" },
  { id: "child", label: "Child in household", description: "Children may need additional precautions during elevated pollution" },
  { id: "elderly", label: "Older adult", description: "Older adults may need additional precautions during elevated pollution" },
  { id: "sensitive", label: "Pollution-sensitive", description: "More cautious outdoor planning during elevated readings" },
  { id: "outdoor-worker", label: "Outdoor worker", description: "Flexible outdoor task timing and practical workplace controls" },
];

export type PlannerActivity =
  | "morning-walk"
  | "outdoor-exercise"
  | "school-commute"
  | "office-commute"
  | "outdoor-work"
  | "shopping"
  | "cycling"
  | "ventilation";

export type PlannerPeriod = "any" | "morning" | "afternoon" | "evening";

export const PLANNER_ACTIVITIES: { id: PlannerActivity; label: string }[] = [
  { id: "morning-walk", label: "Morning walk" },
  { id: "outdoor-exercise", label: "Outdoor exercise" },
  { id: "school-commute", label: "School commute" },
  { id: "office-commute", label: "Office commute" },
  { id: "outdoor-work", label: "Outdoor work" },
  { id: "shopping", label: "Shopping / errands" },
  { id: "cycling", label: "Cycling" },
  { id: "ventilation", label: "Indoor ventilation" },
];

export type ForecastPoint = { time: string; aqi: number | null };
export type DecisionPlan = {
  tier: "A" | "B" | "C";
  title: string;
  action: string;
  reason: string;
  evidence: string;
  assumption: string;
  time: string | null;
};

export type PlannerResult =
  | { status: "stale" | "unavailable"; future: []; windows: []; message: string }
  | {
      status: "ready" | "no-lower-window";
      future: (ForecastPoint & { category: string; recommended: boolean })[];
      windows: (ForecastPoint & { category: string; recommended: boolean })[];
      message: string;
    };

function localHourKey(time: string): string | null {
  const match = time.match(/^(\d{4}-\d{2}-\d{2}T\d{2})/);
  return match?.[1] ?? null;
}

function currentHourKey(now: number, timeZone: string): string | null {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now);
    const value = (type: string) => parts.find((part) => part.type === type)?.value;
    const year = value("year");
    const month = value("month");
    const day = value("day");
    const hour = value("hour");
    return year && month && day && hour ? `${year}-${month}-${day}T${hour}` : null;
  } catch {
    return null;
  }
}

function activityAdvice(activity: PlannerActivity, profile: HouseholdProfile): string {
  const personalized =
    profile === "general"
      ? ""
      : " Use extra caution for this household profile; this is not a safety guarantee.";
  const advice: Record<PlannerActivity, string> = {
    "morning-walk": "Consider moving your walk to this relatively lower-AQI hour; shorten or move it indoors if conditions worsen.",
    "outdoor-exercise": "Consider an indoor workout if AQI is elevated; this forecast window is relative, not a safe-air guarantee.",
    "school-commute": "If practical, choose a lower-traffic route and check local guidance before leaving.",
    "office-commute": "Consider transit or a lower-traffic route; travel-mode emissions are separate from personal exposure.",
    "outdoor-work": "Consider scheduling flexible outdoor tasks here and follow workplace exposure controls and local guidance.",
    shopping: "Consider combining errands and choosing a lower-traffic route during this relatively lower-AQI period.",
    cycling: "Consider a quieter route and lower-exertion alternative if pollution rises; cycling is not always preferable in polluted air.",
    ventilation: "Consider brief ventilation during a lower outdoor-AQI period; keep windows closed if outdoor air worsens.",
  };
  return `${advice[activity]}${personalized}`;
}

export function getPlannerRecommendation(
  points: ForecastPoint[],
  activity: PlannerActivity,
  profile: HouseholdProfile,
  timeZone: string,
  now = Date.now(),
  stale = false,
  preferredPeriod: PlannerPeriod = "any",
): PlannerResult {
  if (stale) {
    return {
      status: "stale",
      future: [],
      windows: [],
      message: "Forecast data may be stale. Refresh the city reading before planning from these values.",
    };
  }

  const currentKey = currentHourKey(now, timeZone);
  if (!currentKey) {
    return {
      status: "unavailable",
      future: [],
      windows: [],
      message: "The selected city's timezone is unavailable, so local forecast hours cannot be compared.",
    };
  }

  const future = points
    .filter((point) => point.aqi !== null && Number.isFinite(point.aqi) && point.aqi >= 0)
    .filter((point) => {
      const key = localHourKey(point.time);
      return key !== null && key > currentKey;
    })
    .sort((a, b) => a.time.localeCompare(b.time));
  if (!future.length) {
    return {
      status: "unavailable",
      future: [],
      windows: [],
      message: "No future hourly AQI forecast is available for this city.",
    };
  }

  const maximumAqi = profile === "general" || profile === "outdoor-worker" ? 100 : 50;
  const minimumAqi = Math.min(...future.map((point) => point.aqi!));
  const relativeBand = Math.max(15, Math.round(minimumAqi * 0.15));
  const classified = future.map((point) => ({
    ...point,
    category: getAqiLabel(classifyAqi(point.aqi)),
    recommended: point.aqi! <= maximumAqi && point.aqi! <= minimumAqi + relativeBand,
  }));
  const allWindows = classified.filter((point) => point.recommended);
  const inPreferredPeriod = allWindows.filter((point) => {
    if (preferredPeriod === "any") return true;
    const hour = Number(point.time.slice(11, 13));
    if (!Number.isFinite(hour)) return false;
    if (preferredPeriod === "morning") return hour >= 5 && hour < 12;
    if (preferredPeriod === "afternoon") return hour >= 12 && hour < 17;
    return hour >= 17 || hour < 5;
  });
  const preferredWindowAvailable =
    preferredPeriod === "any" || inPreferredPeriod.length > 0;
  const windows = preferredWindowAvailable ? inPreferredPeriod : allWindows;

  if (!windows.length) {
    return {
      status: "no-lower-window",
      future: classified,
      windows: [],
      message: `No lower-pollution window meets the cautious planning threshold for this profile (AQI ${maximumAqi} or lower). Consider an indoor alternative and consult local air-quality guidance.`,
    };
  }

  const firstWindow = windows[0];
  return {
    status: "ready",
    future: classified,
    windows,
    message: `${preferredPeriod !== "any" && !preferredWindowAvailable ? `No suggested window falls in the selected ${preferredPeriod}; showing the lowest qualifying forecast window instead. ` : ""}${activityAdvice(activity, profile)} Forecast AQI is ${firstWindow.aqi} (${firstWindow.category}) at the first suggested time.`,
  };
}

export function buildDecisionPlans(
  result: PlannerResult,
  activity: PlannerActivity,
  profile: HouseholdProfile,
  currentAqi: number | null,
): DecisionPlan[] {
  const lowerWindow = result.status === "ready" ? result.windows[0] : null;
  const nextWindow =
    result.status === "ready" ? result.windows[1] ?? null : null;
  const evidence = (point: ForecastPoint | null) =>
    point
      ? `Modeled US AQI ${point.aqi} (${getAqiLabel(classifyAqi(point.aqi))}) at ${point.time}.`
      : currentAqi === null
        ? "No current AQI or qualifying future window is available."
        : `Current modeled US AQI ${currentAqi} (${getAqiLabel(classifyAqi(currentAqi))}); no qualifying future window is available.`;
  const precaution =
    profile === "general"
      ? "Recheck current local guidance before leaving; forecasts can change."
      : `${HOUSEHOLD_PROFILES.find((item) => item.id === profile)?.label ?? "Selected"} profile: use additional caution and follow personal or clinician guidance.`;

  const planA: DecisionPlan = lowerWindow
    ? {
        tier: "A",
        title: "Preferred forecast window",
        action: activityAdvice(activity, profile),
        reason: "This is a relatively lower forecast period that also meets this profile's cautious AQI planning threshold.",
        evidence: evidence(lowerWindow),
        assumption: "A lower modeled AQI is not a guarantee of safe air or a measure of personal exposure.",
        time: lowerWindow.time,
      }
    : {
        tier: "A",
        title: "Adapt the activity",
        action: "Move vigorous or flexible outdoor activity indoors; if travel is essential, shorten time outdoors and choose a lower-traffic route where practical.",
        reason: result.status === "no-lower-window"
          ? result.message
          : "A current usable future forecast window is not available.",
        evidence: evidence(null),
        assumption: "No activity window is represented as safe; use current official local guidance.",
        time: null,
      };

  const planB: DecisionPlan = nextWindow
    ? {
        tier: "B",
        title: "Alternative activity time",
        action: `If Plan A is not practical, consider the next qualifying lower window at ${nextWindow.time}.`,
        reason: "A second qualifying forecast hour offers a timing alternative.",
        evidence: evidence(nextWindow),
        assumption: "Forecast conditions are modeled and may change before the activity.",
        time: nextWindow.time,
      }
    : {
        tier: "B",
        title: "Change the route or mode",
        action: activity === "school-commute" || activity === "office-commute" || activity === "shopping"
          ? "Combine errands if practical, use transit where available, and choose a route away from busy roads."
          : "Choose a lower-exertion indoor alternative or postpone the flexible activity until conditions can be rechecked.",
        reason: "No second qualifying forecast window is available for this plan.",
        evidence: evidence(lowerWindow),
        assumption: "Transit availability, route exposure, and individual needs vary; no exposure reduction is quantified.",
        time: null,
      };

  const planC: DecisionPlan = {
    tier: "C",
    title: "Precautionary fallback",
    action: "Keep the activity indoors or defer it if flexible. For essential outdoor tasks, follow workplace or local public-health precautions and recheck the latest reading.",
    reason: "Use this option if AQI rises, data becomes stale, or the preferred alternatives are not feasible.",
    evidence: evidence(lowerWindow),
    assumption: precaution,
    time: null,
  };

  return [planA, planB, planC];
}
