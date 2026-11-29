"use client";

import React from "react";
import { Leaf, Trophy } from "lucide-react";
import { buildImpactPassport } from "@/lib/impact-passport";
import type { ImpactEntry } from "@/lib/persistence";

export default function ImpactPassport({
  completedActionIds,
  impactRecords,
  dailyActionTarget,
  persistenceStatus,
}: {
  completedActionIds: string[];
  impactRecords: ImpactEntry[];
  dailyActionTarget: number;
  persistenceStatus: string;
}) {
  const passport = buildImpactPassport(
    completedActionIds,
    impactRecords,
    dailyActionTarget,
  );
  const storage = persistenceStatus.includes("Supabase")
    ? "private cloud"
    : "this browser only";

  return (
    <section className="impact-passport" aria-labelledby="impact-passport-title">
      <div className="passport-heading">
        <div>
          <span className="card-kicker"><Trophy size={14} /> YOUR GREEN IMPACT PASSPORT</span>
          <h3 id="impact-passport-title">Progress from actions you completed</h3>
        </div>
        <span className="passport-storage">{storage}</span>
      </div>
      <div className="passport-content">
        <div
          className="passport-ring"
          role="progressbar"
          aria-label="Daily action completion"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={passport.progressPercent}
          aria-valuetext={`${passport.completedCount} of ${dailyActionTarget} daily actions completed`}
          style={{
            background: `conic-gradient(#70d7a8 ${passport.progressPercent}%, #283936 ${passport.progressPercent}% 100%)`,
          }}
        >
          <span>{passport.completedCount}<small>/{dailyActionTarget}</small></span>
        </div>
        <div className="passport-summary">
          <strong>Today’s actions</strong>
          <p>
            {passport.completedCount} completed · {Math.max(0, dailyActionTarget - passport.completedCount)} remaining to today&apos;s target.
          </p>
          <p className="passport-emissions">
            <Leaf size={13} /> {passport.estimatedDifferenceKg > 0
              ? `${passport.estimatedDifferenceKg.toFixed(3)} kg estimated CO₂e difference versus car across saved trips`
              : "Save a non-car trip to see its estimated difference versus car"}
          </p>
        </div>
      </div>
      <ul className="passport-achievements">
        {passport.achievements.map((achievement) => (
          <li className={achievement.unlocked ? "is-unlocked" : ""} key={achievement.id}>
            <Trophy size={13} aria-hidden="true" />
            <span>{achievement.label}</span>
            <span>{achievement.unlocked ? "Earned" : "Not yet earned"}</span>
          </li>
        ))}
      </ul>
      <p className="passport-note">
        Emissions are illustrative estimates compared with driving the same recorded distance; they are not AQI or personal exposure reductions.
      </p>
    </section>
  );
}
