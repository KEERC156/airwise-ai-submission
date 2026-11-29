export type IndoorRoom = "bedroom" | "kitchen" | "living-room" | "study" | "classroom";
export type IndoorCondition =
  | "cooking-smoke"
  | "dust"
  | "outdoor-pollution"
  | "poor-ventilation"
  | "indoor-smoking"
  | "incense-candle"
  | "no-purifier";

export const INDOOR_ROOMS: { id: IndoorRoom; label: string }[] = [
  { id: "bedroom", label: "Bedroom" },
  { id: "kitchen", label: "Kitchen" },
  { id: "living-room", label: "Living room" },
  { id: "study", label: "Study room" },
  { id: "classroom", label: "Classroom" },
];

export const INDOOR_CONDITIONS: { id: IndoorCondition; label: string }[] = [
  { id: "cooking-smoke", label: "Cooking smoke" },
  { id: "dust", label: "Dust" },
  { id: "outdoor-pollution", label: "Outdoor pollution entering" },
  { id: "poor-ventilation", label: "Poor ventilation" },
  { id: "indoor-smoking", label: "Indoor smoking" },
  { id: "incense-candle", label: "Incense or candle smoke" },
  { id: "no-purifier", label: "No air purifier" },
];

export type IndoorAction = {
  priority: "now" | "low-cost" | "longer-term";
  title: string;
  detail: string;
  why: string;
};

export function getIndoorGuidance(
  room: IndoorRoom,
  conditions: IndoorCondition[],
  outdoorAqi: number | null,
): IndoorAction[] {
  const actions: IndoorAction[] = [];
  const add = (action: IndoorAction) => actions.push(action);

  if (conditions.includes("cooking-smoke")) {
    add({
      priority: "now",
      title: "Use kitchen extraction while cooking",
      detail: "Run a range hood vented outdoors during cooking and briefly afterward, if available.",
      why: "Source extraction can remove some cooking emissions before they spread to other rooms.",
    });
    add({
      priority: "low-cost",
      title: "Reduce emissions at the source",
      detail: "Avoid burning food, use lids where practical, and keep the kitchen door closed while cooking.",
      why: `Keeping cooking activity contained can limit smoke reaching the ${room.replace("-", " ")}.`,
    });
  }
  if (conditions.includes("dust")) {
    add({
      priority: "now",
      title: "Damp-dust and clean floors",
      detail: "Use a damp cloth or mop instead of dry dusting that can resuspend settled particles.",
      why: "Moist cleaning helps collect dust rather than stirring it back into the room air.",
    });
    add({
      priority: "longer-term",
      title: "Reduce recurring dust sources",
      detail: "Wash bedding regularly and maintain filters on existing ventilation or cleaning equipment.",
      why: `Textiles and surfaces in a ${room.replace("-", " ")} can collect dust over time.`,
    });
  }
  if (conditions.includes("outdoor-pollution")) {
    const guidance =
      outdoorAqi === null
        ? "Outdoor AQI is unavailable. Check a current local reading before deciding when to open windows."
        : outdoorAqi > 100
          ? "Outdoor AQI is elevated; keep windows closed for now and recheck before ventilating."
          : "Check the hourly trend and ventilate briefly when outdoor AQI is relatively lower.";
    add({
      priority: "now",
      title: "Time ventilation with outdoor conditions",
      detail: guidance,
      why: "Outdoor pollution can enter through open windows; ventilation timing balances outdoor particles with indoor air exchange.",
    });
  }
  if (conditions.includes("poor-ventilation")) {
    add({
      priority: "now",
      title: "Ventilate when outdoor air is comparatively cleaner",
      detail:
        outdoorAqi === null
          ? "Check a current outdoor reading first; avoid assuming the indoor or outdoor air is cleaner."
          : outdoorAqi > 100
            ? "Outdoor AQI is elevated; avoid prolonged window opening and recheck conditions later."
            : "If practical, briefly open windows when outdoor AQI is relatively lower.",
      why: "Ventilation can dilute some indoor pollutants, but outdoor air quality also matters.",
    });
  }
  if (conditions.includes("indoor-smoking")) {
    add({
      priority: "now",
      title: "Keep indoor spaces smoke-free",
      detail: "Move smoking outside and away from doors, windows, and air intakes.",
      why: "Preventing smoke indoors avoids adding a direct particle source to shared room air.",
    });
  }
  if (conditions.includes("incense-candle")) {
    add({
      priority: "low-cost",
      title: "Reduce burning and fragranced sources",
      detail: "Use incense and candles less often, and avoid aerosol sprays when possible.",
      why: "Combustion and sprays can add particles or irritants to indoor air.",
    });
  }
  if (conditions.includes("no-purifier")) {
    add({
      priority: "longer-term",
      title: "Consider a room-sized HEPA purifier",
      detail: "If feasible, compare a true HEPA unit's clean-air delivery rate with the room size and maintain its filter.",
      why: "A correctly sized portable filter can reduce some airborne particles in the room where it operates.",
    });
  }
  return actions;
}
