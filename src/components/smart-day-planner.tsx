"use client";

import React from "react";
import { Activity, BrainCircuit, Clock3, Sparkles, Wind } from "lucide-react";
import { z } from "zod";
import { classifyAqi, getAqiLabel } from "@/lib/domain";
import { isValidBriefingAnswer } from "@/lib/briefing-validation";
import AqiForecastChart from "@/components/aqi-forecast-chart";
import {
  buildDecisionPlans,
  getPlannerRecommendation,
  PLANNER_ACTIVITIES,
  type ForecastPoint,
  type HouseholdProfile,
  type PlannerActivity,
  type PlannerPeriod,
} from "@/lib/planner";
import type { LifestylePreferences } from "@/lib/domain";

type Props = {
  city: string;
  timeZone: string | null;
  air: {
    current: { time: string; aqi: number | null; pm25: number | null };
    hourly: ForecastPoint[];
  } | null;
  preferences: LifestylePreferences;
  profile: HouseholdProfile;
  stale: boolean;
  loading: boolean;
  error: string;
  reducedMotion: boolean;
};

const briefingResponseSchema = z.object({
  answer: z.string().trim().min(1).max(4000).optional(),
  error: z.string().optional(),
});

function formatForecastHour(value: string): string {
  const hour = Number(value.slice(11, 13));
  if (!Number.isFinite(hour)) return value;
  return `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`;
}

function getRuleBasedBriefing({
  city,
  aqi,
  pm25,
  plannerMessage,
  stale,
}: {
  city: string;
  aqi: number | null;
  pm25: number | null;
  plannerMessage: string;
  stale: boolean;
}): string {
  const airSummary =
    aqi === null
      ? `No current AQI is available for ${city}.`
      : `${city} has an Open-Meteo modeled current AQI of ${aqi} (${getAqiLabel(
          classifyAqi(aqi),
        )})${pm25 === null ? "" : ` and PM2.5 ${pm25} µg/m³`}.`;
  const freshness = stale
    ? " The source timestamp may be stale; refresh before relying on it."
    : " These are modeled estimates, not personal exposure measurements.";
  return `Today: ${airSummary}${freshness}\nPlan: ${plannerMessage}\nAt home: reduce smoke sources, use a vented kitchen hood where available, and ventilate briefly only when outdoor air is relatively cleaner.\nChoices: use transit or combine trips when practical; estimated CO₂e is separate from local AQI and personal exposure.`;
}

export default function SmartDayPlanner({
  city,
  timeZone,
  air,
  preferences,
  profile,
  stale,
  loading,
  error,
  reducedMotion,
}: Props) {
  const [activity, setActivity] = React.useState<PlannerActivity>("outdoor-exercise");
  const [preferredPeriod, setPreferredPeriod] = React.useState<PlannerPeriod>("any");
  const [now, setNow] = React.useState<number | null>(null);
  const [briefing, setBriefing] = React.useState<{
    key: string;
    text: string;
    source: "gemini" | "fallback";
    reason?: string;
  } | null>(null);
  const [isGenerating, setIsGenerating] = React.useState(false);

  React.useEffect(() => {
    const timer = window.setTimeout(() => setNow(Date.now()), 0);
    return () => window.clearTimeout(timer);
  }, [air?.current.time, timeZone]);

  const forecastHours = React.useMemo(() => air?.hourly ?? [], [air?.hourly]);
  const currentAqi = air?.current.aqi ?? null;
  const planner = React.useMemo(
    () =>
      getPlannerRecommendation(
        forecastHours,
        activity,
        profile,
        timeZone ?? "",
        now ?? 0,
        stale,
        preferredPeriod,
      ),
    [activity, forecastHours, now, preferredPeriod, profile, stale, timeZone],
  );
  const decisionPlans = React.useMemo(
    () => buildDecisionPlans(planner, activity, profile, currentAqi),
    [activity, currentAqi, planner, profile],
  );
  const future = planner.status === "ready" || planner.status === "no-lower-window"
    ? planner.future
    : [];
  const windows = planner.status === "ready" ? planner.windows : [];
  const briefingKey = JSON.stringify({
    city,
    timeZone,
    currentTime: air?.current.time ?? "",
    aqi: air?.current.aqi ?? null,
    pm25: air?.current.pm25 ?? null,
    freshness: stale ? "stale" : planner.status === "unavailable" ? "unavailable" : "fresh",
    profile,
    routine: preferences.routine,
    sensitivity: preferences.sensitivity,
    activity,
    preferredPeriod,
    forecast: future.slice(0, 8),
  });
  const ruleBasedText = getRuleBasedBriefing({
    city,
    aqi: air?.current.aqi ?? null,
    pm25: air?.current.pm25 ?? null,
    plannerMessage: planner.message,
    stale,
  });

  const generateBriefing = async () => {
    if (
      !air ||
      isGenerating ||
      (briefing?.key === briefingKey && briefing.source === "gemini")
    ) return;
    setIsGenerating(true);
    try {
      const forecastFreshness = stale
        ? "stale"
        : planner.status === "unavailable"
          ? "unavailable"
          : "fresh";
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message:
            "Create a concise plain-text daily air briefing with exactly these headings: Today:, Activity timing:, At home:, Practical choice:. Use only supplied measurements and forecast points; never invent numerical values, times, savings, or medical outcomes. Clearly identify forecast values as modeled estimates.",
          context: {
            city,
            aqi: air.current.aqi,
            aqiCategory: getAqiLabel(classifyAqi(air.current.aqi)),
            pm25: air.current.pm25,
            sensitivity: preferences.sensitivity,
            routine: preferences.routine,
            profile,
            forecast: future.slice(0, 8),
            forecastFreshness,
          },
        }),
      });
      const parsed = briefingResponseSchema.safeParse(await response.json());
      if (
        !response.ok ||
        !parsed.success ||
        !parsed.data.answer ||
        !isValidBriefingAnswer(parsed.data.answer, future, air.current)
      ) {
        throw new Error(
          parsed.success
            ? parsed.data.error ?? "The AI briefing is temporarily unavailable."
            : "The AI returned an unreadable briefing.",
        );
      }
      setBriefing({ key: briefingKey, text: parsed.data.answer, source: "gemini" });
    } catch {
      setBriefing({
        key: briefingKey,
        text: ruleBasedText,
        source: "fallback",
        reason: "The AI briefing is unavailable or could not be verified. Rule-based guidance is shown instead.",
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const visibleBriefing = briefing?.key === briefingKey ? briefing : null;

  return (
    <section className="section-block smart-day-section" id="planner">
      <div className="section-heading">
        <div>
          <div className="eyebrow">PREDICT · PERSONALIZE · PROTECT</div>
          <h2>Plan your day around the air</h2>
          <p>Use modeled hourly AQI to compare available activity windows, not to guarantee safe conditions.</p>
        </div>
        <div className="powered-badge"><Activity size={14} /> SMART DAY PLANNER</div>
      </div>

      <div className="smart-day-grid">
        <div className="planner-card">
          <AqiForecastChart
            hourly={air?.hourly ?? []}
            currentTime={air?.current.time ?? null}
            timeZone={timeZone}
            source="Open-Meteo Air Quality API"
            stale={stale}
            loading={loading}
            error={error}
            reducedMotion={reducedMotion}
            title="Plan against the next 24 hours"
          />
          <div className="planner-controls">
            <label htmlFor="planner-activity">Plan an activity</label>
            <select
              id="planner-activity"
              value={activity}
              onChange={(event) => setActivity(event.target.value as PlannerActivity)}
            >
              {PLANNER_ACTIVITIES.map((option) => (
                <option key={option.id} value={option.id}>{option.label}</option>
              ))}
            </select>
            <label htmlFor="planner-period">Preferred time</label>
            <select
              id="planner-period"
              value={preferredPeriod}
              onChange={(event) => setPreferredPeriod(event.target.value as PlannerPeriod)}
            >
              <option value="any">Any forecast time</option>
              <option value="morning">Morning · 5 AM–12 PM</option>
              <option value="afternoon">Afternoon · 12–5 PM</option>
              <option value="evening">Evening · 5 PM–5 AM</option>
            </select>
          </div>
          <div className="planner-time-marker">
            <Clock3 size={15} />
            <span>Current model hour: {air ? formatForecastHour(air.current.time) : "Unavailable"} · {timeZone ?? "city timezone unavailable"}</span>
          </div>
          {future.length ? (
            <ol className="planner-timeline" aria-label="Future hourly modeled AQI">
              {future.slice(0, 8).map((point) => (
                <li className={point.recommended ? "planner-hour is-recommended" : "planner-hour"} key={point.time}>
                  <time>{formatForecastHour(point.time)}</time>
                  <strong>AQI {point.aqi}</strong>
                  <span>{point.category}</span>
                  {point.recommended && <span className="planner-window-label">Lower window</span>}
                </li>
              ))}
            </ol>
          ) : (
            <div className="planner-empty" role="status">{now === null ? "Preparing city-local forecast…" : planner.message}</div>
          )}
          {windows.length > 0 && (
            <div className="planner-recommendation">
              <Wind size={17} />
              <div>
                <p>{planner.message}</p>
                <div className="planner-aqi-comparison">
                  <span>Current model AQI: {air?.current.aqi ?? "unavailable"}</span>
                  <span aria-hidden="true">→</span>
                  <span>{formatForecastHour(windows[0].time)} forecast AQI: {windows[0].aqi}</span>
                </div>
              </div>
            </div>
          )}
          {(planner.status === "stale" || planner.status === "no-lower-window" || planner.status === "unavailable") && now !== null && (
            <p className="planner-caution" role="status">{planner.message}</p>
          )}
          {now !== null && (
            <div className="decision-plan-list" aria-label="Adaptive activity decision plans">
              <div className="decision-data-availability" role="status">
                <span className={`availability-dot ${air && !stale && future.length ? "is-available" : ""}`} />
                {stale ? "Forecast stale · refresh before acting" : future.length ? `Decision evidence available · ${future.length} future hourly readings` : "Limited evidence · current forecast unavailable"}
              </div>
              {decisionPlans.map((plan) => (
                <article className={`decision-plan-card decision-plan-${plan.tier.toLowerCase()}`} key={plan.tier}>
                  <div className="decision-plan-heading">
                    <span>PLAN {plan.tier}</span>
                    <strong>{plan.title}</strong>
                  </div>
                  <p>{plan.action}</p>
                  <details>
                    <summary>Why this decision?</summary>
                    <dl>
                      <dt>Reason</dt>
                      <dd>{plan.reason}</dd>
                      <dt>Supporting data</dt>
                      <dd>{plan.evidence}</dd>
                      {plan.time && (
                        <>
                          <dt>Forecast timestamp</dt>
                          <dd>{plan.time} · {timeZone ?? "city timezone unavailable"}</dd>
                        </>
                      )}
                      <dt>Assumption and limitation</dt>
                      <dd>{plan.assumption} Forecasts are modeled and may differ from conditions at your location.</dd>
                    </dl>
                  </details>
                </article>
              ))}
            </div>
          )}
          <p className="planner-footnote">
            Open-Meteo hourly forecast · {air ? `model timestamp ${air.current.time} (${timeZone ?? "timezone unavailable"})` : "forecast unavailable"}.
            {" "}Forecast AQI is modeled, not a sensor measurement; conditions and individual exposure vary.
          </p>
        </div>

        <aside className="briefing-card" aria-labelledby="briefing-title">
          <div className="briefing-icon"><BrainCircuit size={20} /></div>
          <span className="card-kicker">PERSONALIZED DAILY AIR BRIEFING</span>
          <h3 id="briefing-title">Your next best move, in context.</h3>
          <p className="briefing-intro">
            {city} · {profile.replace("-", " ")} · {preferences.routine} routine
          </p>
          {visibleBriefing ? (
            <div className="briefing-result" aria-live="polite">
              <span className={visibleBriefing.source === "gemini" ? "briefing-source" : "briefing-source is-fallback"}>
                {visibleBriefing.source === "gemini" ? <Sparkles size={13} /> : <Wind size={13} />}
                {visibleBriefing.source === "gemini" ? "Gemini briefing" : "Rule-based fallback · AI unavailable"}
              </span>
              {visibleBriefing.reason && <p className="briefing-fallback-note">{visibleBriefing.reason}</p>}
              <p className="briefing-text">{visibleBriefing.text}</p>
            </div>
          ) : (
            <p className="briefing-empty">Generate an on-demand briefing using the available city reading, forecast, routine, and household profile.</p>
          )}
          <button
            className="button button-primary briefing-button"
            type="button"
            onClick={() => void generateBriefing()}
            disabled={!air || isGenerating || visibleBriefing?.source === "gemini"}
          >
            {isGenerating
              ? "Generating briefing…"
              : visibleBriefing?.source === "fallback"
                ? "Retry AI briefing"
                : visibleBriefing
                  ? "Briefing up to date"
                  : "Generate my air briefing"}
            <Sparkles size={15} />
          </button>
          <p className="briefing-disclaimer">General planning guidance only. Not medical advice or a guarantee of safe air.</p>
        </aside>
      </div>
    </section>
  );
}
