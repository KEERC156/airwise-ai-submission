"use client";

import React from "react";
import {
  buildPollutantSeries,
  type PollutantInput,
} from "../lib/visualization-data";

export default function PollutantDashboard({
  values,
}: {
  values: PollutantInput;
}) {
  const pollutants = buildPollutantSeries(values);

  return (
    <section className="pollutant-dashboard" aria-labelledby="pollutant-dashboard-title">
      <div className="pollutant-dashboard-heading">
        <div>
          <span className="card-kicker">CURRENT MODELED CONCENTRATIONS</span>
          <h3 id="pollutant-dashboard-title">Pollutant profile</h3>
        </div>
        <span>µg/m³</span>
      </div>
      <div className="pollutant-indicator-grid">
        {pollutants.map((pollutant) => (
          <article
            className="pollutant-indicator"
            key={pollutant.key}
            tabIndex={0}
            title={`${pollutant.label}: ${pollutant.value === null ? "measurement unavailable" : `${pollutant.value} ${pollutant.unit}`}. ${pollutant.explanation}`}
            aria-label={`${pollutant.label}: ${pollutant.value === null ? "unavailable" : `${pollutant.value} ${pollutant.unit}`}. ${pollutant.explanation}`}
          >
            <div className="pollutant-indicator-top">
              <span>{pollutant.label}</span>
              <strong>{pollutant.value === null ? "Unavailable" : `${pollutant.value} ${pollutant.unit}`}</strong>
            </div>
            <p>{pollutant.explanation}</p>
            {pollutant.value !== null && pollutant.displayMaximum !== null ? (
              <>
                <div className="pollutant-meter" aria-hidden="true">
                  <span style={{ width: `${pollutant.displayPercent}%` }} />
                </div>
                <span className="pollutant-scale">
                  Individual display scale: 0–{pollutant.displayMaximum} {pollutant.unit}
                </span>
              </>
            ) : (
              <span className="pollutant-scale">No verified measurement available</span>
            )}
          </article>
        ))}
      </div>
      <p className="pollutant-caveat">
        Each bar uses its own numeric display scale; lengths are not comparable between pollutants. Concentrations are not percentages of AQI. No cross-pollutant severity ranking is applied.
      </p>
      <ul className="chart-accessible-summary">
        {pollutants.map((pollutant) => (
          <li key={pollutant.key}>
            {pollutant.label}: {pollutant.value === null ? "unavailable" : `${pollutant.value} ${pollutant.unit}`}
          </li>
        ))}
      </ul>
    </section>
  );
}
