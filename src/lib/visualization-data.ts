import {
  calculateEmissions,
  classifyAqi,
  COMMUTE_MODES,
  getAqiLabel,
  type CommuteMode,
} from "./domain";

export type ForecastInput = {
  time: string;
  aqi: number | null;
};

export type ForecastPlotPoint = ForecastInput & {
  category: string;
  relativeLevel: "lower" | "typical" | "higher" | "unavailable";
  isCurrent: boolean;
};

export function buildAqiForecastSeries(
  hourly: ForecastInput[],
  currentTime: string | null,
): {
  points: ForecastPlotPoint[];
  minimum: number | null;
  maximum: number | null;
  lowerCutoff: number | null;
  higherCutoff: number | null;
} {
  const currentHour = currentTime?.slice(0, 13);
  const matchingIndex = currentHour
    ? hourly.findIndex((point) => point.time.slice(0, 13) >= currentHour)
    : 0;
  const startIndex = matchingIndex >= 0 ? matchingIndex : 0;
  const points = hourly.slice(startIndex, startIndex + 24).map((point) => {
    const validAqi =
      typeof point.aqi === "number" &&
      Number.isFinite(point.aqi) &&
      point.aqi >= 0;
    const aqi = validAqi ? point.aqi : null;
    return {
      ...point,
      aqi,
      category: getAqiLabel(classifyAqi(aqi)),
      relativeLevel: "unavailable" as const,
      isCurrent:
        currentHour !== undefined &&
        point.time.slice(0, 13) === currentHour,
    };
  });
  const values = points
    .map(({ aqi }) => aqi)
    .filter((value): value is number => value !== null && Number.isFinite(value) && value >= 0);
  const sorted = [...values].sort((a, b) => a - b);
  const lowerCutoff = sorted.length ? sorted[Math.floor((sorted.length - 1) * 0.25)] : null;
  const higherCutoff = sorted.length ? sorted[Math.ceil((sorted.length - 1) * 0.75)] : null;

  return {
    points: points.map((point) => ({
      ...point,
      relativeLevel:
        point.aqi === null ||
        lowerCutoff === null ||
        higherCutoff === null
          ? "unavailable"
          : sorted.length < 2 || lowerCutoff === higherCutoff
            ? "typical"
          : point.aqi <= lowerCutoff
            ? "lower"
            : point.aqi >= higherCutoff
              ? "higher"
              : "typical",
    })),
    minimum: values.length ? Math.min(...values) : null,
    maximum: values.length ? Math.max(...values) : null,
    lowerCutoff,
    higherCutoff,
  };
}

export type PollutantInput = {
  pm25: number | null;
  pm10: number | null;
  co: number | null;
  no2: number | null;
  so2: number | null;
  o3: number | null;
};

export const POLLUTANT_DETAILS: {
  key: keyof PollutantInput;
  label: string;
  explanation: string;
}[] = [
  { key: "pm25", label: "PM2.5", explanation: "Fine particles that can reach deep into the lungs." },
  { key: "pm10", label: "PM10", explanation: "Inhalable particles from dust and other sources." },
  { key: "co", label: "Carbon monoxide", explanation: "Combustion-related gas; modeled concentration only." },
  { key: "no2", label: "Nitrogen dioxide", explanation: "Combustion-related gas, often associated with traffic." },
  { key: "so2", label: "Sulfur dioxide", explanation: "Gas commonly associated with fuel combustion." },
  { key: "o3", label: "Ozone", explanation: "Ground-level ozone, which can vary through the day." },
];

function getPollutantDisplayMaximum(value: number | null): number | null {
  if (value === null || !Number.isFinite(value) || value < 0) return null;
  if (value === 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const normalized = value / magnitude;
  const step = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return step * magnitude;
}

export function buildPollutantSeries(values: PollutantInput) {
  return POLLUTANT_DETAILS.map((detail) => {
    const value = values[detail.key];
    const concentration =
      typeof value === "number" && Number.isFinite(value) && value >= 0
        ? value
        : null;
    const displayMaximum = getPollutantDisplayMaximum(concentration);
    return {
      ...detail,
      value: concentration,
      unit: "µg/m³",
      displayMaximum,
      displayPercent:
        concentration !== null && displayMaximum !== null && displayMaximum > 0
          ? Math.min(100, (concentration / displayMaximum) * 100)
          : 0,
    };
  });
}

export function buildTransportChartSeries(distanceKm: number): {
  mode: CommuteMode;
  name: string;
  emissions: number;
}[] {
  return COMMUTE_MODES.map(({ id, label }) => ({
    mode: id,
    name: label,
    emissions: calculateEmissions(distanceKm, id),
  }));
}
