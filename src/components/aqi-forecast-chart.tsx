"use client";

import React from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { buildAqiForecastSeries, type ForecastInput } from "../lib/visualization-data";

function formatCityHour(value: string): string {
  const hour = Number(value.slice(11, 13));
  if (!Number.isFinite(hour)) return value;
  return `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`;
}

function ForecastTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload?: { time: string; aqi: number | null; category: string; relativeLevel: string } }[];
}) {
  const point = payload?.[0]?.payload;
  if (!active || !point || point.aqi === null) return null;
  return (
    <div className="environment-tooltip">
      <strong>{formatCityHour(point.time)}</strong>
      <span>{point.time}</span>
      <span>US AQI {point.aqi} · {point.category}</span>
      {point.relativeLevel === "lower" && <span>Relatively lower within this forecast</span>}
      {point.relativeLevel === "higher" && <span>Relatively higher within this forecast</span>}
    </div>
  );
}

export default function AqiForecastChart({
  hourly,
  currentTime,
  timeZone,
  source,
  stale,
  loading,
  error,
  reducedMotion,
  title = "24-hour AQI outlook",
}: {
  hourly: ForecastInput[];
  currentTime: string | null;
  timeZone: string | null;
  source: string;
  stale: boolean;
  loading: boolean;
  error: string;
  reducedMotion: boolean;
  title?: string;
}) {
  const { points, minimum, maximum } = buildAqiForecastSeries(hourly, currentTime);
  const hasData = points.some((point) => point.aqi !== null);
  const currentPoint = points.find((point) => point.isCurrent);
  const highlightedPoints = points.filter(
    (point): point is typeof point & { aqi: number } =>
      point.aqi !== null &&
      (point.relativeLevel === "lower" || point.relativeLevel === "higher"),
  );

  return (
    <article className="chart-card forecast-visual-card" aria-labelledby={`forecast-title-${title.replace(/\W+/g, "-")}`}>
      <div className="forecast-visual-heading">
        <div>
          <span className="card-kicker">OPEN-METEO · MODELED US AQI</span>
          <h3 id={`forecast-title-${title.replace(/\W+/g, "-")}`}>{title}</h3>
        </div>
        <span className={`forecast-freshness ${stale ? "is-stale" : ""}`}>
          {loading && !hasData ? "Loading" : error && !hasData ? "Unavailable" : stale ? "Stale · verify" : "Forecast"}
        </span>
      </div>
      {hasData ? (
        <>
          <div className="forecast-range" aria-label="Forecast AQI range">
            <span>Min <strong>{minimum}</strong></span>
            <span>Max <strong>{maximum}</strong></span>
            <span>{timeZone ?? "City timezone unavailable"}</span>
          </div>
          <div className="forecast-chart" role="group" aria-label={`24-hour modeled US AQI forecast for ${timeZone ?? "selected city timezone"}`}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart accessibilityLayer data={points} margin={{ top: 14, right: 12, left: -18, bottom: 3 }}>
                <defs>
                  <linearGradient id="forecastAqiFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#52d4a0" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="#52d4a0" stopOpacity={0.015} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#253a38" strokeDasharray="3 5" vertical={false} />
                <XAxis
                  dataKey="time"
                  tickFormatter={formatCityHour}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={30}
                  tick={{ fill: "#91a59a", fontSize: 10 }}
                />
                <YAxis
                  type="number"
                  domain={[0, (dataMax: number) => Math.max(50, Math.ceil(dataMax / 50) * 50)]}
                  tickLine={false}
                  axisLine={false}
                  width={38}
                  tick={{ fill: "#91a59a", fontSize: 10 }}
                  label={{ value: "US AQI", angle: -90, position: "insideLeft", fill: "#91a59a", fontSize: 9 }}
                />
                <Tooltip content={<ForecastTooltip />} />
                {currentPoint && (
                  <ReferenceLine x={currentPoint.time} stroke="#e4f0e5" strokeDasharray="4 4" label={{ value: "Now", fill: "#e4f0e5", fontSize: 9, position: "insideTopRight" }} />
                )}
                <Area
                  type="monotone"
                  dataKey="aqi"
                  name="US AQI"
                  stroke="#62d9aa"
                  strokeWidth={2.5}
                  fill="url(#forecastAqiFill)"
                  connectNulls={false}
                  activeDot={{ r: 5, fill: "#d8ffea", stroke: "#2ebc88", strokeWidth: 2 }}
                  dot={{ r: 2.5, fill: "#77dcb2", stroke: "#14231e", strokeWidth: 1 }}
                  isAnimationActive={!reducedMotion}
                  animationDuration={450}
                  animationEasing="ease-out"
                />
                {highlightedPoints.map((point) => (
                  <ReferenceDot
                    key={point.time}
                    x={point.time}
                    y={point.aqi}
                    r={4}
                    fill={point.relativeLevel === "lower" ? "#68e0ad" : "#f0a36d"}
                    stroke="#152320"
                    strokeWidth={2}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="forecast-legend" aria-label="Forecast highlights">
            <span><i className="forecast-legend-low" /> Relatively lower window</span>
            <span><i className="forecast-legend-high" /> Relatively higher period</span>
          </div>
          <p className="chart-accessible-summary">
            {points.filter((point) => point.aqi !== null).map((point) =>
              `${point.time} ${timeZone ?? ""}: AQI ${point.aqi}, ${point.category}${point.relativeLevel === "lower" ? ", relatively lower" : point.relativeLevel === "higher" ? ", relatively higher" : ""}`,
            ).join(". ")}
          </p>
        </>
      ) : (
        <div className="chart-empty" role={error ? "alert" : "status"}>
          {loading ? "Loading verified hourly forecast…" : error || "Hourly forecast is unavailable for this city."}
        </div>
      )}
      <div className="chart-footer">
        <span>{source}</span>
        <span>{currentTime ? `Source time ${currentTime}` : "No source timestamp"}</span>
        <span>{stale ? "Data may be stale" : "AQI is modeled, not a sensor reading"}</span>
      </div>
    </article>
  );
}
