"use client";
import {
  ResponsiveContainer,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Bar,
  Cell,
} from "recharts";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BrainCircuit,
  Check,
  ChevronDown,
  CircleAlert,
  Cloud,
  Heart,
  Leaf,
  MapPin,
  Send,
  ShieldCheck,
  Sparkles,
  Sun,
  TrainFront,
  Trash2,
  Wind,
} from "lucide-react";
import React from "react";
import { z } from "zod";
import { airDataSchema, type AirData } from "@/lib/air-quality-data";
import {
  calculateEmissions,
  classifyAqi,
  COMMUTE_MODES,
  compareEmissions,
  getAqiLabel,
  getDailyRecommendations,
  isAirDataStale,
  type CommuteMode,
  type LifestylePreferences,
} from "@/lib/domain";
import {
  HOUSEHOLD_PROFILES,
  type HouseholdProfile,
} from "@/lib/planner";
import SmartDayPlanner from "@/components/smart-day-planner";
import AirQualitySection from "@/components/air-quality-section";
import IndoorAirAdvisor from "@/components/indoor-air-advisor";
import ImpactPassport from "@/components/impact-passport";
import {
  initializePersistence,
  deleteImpactRecord,
  readLocalSnapshot,
  saveActionCompletion,
  saveImpactRecord,
  savePreferences,
  type LocalSnapshot,
  type PersistenceConnection,
} from "@/lib/persistence";
import { buildTransportChartSeries } from "@/lib/visualization-data";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { formatNumber } from "@/lib/format-number";

const assistantResponseSchema = z.object({
  answer: z.string().optional(),
  error: z.string().optional(),
});

const distanceSchema = z.coerce.number().positive().max(500);
type ChatMessage = { role: "user" | "assistant"; text: string };

const defaultSnapshot: LocalSnapshot = {
  preferences: { sensitivity: "general", routine: "commute" },
  completionDate: "",
  completedActionIds: [],
  impactRecords: [],
};

const quickQuestions = [
  "Is it okay to go for a run?",
  "How can I make my commute cleaner?",
  "What can I do about indoor air?",
];

function displayError(error: unknown): string {
  const genericMessage = "Something went wrong. Please try again.";
  if (
    error instanceof Error &&
    error.message &&
    error.message !== genericMessage
  ) {
    return error.message;
  }
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string" &&
    error.message &&
    error.message !== genericMessage
  ) {
    return error.message;
  }
  return "The request failed. Check your connection and try again.";
}

export default function Dashboard() {
  const reducedMotion = usePrefersReducedMotion();
  const [air, setAir] = React.useState<AirData | null>(null);
  const [cityInput, setCityInput] = React.useState("New Delhi");
  const [isLoadingAir, setIsLoadingAir] = React.useState(true);
  const [airError, setAirError] = React.useState("");
  const [snapshot, setSnapshot] = React.useState(defaultSnapshot);
  const [connection, setConnection] = React.useState<PersistenceConnection | null>(null);
  const [persistenceStatus, setPersistenceStatus] = React.useState("Starting guest session…");
  const [persistenceError, setPersistenceError] = React.useState("");
  const [distance, setDistance] = React.useState("5");
  const [selectedMode, setSelectedMode] = React.useState<CommuteMode>("car");
  const [calculatorError, setCalculatorError] = React.useState("");
  const [chatInput, setChatInput] = React.useState("");
  const [chatMessages, setChatMessages] = React.useState<ChatMessage[]>([]);
  const [isChatLoading, setIsChatLoading] = React.useState(false);
  const [assistantError, setAssistantError] = React.useState("");
  const [isSavingImpact, setIsSavingImpact] = React.useState(false);
  const [removingImpactId, setRemovingImpactId] = React.useState<string | null>(null);
  const [householdProfile, setHouseholdProfile] = React.useState<HouseholdProfile>("general");
  const [comparisonMode, setComparisonMode] = React.useState<CommuteMode>("metro");
  const [currentTimestamp, setCurrentTimestamp] = React.useState<number | null>(null);
  const airRequestControllerRef = React.useRef<AbortController | null>(null);

  const preferences = snapshot.preferences;
  const aqi = air?.current.aqi ?? null;
  const aqiLevel = classifyAqi(aqi);
  const airIsStale =
    air && currentTimestamp !== null
      ? isAirDataStale(
          air.current.time,
          currentTimestamp,
          90,
          air.location.timezone ?? undefined,
        )
      : false;
  const recommendations =
    aqi === null || airIsStale
      ? []
      : getDailyRecommendations(aqi, preferences, householdProfile);
  const parsedDistance = distanceSchema.safeParse(distance);
  const validDistance = parsedDistance.success ? parsedDistance.data : null;
  const emissionComparison =
    validDistance === null ? [] : buildTransportChartSeries(validDistance);
  const selectedEmissions =
    validDistance === null
      ? null
      : calculateEmissions(validDistance, selectedMode);
  const carEmissions =
    validDistance === null ? null : calculateEmissions(validDistance, "car");
  const transportComparison =
    validDistance === null
      ? null
      : compareEmissions(validDistance, selectedMode, comparisonMode);
  const savedToday = snapshot.completedActionIds.length;

  const requestAirQuality = React.useCallback(async (city: string, signal?: AbortSignal) => {
    const response = await fetch(
      `/api/air-quality?city=${encodeURIComponent(city)}`,
      { cache: "default", signal },
    );
    const result: unknown = await response.json();
    if (!response.ok) {
      const errorResult = assistantResponseSchema.safeParse(result);
      throw new Error(
        errorResult.success && errorResult.data.error
          ? errorResult.data.error
          : "Could not load live air-quality data.",
      );
    }

    const parsed = airDataSchema.safeParse(result);
    if (!parsed.success) {
      throw new Error("The live air-quality response was incomplete.");
    }
    return parsed.data;
  }, []);

  const loadAirQuality = React.useCallback(async (city: string) => {
    airRequestControllerRef.current?.abort();
    const controller = new AbortController();
    airRequestControllerRef.current = controller;
    setIsLoadingAir(true);
    setAirError("");
    setAir(null);
    try {
      const data = await requestAirQuality(city, controller.signal);
      if (controller.signal.aborted) return;
      setAir(data);
      setCityInput(data.location.name);
    } catch (error) {
      if (controller.signal.aborted) return;
      setAirError(displayError(error));
    } finally {
      if (!controller.signal.aborted) setIsLoadingAir(false);
    }
  }, [requestAirQuality]);

  React.useEffect(() => {
    let active = true;
    const controller = new AbortController();
    airRequestControllerRef.current = controller;
    requestAirQuality("New Delhi", controller.signal)
      .then((data) => {
        if (!active || controller.signal.aborted) return;
        setAir(data);
        setCityInput(data.location.name);
      })
      .catch((error: unknown) => {
        if (active && !controller.signal.aborted) setAirError(displayError(error));
      })
      .finally(() => {
        if (active && !controller.signal.aborted) setIsLoadingAir(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [requestAirQuality]);

  React.useEffect(() => {
    const timer = window.setTimeout(() => setCurrentTimestamp(Date.now()), 0);
    return () => window.clearTimeout(timer);
  }, [air?.current.time]);

  React.useEffect(() => {
    let active = true;
    initializePersistence()
      .then(({ snapshot: loadedSnapshot, connection: loadedConnection }) => {
        if (!active) return;
        setSnapshot(loadedSnapshot);
        setConnection(loadedConnection);
        setPersistenceStatus(
          loadedConnection ? "Synced with your private Supabase account" : "Local-only guest mode",
        );
      })
      .catch((error: unknown) => {
        if (!active) return;
        setPersistenceError(`Supabase sync is unavailable: ${displayError(error)}`);
        try {
          setSnapshot(readLocalSnapshot());
          setPersistenceStatus("Local-only guest mode");
        } catch (localError) {
          setPersistenceStatus(`Guest storage unavailable: ${displayError(localError)}`);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const savedProfile = window.localStorage.getItem("airwise-household-profile");
        const profile = HOUSEHOLD_PROFILES.find(({ id }) => id === savedProfile);
        if (profile) setHouseholdProfile(profile.id);
      } catch {
        setPersistenceError("Household profile storage is unavailable; this selection will last for this visit.");
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const updatePreference = async (nextPreferences: LifestylePreferences) => {
    setSnapshot((current) => ({ ...current, preferences: nextPreferences }));
    setPersistenceError("");
    try {
      const updated = await savePreferences(snapshot, nextPreferences, connection);
      setSnapshot(updated);
    } catch (error) {
      setSnapshot(snapshot);
      setPersistenceStatus(
        connection
          ? "Supabase sync failed — change not saved"
          : "Local save failed — change not saved",
      );
      setPersistenceError(`Preference could not sync: ${displayError(error)}`);
    }
  };

  const toggleAction = async (actionId: string) => {
    const completed = !snapshot.completedActionIds.includes(actionId);
    const completedActionIds = completed
      ? [...new Set([...snapshot.completedActionIds, actionId])]
      : snapshot.completedActionIds.filter((id) => id !== actionId);
    setSnapshot((current) => ({ ...current, completedActionIds }));
    setPersistenceError("");
    try {
      const updated = await saveActionCompletion(
        snapshot,
        actionId,
        completed,
        connection,
      );
      setSnapshot(updated);
    } catch (error) {
      setSnapshot(snapshot);
      setPersistenceStatus(
        connection
          ? "Supabase sync failed — change not saved"
          : "Local save failed — change not saved",
      );
      setPersistenceError(`Action could not sync: ${displayError(error)}`);
    }
  };

  const sendMessage = async (message: string) => {
    const trimmed = message.trim();
    if (!trimmed || isChatLoading) return;
    setChatInput("");
    setAssistantError("");
    setChatMessages((current) => [...current, { role: "user", text: trimmed }]);
    setIsChatLoading(true);
    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          context: {
            city: air?.location.name ?? cityInput,
            aqi,
            aqiCategory: getAqiLabel(aqiLevel),
            pm25: air?.current.pm25 ?? null,
            sensitivity: preferences.sensitivity,
            routine: preferences.routine,
            profile: householdProfile,
          },
        }),
      });
      const result = assistantResponseSchema.safeParse(await response.json());
      if (!result.success) {
        throw new Error("The assistant returned an unexpected response.");
      }
      if (!response.ok || !result.data.answer) {
        throw new Error(result.data.error ?? "The assistant could not answer right now.");
      }
      setChatMessages((current) => [
        ...current,
        { role: "assistant", text: result.data.answer! },
      ]);
    } catch (error) {
      setAssistantError(displayError(error));
    } finally {
      setIsChatLoading(false);
    }
  };

  const saveTrip = async () => {
    if (validDistance === null || selectedEmissions === null) {
      setCalculatorError("Enter a trip distance between 0 and 500 km.");
      return;
    }
    setIsSavingImpact(true);
    setCalculatorError("");
    try {
      const { snapshot: updated } = await saveImpactRecord(
        snapshot,
        {
          date: new Date().toISOString().slice(0, 10),
          distanceKm: validDistance,
          mode: selectedMode,
          emissionsKg: selectedEmissions,
        },
        connection,
      );
      setSnapshot(updated);
    } catch (error) {
      setPersistenceStatus(
        connection
          ? "Supabase sync failed — trip not saved"
          : "Local save failed — trip not saved",
      );
      setCalculatorError(`Trip could not be saved: ${displayError(error)}`);
    } finally {
      setIsSavingImpact(false);
    }
  };

  const removeTrip = async (recordId: string) => {
    if (!window.confirm("Remove this saved trip from your impact history?")) return;
    setRemovingImpactId(recordId);
    setCalculatorError("");
    try {
      const updated = await deleteImpactRecord(snapshot, recordId, connection);
      setSnapshot(updated);
    } catch (error) {
      setCalculatorError(`Trip could not be removed: ${displayError(error)}`);
    } finally {
      setRemovingImpactId(null);
    }
  };

  return (
    <main>
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Airwise AI home">
          <span className="brand-mark"><Wind size={19} strokeWidth={2.2} /></span>
          <span>AIRWISE<span className="brand-ai"> AI</span></span>
        </a>
        <nav className="nav-links" aria-label="Main navigation">
          <a href="#air">Air quality</a>
          <a href="#planner">Day planner</a>
          <a href="#plan">Daily plan</a>
          <a href="#assistant">AI assistant</a>
          <a href="#indoor">Indoor air</a>
          <a href="#impact">Eco impact</a>
        </nav>
        <a className="nav-cta" href="#air">
          Your city <ArrowRight size={15} />
        </a>
      </header>

      <div className="dashboard-shell" id="top">
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-dot" /> YOUR CITY, IN A CLEARER LIGHT</div>
            <h1>Breathe smarter.<br /><span>Live greener.</span></h1>
            <p className="hero-description">
              A little clarity for the air around you. Get a live read on your
              city, practical daily guidance, and greener ways to get there.
            </p>
            <div className="hero-actions">
              <a className="button button-primary" href="#air">Explore your air <ArrowRight size={16} /></a>
              <a className="text-link" href="#plan">See your daily plan <ArrowDownRight size={16} /></a>
            </div>
          </div>
          <div className="hero-visual" aria-hidden="true">
            <div className="hero-orbit orbit-one" />
            <div className="hero-orbit orbit-two" />
            <div className="hero-orbit orbit-three" />
            <div className="hero-sun"><Sun size={30} strokeWidth={1.3} /></div>
            <div className="hero-leaf leaf-one"><Leaf size={52} strokeWidth={1.2} /></div>
            <div className="hero-leaf leaf-two"><Leaf size={39} strokeWidth={1.2} /></div>
            <div className="hero-air-tag"><Wind size={15} /> A clearer view starts here</div>
            <span className="hero-sparkle sparkle-one">✳</span>
            <span className="hero-sparkle sparkle-two">✳</span>
          </div>
        </section>

        <AirQualitySection
          air={air}
          cityInput={cityInput}
          isLoadingAir={isLoadingAir}
          airError={airError}
          airIsStale={airIsStale}
          reducedMotion={reducedMotion}
          onCityInputChange={setCityInput}
          onSearch={(city) => void loadAirQuality(city)}
        />

        <SmartDayPlanner
          city={air?.location.name ?? cityInput}
          timeZone={air?.location.timezone ?? null}
          air={air}
          preferences={preferences}
          profile={householdProfile}
          stale={airIsStale}
          loading={isLoadingAir}
          error={airError}
          reducedMotion={reducedMotion}
        />

        <section className="section-block plan-section" id="plan">
          <div className="section-heading">
            <div>
              <div className="eyebrow">SMALL STEPS, CLEARER DAYS</div>
              <h2>Your clean-air plan</h2>
              <p>Personalized ideas based on today&apos;s reading and your routine.</p>
            </div>
            <div className="plan-count"><Check size={15} /> {savedToday} of {recommendations.length || 3} done</div>
          </div>

          <div className="plan-layout">
            <div className="recommendation-list">
              {recommendations.length ? recommendations.map((item, index) => {
                const done = snapshot.completedActionIds.includes(item.id);
                return (
                  <article className={`recommendation-card ${done ? "is-done" : ""}`} key={item.id}>
                    <button
                      className="check-button"
                      type="button"
                      onClick={() => void toggleAction(item.id)}
                      aria-label={`${done ? "Mark incomplete" : "Mark complete"}: ${item.title}`}
                      aria-pressed={done}
                    >
                      {done && <Check size={15} />}
                    </button>
                    <div className="recommendation-content">
                      <div className="recommendation-meta">0{index + 1} <span>·</span> TODAY</div>
                      <h3>{item.title}</h3>
                      <p>{item.detail}</p>
                    </div>
                    <ArrowUpRight className="recommendation-arrow" size={17} />
                  </article>
                );
              }) : (
                <div className="empty-plan"><Wind size={19} /><p>{isLoadingAir ? "Loading the live reading to shape your plan…" : airIsStale ? "The latest reading may be stale. Refresh city data before relying on tailored daily guidance." : "A daily plan will appear when a live AQI reading is available."}</p></div>
              )}
            </div>

            <aside className="preferences-card">
              <div className="preferences-icon"><Heart size={18} /></div>
              <span className="card-kicker">MAKE IT YOURS</span>
              <h3>A little about your day</h3>
              <p>Your choices help tailor guidance. They stay private in this browser unless you connect Supabase.</p>
              <label className="select-label" htmlFor="sensitivity">Air sensitivity</label>
              <div className="select-wrap">
                <select
                  id="sensitivity"
                  value={preferences.sensitivity}
                  onChange={(event) => void updatePreference({ ...preferences, sensitivity: event.target.value === "sensitive" ? "sensitive" : "general" })}
                >
                  <option value="general">General guidance</option>
                  <option value="sensitive">I’m more sensitive to air</option>
                </select>
                <ChevronDown size={15} />
              </div>
              <label className="select-label" htmlFor="routine">Your usual routine</label>
              <div className="select-wrap">
                <select
                  id="routine"
                  value={preferences.routine}
                  onChange={(event) => {
                    const routine: LifestylePreferences["routine"] =
                      event.target.value === "exercise" || event.target.value === "indoors"
                        ? event.target.value
                        : "commute";
                    void updatePreference({ ...preferences, routine });
                  }}
                >
                  <option value="commute">I commute most days</option>
                  <option value="exercise">I exercise outdoors</option>
                  <option value="indoors">I spend most time indoors</option>
                </select>
                <ChevronDown size={15} />
              </div>
              <label className="select-label" htmlFor="household-profile">Family protection profile</label>
              <div className="select-wrap">
                <select
                  id="household-profile"
                  value={householdProfile}
                  onChange={(event) => {
                    const selectedProfile = HOUSEHOLD_PROFILES.find(
                      ({ id }) => id === event.target.value,
                    );
                    if (!selectedProfile) return;
                    setHouseholdProfile(selectedProfile.id);
                    try {
                      window.localStorage.setItem(
                        "airwise-household-profile",
                        selectedProfile.id,
                      );
                    } catch {
                      setPersistenceError("Profile could not be saved to this browser; it remains active for this visit.");
                    }
                  }}
                >
                  {HOUSEHOLD_PROFILES.map((profile) => (
                    <option key={profile.id} value={profile.id}>{profile.label}</option>
                  ))}
                </select>
                <ChevronDown size={15} />
              </div>
              <p className="profile-explanation">
                {HOUSEHOLD_PROFILES.find(({ id }) => id === householdProfile)?.description}.
                {" "}Guidance only; no medical details are collected.
              </p>
              <div className="privacy-note"><ShieldCheck size={14} /> Personal, not medical advice</div>
            </aside>
          </div>
        </section>

        <section className="section-block assistant-section" id="assistant">
          <div className="section-heading">
            <div>
              <div className="eyebrow">A CLEARER ANSWER, IN CONTEXT</div>
              <h2>Ask Airwise</h2>
              <p>Gemini answers with your current city reading and selected routine.</p>
            </div>
            <div className="powered-badge"><Sparkles size={14} /> GEMINI AI</div>
          </div>
          <div className="assistant-card">
            <div className="assistant-sidebar">
              <div className="assistant-mark"><BrainCircuit size={25} /></div>
              <h3>Your air, made understandable.</h3>
              <p>Get a practical perspective, grounded in your live AQI and preferences.</p>
              <div className="assistant-context"><MapPin size={14} /> {air?.location.name ?? cityInput} <span>·</span> AQI {formatNumber(aqi, 0)}</div>
              <div className="assistant-disclaimer">General guidance only. Not a substitute for medical or official public-health advice.</div>
            </div>
            <div className="chat-panel">
              <div className="chat-messages" aria-live="polite">
                {!chatMessages.length && (
                  <div className="chat-welcome">
                    <div className="welcome-icon"><Sparkles size={16} /></div>
                    <div><strong>Hi, I’m Airwise.</strong><p>Ask me what today’s air could mean for your plans.</p></div>
                  </div>
                )}
                {chatMessages.map((message, index) => (
                  <div className={`chat-message ${message.role}`} key={`${message.role}-${index}`}>
                    {message.role === "assistant" && <span className="chat-avatar"><Wind size={13} /></span>}
                    <p>{message.text}</p>
                  </div>
                ))}
                {isChatLoading && <div className="chat-message assistant"><span className="chat-avatar"><Wind size={13} /></span><p className="typing-indicator"><i /><i /><i /></p></div>}
                {assistantError && <div className="inline-alert chat-error" role="alert"><CircleAlert size={15} /> {assistantError}</div>}
              </div>
              <div className="suggested-questions">
                {quickQuestions.map((question) => (
                  <button type="button" key={question} onClick={() => void sendMessage(question)} disabled={isChatLoading}>{question}</button>
                ))}
              </div>
              <form className="chat-compose" onSubmit={(event) => { event.preventDefault(); void sendMessage(chatInput); }}>
                <label className="sr-only" htmlFor="assistant-question">Ask Airwise a question</label>
                <input
                  id="assistant-question"
                  maxLength={2000}
                  onChange={(event) => setChatInput(event.target.value)}
                  placeholder="Ask about your air today…"
                  value={chatInput}
                />
                <button type="submit" disabled={!chatInput.trim() || isChatLoading} aria-label="Send message"><Send size={17} /></button>
              </form>
              <div className="chat-footnote"><ShieldCheck size={13} /> General air-quality guidance based on the latest available city reading and household profile.</div>
            </div>
          </div>
        </section>

        <section className="section-block indoor-section" id="indoor">
          <div className="section-heading">
            <div>
              <div className="eyebrow">A BREATH OF FRESH THINKING</div>
              <h2>Make indoor air work for you</h2>
              <p>Simple, practical steps to reduce common indoor pollution sources.</p>
            </div>
            <span className="section-icon"><Cloud size={19} /></span>
          </div>
          <div className="indoor-grid">
            <article className="indoor-card">
              <div className="indoor-card-icon"><Wind size={18} /></div>
              <span className="card-kicker">FILTER THE AIR</span>
              <h3>Choose a well-sized HEPA purifier</h3>
              <p>Match the clean-air delivery rate (CADR) to your room size. Run it consistently, and replace filters on schedule.</p>
              <span className="indoor-tip">Look for a true HEPA filter</span>
            </article>
            <article className="indoor-card">
              <div className="indoor-card-icon"><Sun size={18} /></div>
              <span className="card-kicker">TIME YOUR VENTILATION</span>
              <h3>Let fresh air in thoughtfully</h3>
              <p>Ventilate when outdoor air is cleaner and away from peak traffic. Close windows when outdoor pollution rises.</p>
              <span className="indoor-tip">Check the local reading first</span>
            </article>
            <article className="indoor-card">
              <div className="indoor-card-icon"><Activity size={18} /></div>
              <span className="card-kicker">COOK WITH CARE</span>
              <h3>Clear the air while cooking</h3>
              <p>Use a range hood vented outdoors when available. Run it during cooking and for a short time afterward.</p>
              <span className="indoor-tip">A hood can help remove particles</span>
            </article>
            <article className="indoor-card">
              <div className="indoor-card-icon"><Leaf size={18} /></div>
              <span className="card-kicker">REDUCE THE SOURCES</span>
              <h3>Keep everyday particles down</h3>
              <p>Choose damp dusting, avoid indoor smoking and incense, and keep candles and aerosol sprays to a minimum.</p>
              <span className="indoor-tip">Small changes add up indoors</span>
            </article>
          </div>
          <IndoorAirAdvisor outdoorAqi={airIsStale ? null : aqi} />
        </section>

        <section className="section-block impact-section" id="impact">
          <div className="section-heading">
            <div>
              <div className="eyebrow">EVERY TRIP TELLS A STORY</div>
              <h2>Make your next move count</h2>
              <p>Compare estimated transport emissions for the distance you travel.</p>
            </div>
            <div className="powered-badge"><Leaf size={14} /> CO₂e ESTIMATES</div>
          </div>
          <div className="impact-layout">
            <div className="calculator-card">
              <div className="calculator-top">
                <div><span className="card-kicker">YOUR TRIP</span><h3>What’s the distance?</h3></div>
                <div className="distance-input"><label className="sr-only" htmlFor="trip-distance">Trip distance in kilometers</label><input id="trip-distance" inputMode="decimal" max="500" min="0.1" onChange={(event) => { setDistance(event.target.value); setCalculatorError(""); }} type="number" value={distance} /><span>km</span></div>
              </div>
              <div className="distance-slider-wrap">
                <label htmlFor="trip-distance-slider">Adjust distance: {validDistance === null ? "enter a valid distance" : `${formatNumber(validDistance, 1)} km`}</label>
                <input
                  id="trip-distance-slider"
                  type="range"
                  min="1"
                  max="100"
                  step="1"
                  value={Math.min(100, Math.max(1, validDistance ?? 5))}
                  onChange={(event) => {
                    setDistance(event.target.value);
                    setCalculatorError("");
                  }}
                  aria-valuetext={validDistance === null ? "Invalid distance" : `${formatNumber(validDistance, 1)} kilometers`}
                />
                <div className="distance-slider-scale" aria-hidden="true"><span>1 km</span><span>100 km</span></div>
              </div>
              <div className="mode-label">CHOOSE A WAY TO GO</div>
              <div className="mode-grid">
                {COMMUTE_MODES.map((mode) => (
                  <button className={`mode-option ${selectedMode === mode.id ? "selected" : ""}`} key={mode.id} onClick={() => setSelectedMode(mode.id)} type="button" aria-pressed={selectedMode === mode.id}>
                    {mode.id === "car" ? <ArrowRight size={16} /> : mode.id === "bus" || mode.id === "metro" ? <TrainFront size={16} /> : <Leaf size={16} />}
                    {mode.label}
                  </button>
                ))}
              </div>
              <div className="comparison-controls">
                <label htmlFor="comparison-mode">Compare with</label>
                <select
                  id="comparison-mode"
                  value={comparisonMode}
                  onChange={(event) => {
                    const mode = COMMUTE_MODES.find(({ id }) => id === event.target.value);
                    if (mode) setComparisonMode(mode.id);
                  }}
                >
                  {COMMUTE_MODES.map((mode) => (
                    <option key={mode.id} value={mode.id}>{mode.label}</option>
                  ))}
                </select>
              </div>
              {transportComparison && (
                <div className="what-if-comparison" aria-live="polite">
                  <div>
                    <span>{COMMUTE_MODES.find(({ id }) => id === selectedMode)?.label} · selected</span>
                    <strong>{formatNumber(transportComparison.selectedKg, 3)} kg CO₂e</strong>
                  </div>
                  <ArrowRight size={16} aria-hidden="true" />
                  <div>
                    <span>{COMMUTE_MODES.find(({ id }) => id === comparisonMode)?.label} · alternative</span>
                    <strong>{formatNumber(transportComparison.alternativeKg, 3)} kg CO₂e</strong>
                  </div>
                  {selectedMode === comparisonMode ? (
                    <p>Select a different alternative to compare modes.</p>
                  ) : (
                    <p>
                      {transportComparison.differenceKg > 0
                        ? `${formatNumber(transportComparison.differenceKg, 3)} kg (${transportComparison.differencePercent === null ? "percentage unavailable" : `${formatNumber(transportComparison.differencePercent, 1)}%`}) lower estimated emissions for ${COMMUTE_MODES.find(({ id }) => id === comparisonMode)?.label}.`
                        : transportComparison.differenceKg < 0
                          ? `${formatNumber(Math.abs(transportComparison.differenceKg), 3)} kg lower estimated emissions for the selected ${COMMUTE_MODES.find(({ id }) => id === selectedMode)?.label} option.`
                          : "Both options have the same estimated emissions."}
                    </p>
                  )}
                  <small>Estimates compare transport emissions only; they do not represent AQI or personal exposure.</small>
                </div>
              )}
              <div className="calculation-result">
                <div><span>Estimated trip emissions</span><strong>{selectedEmissions === null ? "—" : `${formatNumber(selectedEmissions, 3)} kg`} <small>CO₂e</small></strong></div>
                {selectedMode !== "car" && carEmissions !== null && selectedEmissions !== null && (
                  <div className="savings-note"><ArrowDownRight size={15} /> About {formatNumber(Math.max(0, carEmissions - selectedEmissions), 3)} kg less than the car estimate</div>
                )}
              </div>
              {calculatorError && <div className="calculator-error" role="alert"><CircleAlert size={14} /> {calculatorError}</div>}
              <button className="button button-primary save-trip" type="button" onClick={() => void saveTrip()} disabled={isSavingImpact}>
                {isSavingImpact ? "Saving trip…" : "Save this trip"} <ArrowRight size={15} />
              </button>
              <p className="co2-disclaimer">CO₂e estimates compare transport emissions only. They are not a measure of local air pollution or a direct change in AQI.</p>
            </div>
            <div className="emissions-card">
              <div className="card-heading">
                <div><span className="card-kicker">SAME DISTANCE, DIFFERENT IMPACT</span><h3>Estimated CO₂e by mode</h3></div>
              </div>
              {emissionComparison.length ? (
                <>
                  <div className="emission-chart" role="group" aria-label={`Estimated transport emissions for ${validDistance} kilometers by travel mode`}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart accessibilityLayer data={emissionComparison} layout="vertical" margin={{ top: 4, right: 16, left: 3, bottom: 10 }}>
                        <CartesianGrid stroke="#253a38" strokeDasharray="3 5" horizontal={false} />
                        <XAxis type="number" tickLine={false} axisLine={false} tick={{ fill: "#91a59a", fontSize: 9 }} label={{ value: "kg CO₂e", position: "insideBottom", fill: "#91a59a", fontSize: 9 }} />
                        <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} tick={{ fill: "#c5d5ca", fontSize: 10 }} width={58} />
                        <Tooltip contentStyle={{ background: "#14232a", border: "1px solid #2c4144", borderRadius: 10, color: "#eaf2ed", fontSize: 12 }} formatter={(value) => [`${formatNumber(Number(value), 3)} kg CO₂e`, "Estimated emissions"]} />
                        <Bar dataKey="emissions" name="Estimated emissions" radius={[0, 5, 5, 0]} isAnimationActive={!reducedMotion} animationDuration={450} animationEasing="ease-out">
                          {emissionComparison.map((entry) => (
                            <Cell
                              key={entry.mode}
                              fill={entry.mode === selectedMode ? "#75dfb1" : entry.mode === comparisonMode ? "#4db2a0" : "#39705e"}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="chart-accessible-summary">
                    {emissionComparison.map((entry) => (
                      <li key={entry.mode}>{entry.name}: {formatNumber(entry.emissions, 3)} kg CO₂e</li>
                    ))}
                  </ul>
                </>
              ) : (
                <div className="chart-empty" role="status">Enter a valid distance to compare mode estimates.</div>
              )}
              <div className="factor-caption">Selected mode is teal; alternative is green. Illustrative passenger-km factors; cycling/walking are direct trip emissions only.</div>
              {snapshot.impactRecords.length > 0 && (
                <div className="saved-trips">
                  <div className="saved-trips-heading">RECENT SAVED TRIPS</div>
                  {snapshot.impactRecords.slice(0, 3).map((trip) => (
                    <div className="saved-trip-row" key={trip.id}>
                      <span>{trip.mode} · {formatNumber(trip.distanceKm)} km</span>
                      <strong>{formatNumber(trip.emissionsKg, 3)} kg CO₂e</strong>
                      <button
                        aria-label={`Remove saved ${trip.mode} trip of ${formatNumber(trip.distanceKm)} km`}
                        className="remove-trip"
                        disabled={removingImpactId === trip.id}
                        onClick={() => void removeTrip(trip.id)}
                        type="button"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          <p className="emission-source">Factors are rounded planning estimates informed by the UK Government’s 2024 Greenhouse Gas Conversion Factors for passenger travel. Actual emissions vary by vehicle, occupancy, route, and energy mix. Manufacturing and infrastructure are excluded.</p>
          <ImpactPassport
            completedActionIds={snapshot.completedActionIds}
            impactRecords={snapshot.impactRecords}
            dailyActionTarget={recommendations.length || 3}
            persistenceStatus={persistenceStatus}
          />
        </section>

        <footer className="footer">
          <a className="brand footer-brand" href="#top"><span className="brand-mark"><Wind size={17} /></span><span>AIRWISE<span className="brand-ai"> AI</span></span></a>
          <span className="footer-tagline">Breathe Smarter. Live Greener.</span>
          <span className="footer-source"><ShieldCheck size={13} /> {persistenceStatus}</span>
          <span className="footer-year">Airwise AI · PromptWars</span>
        </footer>
        {persistenceError && <div className="status-toast" role="status">{persistenceError}</div>}
      </div>
    </main>
  );
}
