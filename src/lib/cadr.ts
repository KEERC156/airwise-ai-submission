export type CadrUnitSystem = "metric" | "imperial";

export type CadrEstimate = {
  areaM2: number;
  ceilingHeightM: number;
  roomVolumeM3: number;
  airChangesPerHour: number;
  cadrM3PerHour: number;
  cadrCfm: number;
};

const SQFT_TO_M2 = 0.09290304;
const FEET_TO_METERS = 0.3048;
const M3_PER_HOUR_TO_CFM = 0.58857778;

export function calculateCadr(
  area: number,
  ceilingHeight: number,
  airChangesPerHour: number,
  units: CadrUnitSystem,
): CadrEstimate {
  if (
    !Number.isFinite(area) ||
    !Number.isFinite(ceilingHeight) ||
    !Number.isFinite(airChangesPerHour) ||
    area <= 0 ||
    ceilingHeight <= 0 ||
    airChangesPerHour <= 0
  ) {
    throw new RangeError("Room dimensions and target air changes must be positive finite values.");
  }

  const areaM2 = units === "imperial" ? area * SQFT_TO_M2 : area;
  const ceilingHeightM =
    units === "imperial" ? ceilingHeight * FEET_TO_METERS : ceilingHeight;
  if (areaM2 > 1000 || ceilingHeightM > 10 || airChangesPerHour > 12) {
    throw new RangeError("Enter a room area up to 1,000 m², ceiling height up to 10 m, and target up to 12 ACH.");
  }

  const roomVolumeM3 = areaM2 * ceilingHeightM;
  const cadrM3PerHour = roomVolumeM3 * airChangesPerHour;
  return {
    areaM2,
    ceilingHeightM,
    roomVolumeM3,
    airChangesPerHour,
    cadrM3PerHour,
    cadrCfm: cadrM3PerHour * M3_PER_HOUR_TO_CFM,
  };
}
