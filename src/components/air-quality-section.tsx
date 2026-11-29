"use client";

import {
  Activity,
  ArrowRight,
  CircleAlert,
  MapPin,
  Search,
  ShieldCheck,
  Wind,
} from "lucide-react";
import {
  classifyAqi,
  getAqiLabel,
} from "@/lib/domain";
import type { AirData } from "@/lib/air-quality-data";
import { formatNumber } from "@/lib/format-number";
import AqiForecastChart from "@/components/aqi-forecast-chart";
import CommunityAdvisory from "@/components/community-advisory";
import PollutantDashboard from "@/components/pollutant-dashboard";

type AirQualitySectionProps = {
  air: AirData | null;
  cityInput: string;
  isLoadingAir: boolean;
  airError: string;
  airIsStale: boolean;
  reducedMotion: boolean;
  onCityInputChange: (city: string) => void;
  onSearch: (city: string) => void;
};

export default function AirQualitySection({
  air,
  cityInput,
  isLoadingAir,
  airError,
  airIsStale,
  reducedMotion,
  onCityInputChange,
  onSearch,
}: AirQualitySectionProps) {
  const aqi = air?.current.aqi ?? null;
  const aqiLevel = classifyAqi(aqi);

  return (
    <section className="section-block" id="air">
      <div className="section-heading">
        <div>
          <div className="eyebrow">THE AIR AROUND YOU</div>
          <h2>Today, at a glance</h2>
          <p>Real-time readings to help you make a more informed day.</p>
        </div>
        <div className={`live-badge ${isLoadingAir ? "is-loading" : airError ? "is-error" : airIsStale ? "is-stale" : ""}`}>
          <span className="live-dot" /> {isLoadingAir ? "Updating" : airError ? "Live data unavailable" : airIsStale ? "Stale · recheck source" : "Live · Open-Meteo"}
        </div>
      </div>

      <div className="air-toolbar">
        <div className="location-label">
          <MapPin size={16} />
          {air
            ? `${air.location.name}${air.location.region ? `, ${air.location.region}` : ""}${air.location.country ? `, ${air.location.country}` : ""}`
            : "Find your city"}
        </div>
        <form
          className="city-search"
          onSubmit={(event) => {
            event.preventDefault();
            if (cityInput.trim()) onSearch(cityInput.trim());
          }}
        >
          <label className="sr-only" htmlFor="city-search">Search a city</label>
          <Search size={16} aria-hidden="true" />
          <input
            id="city-search"
            maxLength={100}
            onChange={(event) => onCityInputChange(event.target.value)}
            placeholder="Search any city"
            value={cityInput}
          />
          <button type="submit" disabled={isLoadingAir} aria-label="Search city">
            {isLoadingAir ? <span className="mini-spinner" /> : <ArrowRight size={16} />}
          </button>
        </form>
      </div>

      {airError && (
        <div className="inline-alert" role="alert">
          <CircleAlert size={17} /> <span>{airError}</span>
          <button type="button" onClick={() => onSearch(cityInput)}>Retry</button>
        </div>
      )}

      <div className="air-grid">
        <article className={`aqi-card level-${aqiLevel}`}>
          <div className="aqi-card-top">
            <span className="card-kicker"><Activity size={15} /> US AIR QUALITY INDEX</span>
            <span className="aqi-icon"><Wind size={19} /></span>
          </div>
          <div className="aqi-value">{isLoadingAir && !air ? <span className="value-skeleton" /> : formatNumber(aqi, 0)}</div>
          <div className="aqi-label">{getAqiLabel(aqiLevel)}</div>
          <div className="aqi-scale"><span>Good</span><span>Moderate</span><span>High</span></div>
          <div className="aqi-meter"><span style={{ width: aqi === null ? "0%" : `${Math.min(100, Math.max(4, (aqi / 300) * 100))}%` }} /></div>
          <div className="aqi-note">
            {aqi === null ? "Waiting for a verified live reading" : airIsStale ? "Observation may be outdated; recheck official local alerts" : aqi <= 50 ? "A good moment to enjoy the outdoors" : aqi <= 100 ? "Most people can continue usual activities" : "Check the guidance below before outdoor activity"}
          </div>
        </article>

        <AqiForecastChart
          hourly={air?.hourly ?? []}
          currentTime={air?.current.time ?? null}
          timeZone={air?.location.timezone ?? null}
          source={air?.source ?? "Open-Meteo Air Quality API"}
          stale={airIsStale}
          loading={isLoadingAir}
          error={airError}
          reducedMotion={reducedMotion}
          title="Air quality trend · next 24 hours"
        />
      </div>

      <PollutantDashboard values={{
        pm25: air?.current.pm25 ?? null,
        pm10: air?.current.pm10 ?? null,
        co: air?.current.co ?? null,
        no2: air?.current.no2 ?? null,
        so2: air?.current.so2 ?? null,
        o3: air?.current.o3 ?? null,
      }} />
      <div className="data-footnote" role="status" aria-live="polite">
        <ShieldCheck size={14} />
        <span>{air ? `Open-Meteo model · source time ${air.current.time} (${air.location.timezone ?? "city timezone unavailable"})${airIsStale ? " · stale data" : " · current data"}. Modeled estimate, not a local sensor; AQI is the US scale.` : "Pollutant readings and timestamps appear when a live source responds."}</span>
        <span>Indicative information, not medical advice.</span>
      </div>
      <CommunityAdvisory
        city={air?.location.name ?? cityInput}
        aqi={air?.current.aqi ?? null}
        timestamp={air?.current.time ?? null}
        source={air?.source ?? "Open-Meteo (reading unavailable)"}
        stale={airIsStale}
      />
    </section>
  );
}
