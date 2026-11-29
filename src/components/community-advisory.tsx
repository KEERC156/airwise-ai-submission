"use client";

import React from "react";
import { Share2, Users } from "lucide-react";
import { buildCommunityAdvisory } from "../lib/community-advisory";

type Props = {
  city: string;
  aqi: number | null;
  timestamp: string | null;
  source: string;
  stale: boolean;
};

export default function CommunityAdvisory({
  city,
  aqi,
  timestamp,
  source,
  stale,
}: Props) {
  const [status, setStatus] = React.useState("");
  const [appUrl, setAppUrl] = React.useState<string>();
  React.useEffect(() => {
    const timer = window.setTimeout(() => setAppUrl(window.location.origin), 0);
    return () => window.clearTimeout(timer);
  }, []);
  const advisory = buildCommunityAdvisory({
    city,
    aqi,
    timestamp,
    source,
    stale,
    url: appUrl,
  });

  const copyAdvisory = async () => {
    try {
      await navigator.clipboard.writeText(advisory);
      setStatus("Advisory copied. You can share it with your community.");
    } catch {
      setStatus("Clipboard access is unavailable. Select the advisory text to copy it manually.");
    }
  };

  const shareAdvisory = async () => {
    if (typeof navigator.share !== "function") {
      await copyAdvisory();
      return;
    }
    try {
      await navigator.share({ title: `AIRWISE AI · ${city} air advisory`, text: advisory });
      setStatus("Advisory shared.");
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "name" in error &&
        error.name === "AbortError"
      ) {
        setStatus("Sharing cancelled.");
      } else {
        setStatus("The advisory could not be shared. Use Copy advisory instead.");
      }
    }
  };

  return (
    <aside className="community-advisory" aria-labelledby="community-advisory-title">
      <div className="community-advisory-heading">
        <div>
          <span className="card-kicker"><Users size={14} /> SHARE WITH YOUR COMMUNITY</span>
          <h3 id="community-advisory-title">A clear update for your circle</h3>
          <p>Generated from available city data; this is not an official emergency alert.</p>
        </div>
        <div className="community-advisory-actions">
          <button type="button" onClick={() => void copyAdvisory()}>Copy advisory</button>
          <button type="button" onClick={() => void shareAdvisory()}>
            <Share2 size={14} /> Share
          </button>
        </div>
      </div>
      <label className="sr-only" htmlFor="community-advisory-text">Shareable air-quality advisory</label>
      <textarea id="community-advisory-text" readOnly value={advisory} rows={5} />
      {status && <p className="community-advisory-status" role="status" aria-live="polite">{status}</p>}
    </aside>
  );
}
