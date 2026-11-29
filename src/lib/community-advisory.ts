import { classifyAqi, getAqiLabel } from "./domain";

export function buildCommunityAdvisory({
  city,
  aqi,
  timestamp,
  source,
  stale = false,
  url,
}: {
  city: string;
  aqi: number | null;
  timestamp: string | null;
  source: string;
  stale?: boolean;
  url?: string;
}): string {
  const currentAqi = stale ? null : aqi;
  const category = getAqiLabel(classifyAqi(currentAqi));
  const precaution =
    stale
      ? "The latest source data may be stale; verify a current local reading before planning outdoor activity."
      : currentAqi === null
        ? "No current AQI is available; check an official local air-quality source before planning outdoor activity."
        : currentAqi > 100
        ? "Consider limiting strenuous outdoor activity, choosing an indoor option, and checking local public-health guidance."
        : currentAqi > 50
          ? "Conditions can change; consider a lower-traffic route and check local guidance before longer outdoor activity."
          : "Conditions are currently in the good AQI range; keep checking local updates as air quality can change.";

  return [
    `AIRWISE AI air-quality advisory · ${city}`,
    `US AQI: ${currentAqi ?? "unavailable"} · ${category}`,
    `Source: ${source}${timestamp ? ` · source time ${timestamp}` : ""}`,
    precaution,
    "Sustainable choice: combine errands or use public transit when practical. Transport CO₂e is not a measure of local AQI.",
    "Informational community guidance, not an official emergency alert or medical advice.",
    ...(url ? [url] : []),
  ].join("\n");
}
