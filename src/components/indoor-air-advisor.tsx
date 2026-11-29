"use client";

import React from "react";
import { getIndoorGuidance, INDOOR_CONDITIONS, INDOOR_ROOMS, type IndoorCondition, type IndoorRoom } from "@/lib/indoor-guidance";
import { calculateCadr, type CadrUnitSystem } from "@/lib/cadr";

export default function IndoorAirAdvisor({ outdoorAqi }: { outdoorAqi: number | null }) {
  const [room, setRoom] = React.useState<IndoorRoom>("bedroom");
  const [conditions, setConditions] = React.useState<IndoorCondition[]>([]);
  const [units, setUnits] = React.useState<CadrUnitSystem>("metric");
  const [area, setArea] = React.useState("20");
  const [ceilingHeight, setCeilingHeight] = React.useState("2.7");
  const [airChanges, setAirChanges] = React.useState("5");
  const recommendations = getIndoorGuidance(room, conditions, outdoorAqi);
  const cadr = React.useMemo(() => {
    try {
      return {
        estimate: calculateCadr(Number(area), Number(ceilingHeight), Number(airChanges), units),
        error: "",
      };
    } catch (error) {
      return {
        estimate: null,
        error: error instanceof Error ? error.message : "Enter valid room dimensions.",
      };
    }
  }, [airChanges, area, ceilingHeight, units]);

  const changeUnits = (nextUnits: CadrUnitSystem) => {
    if (nextUnits === units) return;
    const areaValue = Number(area);
    const heightValue = Number(ceilingHeight);
    if (Number.isFinite(areaValue) && areaValue > 0) {
      setArea(String(Number((units === "metric" ? areaValue / 0.09290304 : areaValue * 0.09290304).toFixed(1))));
    }
    if (Number.isFinite(heightValue) && heightValue > 0) {
      setCeilingHeight(String(Number((units === "metric" ? heightValue / 0.3048 : heightValue * 0.3048).toFixed(2))));
    }
    setUnits(nextUnits);
  };

  const toggleCondition = (condition: IndoorCondition) => {
    setConditions((current) =>
      current.includes(condition)
        ? current.filter((value) => value !== condition)
        : [...current, condition],
    );
  };

  return (
    <div className="indoor-advisor">
      <div className="indoor-advisor-heading">
        <div>
          <span className="card-kicker">ROOM-BY-ROOM GUIDANCE</span>
          <h3>What would help in your space?</h3>
          <p>Advice only—not an indoor air monitor. No indoor readings are collected.</p>
        </div>
        <label>
          <span className="sr-only">Choose a room</span>
          <select value={room} onChange={(event) => setRoom(event.target.value as IndoorRoom)}>
            {INDOOR_ROOMS.map((option) => (
              <option key={option.id} value={option.id}>{option.label}</option>
            ))}
          </select>
        </label>
      </div>
      <fieldset className="indoor-condition-list">
        <legend>Select any conditions that apply</legend>
        {INDOOR_CONDITIONS.map((condition) => (
          <label key={condition.id}>
            <input
              type="checkbox"
              checked={conditions.includes(condition.id)}
              onChange={() => toggleCondition(condition.id)}
            />
            <span>{condition.label}</span>
          </label>
        ))}
      </fieldset>
      {recommendations.length ? (
        <ul className="indoor-recommendation-list">
          {recommendations.map((recommendation) => (
            <li key={`${recommendation.priority}-${recommendation.title}`}>
              <span className="indoor-priority">{recommendation.priority.replace("-", " ")}</span>
              <strong>{recommendation.title}</strong>
              <p>{recommendation.detail}</p>
              <small>Why: {recommendation.why}</small>
            </li>
          ))}
        </ul>
      ) : (
        <p className="indoor-advisor-empty" role="status">Choose a condition to see practical steps for this room.</p>
      )}
      <section className="cadr-calculator" aria-labelledby="cadr-title">
        <div className="cadr-heading">
          <div>
            <span className="card-kicker">ROOM-SIZED FILTRATION</span>
            <h4 id="cadr-title">Estimate purifier CADR</h4>
            <p>CADR estimate = room volume × target air changes per hour.</p>
          </div>
          <label className="cadr-unit-select">
            <span className="sr-only">Measurement units</span>
            <select value={units} onChange={(event) => changeUnits(event.target.value as CadrUnitSystem)}>
              <option value="metric">Metric</option>
              <option value="imperial">Imperial</option>
            </select>
          </label>
        </div>
        <div className="cadr-content">
          <div className="cadr-inputs">
            <label htmlFor="cadr-area">Room floor area ({units === "metric" ? "m²" : "ft²"})</label>
            <input id="cadr-area" type="number" min="0.1" max={units === "metric" ? 1000 : 10764} step="any" value={area} onChange={(event) => setArea(event.target.value)} />
            <label htmlFor="cadr-ceiling">Ceiling height ({units === "metric" ? "m" : "ft"})</label>
            <input id="cadr-ceiling" type="number" min="0.1" max={units === "metric" ? 10 : 32.8} step="any" value={ceilingHeight} onChange={(event) => setCeilingHeight(event.target.value)} />
            <label htmlFor="cadr-ach">Target air changes per hour (ACH)</label>
            <input id="cadr-ach" type="number" min="1" max="12" step="0.5" value={airChanges} onChange={(event) => setAirChanges(event.target.value)} />
          </div>
          <div className="cadr-room-visual" role="img" aria-label={cadr.estimate ? `Schematic room sizing visualization. Estimated room volume ${cadr.estimate.roomVolumeM3.toFixed(1)} cubic meters and required CADR ${cadr.estimate.cadrM3PerHour.toFixed(0)} cubic meters per hour.` : "Room sizing visualization unavailable until dimensions are valid."}>
            <svg viewBox="0 0 220 132" aria-hidden="true">
              <path d="M28 34 110 12l82 22v74l-82 14-82-14Z" fill="#132521" stroke="#47745e" strokeWidth="2" />
              <path d="m28 34 82 24 82-24M110 58v52M48 42v52m124-52v52" fill="none" stroke="#294a3b" strokeWidth="1.5" />
              <rect x="83" y="70" width="32" height="27" rx="5" fill="#25563f" stroke="#76d4a0" />
              <path d="M89 78h20m-20 6h20m-20 6h20" stroke="#b4f0cb" strokeWidth="2" />
              <path d="M75 64c-10-6-10-13 0-19m49 19c10-6 10-13 0-19m-24-4c-6-6-6-12 0-18" fill="none" stroke="#64d9ae" strokeWidth="2" strokeLinecap="round" />
              <text x="110" y="128" fill="#b9cbbf" fontSize="9" textAnchor="middle">{cadr.estimate ? `${cadr.estimate.roomVolumeM3.toFixed(1)} m³ room volume` : "Enter valid dimensions"}</text>
            </svg>
          </div>
        </div>
        {cadr.estimate ? (
          <div className="cadr-result" aria-live="polite">
            <div><span>Estimated room volume</span><strong>{cadr.estimate.roomVolumeM3.toFixed(1)} m³</strong></div>
            <div><span>Target airflow</span><strong>{cadr.estimate.cadrM3PerHour.toFixed(0)} m³/h</strong></div>
            <div><span>Equivalent airflow</span><strong>{cadr.estimate.cadrCfm.toFixed(0)} CFM</strong></div>
          </div>
        ) : (
          <p className="cadr-error" role="alert">{cadr.error}</p>
        )}
        <p className="cadr-disclaimer">
          Engineering estimate only. Uses one room, uniform ceiling height, and the selected ACH target; not a guarantee of indoor air quality. Check the manufacturer&apos;s certified CADR and operating conditions.
        </p>
      </section>
    </div>
  );
}
