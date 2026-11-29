import type { ForecastPoint } from "./planner";

export function isValidBriefingAnswer(
  text: string,
  points: ForecastPoint[],
  current: { aqi: number | null; pm25: number | null },
): boolean {
  const headings = ["Today:", "Activity timing:", "At home:", "Practical choice:"];
  if (!headings.every((heading) => text.toLowerCase().includes(heading.toLowerCase()))) {
    return false;
  }

  const allowedNumbers = new Set(["2.5"]);
  for (const value of [current.aqi, current.pm25, ...points.map(({ aqi }) => aqi)]) {
    if (value !== null) allowedNumbers.add(String(value));
  }
  for (const point of points) {
    const hour = Number(point.time.slice(11, 13));
    if (Number.isFinite(hour)) allowedNumbers.add(String(hour % 12 || 12));
  }
  return [...text.matchAll(/\d+(?:\.\d+)?/g)].every(([number]) =>
    allowedNumbers.has(number),
  );
}
