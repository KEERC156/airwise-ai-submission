import { calculateEmissions, type CommuteMode } from "./domain";

type Trip = {
  id: string;
  distanceKm: number;
  mode: CommuteMode;
  emissionsKg: number;
};

export function buildImpactPassport(
  completedActionIds: string[],
  impactRecords: Trip[],
  dailyActionTarget: number,
) {
  const knownActionIds = new Set([
    "move-indoors",
    "choose-quieter-route",
    "enjoy-outdoors",
    "check-symptoms",
    "check-forecast",
    "time-workout",
    "plan-commute",
    "ventilate-wisely",
  ]);
  const completed = new Set(
    completedActionIds.filter((actionId) => knownActionIds.has(actionId)),
  );
  const uniqueTrips = new Map(impactRecords.map((record) => [record.id, record]));
  const estimatedDifferenceKg = [...uniqueTrips.values()].reduce((total, trip) => {
    const carEstimate = calculateEmissions(trip.distanceKm, "car");
    const selectedEstimate = calculateEmissions(trip.distanceKm, trip.mode);
    return total + Math.max(0, carEstimate - selectedEstimate);
  }, 0);

  return {
    completedCount: completed.size,
    dailyActionTarget,
    progressPercent:
      dailyActionTarget > 0
        ? Math.min(100, Math.round((completed.size / dailyActionTarget) * 100))
        : 0,
    estimatedDifferenceKg,
    achievements: [
      { id: "first-choice", label: "First Green Choice", unlocked: completed.size > 0 },
      {
        id: "clean-commute",
        label: "Cleaner Commute",
        unlocked: completed.has("plan-commute") || completed.has("choose-quieter-route"),
      },
      {
        id: "indoor-care",
        label: "Indoor Air Ally",
        unlocked: completed.has("ventilate-wisely") || completed.has("move-indoors"),
      },
      {
        id: "consistent-action",
        label: "Consistent Action",
        unlocked: dailyActionTarget > 0 && completed.size >= dailyActionTarget,
      },
    ],
  };
}
