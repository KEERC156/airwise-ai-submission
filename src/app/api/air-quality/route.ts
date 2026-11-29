import { z } from "zod";

const cityQuery = z.string().trim().min(1).max(100);

const geocodingResponse = z.object({
  results: z
    .array(
      z.object({
        name: z.string(),
        country: z.string().optional(),
        admin1: z.string().optional(),
        latitude: z.number().finite().min(-90).max(90),
        longitude: z.number().finite().min(-180).max(180),
        timezone: z.string().optional(),
      }),
    )
    .optional(),
});

const pollutantValue = z.number().nullable().optional();
const airResponse = z.object({
  current: z.object({
    time: z.string(),
    us_aqi: pollutantValue,
    pm2_5: pollutantValue,
    pm10: pollutantValue,
    carbon_monoxide: pollutantValue,
    nitrogen_dioxide: pollutantValue,
    sulphur_dioxide: pollutantValue,
    ozone: pollutantValue,
  }),
  hourly: z.object({
    time: z.array(z.string()),
    us_aqi: z.array(pollutantValue),
    pm2_5: z.array(pollutantValue),
  }),
});

async function readJson(
  response: Response,
  source: string,
): Promise<{ data: unknown } | { response: Response }> {
  try {
    return { data: await response.json() };
  } catch (error) {
    console.error(`${source} returned invalid JSON.`, error);
    return {
      response: Response.json(
        { error: "The live data source returned an unreadable response." },
        { status: 502 },
      ),
    };
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const parsedCity = cityQuery.safeParse(searchParams.get("city"));
  if (!parsedCity.success) {
    return Response.json({ error: "Enter a city name to search." }, { status: 400 });
  }

  let geocoding: Response;
  try {
    geocoding = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(parsedCity.data)}&count=1&language=en&format=json`,
      { next: { revalidate: 86_400 }, signal: AbortSignal.timeout(10_000) },
    );
  } catch (error) {
    console.error("Open-Meteo geocoding request failed.", error);
    return Response.json(
      { error: "City search is temporarily unavailable. Please try again." },
      { status: 502 },
    );
  }

  if (!geocoding.ok) {
    console.error("Open-Meteo geocoding returned status", geocoding.status);
    return Response.json(
      { error: "City search is temporarily unavailable. Please try again." },
      { status: 502 },
    );
  }

  const geocodingBody = await readJson(geocoding, "Open-Meteo geocoding");
  if ("response" in geocodingBody) return geocodingBody.response;
  const geocodingData = geocodingResponse.safeParse(geocodingBody.data);
  if (!geocodingData.success) {
    console.error("Open-Meteo geocoding response did not match the expected shape.");
    return Response.json(
      { error: "The city search returned an unexpected response." },
      { status: 502 },
    );
  }

  const place = geocodingData.data.results?.[0];
  if (!place) {
    return Response.json(
      { error: `No matching city was found for "${parsedCity.data}".` },
      { status: 404 },
    );
  }

  const airUrl = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
  airUrl.search = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current: "us_aqi,pm2_5,pm10,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone",
    hourly: "us_aqi,pm2_5",
    timezone: place.timezone ?? "auto",
    forecast_days: "2",
  }).toString();

  let airResponseResult: Response;
  try {
    airResponseResult = await fetch(airUrl, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    console.error("Open-Meteo air-quality request failed.", error);
    return Response.json(
      { error: "Live air-quality data is temporarily unavailable. Please try again." },
      { status: 502 },
    );
  }

  if (!airResponseResult.ok) {
    console.error("Open-Meteo air quality returned status", airResponseResult.status);
    return Response.json(
      { error: "Live air-quality data is temporarily unavailable. Please try again." },
      { status: 502 },
    );
  }

  const airBody = await readJson(airResponseResult, "Open-Meteo air quality");
  if ("response" in airBody) return airBody.response;
  const airData = airResponse.safeParse(airBody.data);
  if (!airData.success) {
    console.error("Open-Meteo air-quality response did not match the expected shape.");
    return Response.json(
      { error: "Live air-quality data returned an unexpected response." },
      { status: 502 },
    );
  }

  const current = airData.data.current;
  const hourly = airData.data.hourly;
  const response = Response.json({
    location: {
      name: place.name,
      region: place.admin1 ?? null,
      country: place.country ?? null,
      latitude: place.latitude,
      longitude: place.longitude,
      timezone: place.timezone ?? null,
    },
    current: {
      time: current.time,
      aqi: current.us_aqi ?? null,
      pm25: current.pm2_5 ?? null,
      pm10: current.pm10 ?? null,
      co: current.carbon_monoxide ?? null,
      no2: current.nitrogen_dioxide ?? null,
      so2: current.sulphur_dioxide ?? null,
      o3: current.ozone ?? null,
    },
    hourly: hourly.time.map((time, index) => ({
      time,
      aqi: hourly.us_aqi[index] ?? null,
      pm25: hourly.pm2_5[index] ?? null,
    })),
    source: "Open-Meteo Air Quality API",
  });
  response.headers.set(
    "Cache-Control",
    "public, s-maxage=300, stale-while-revalidate=900",
  );
  return response;
}
