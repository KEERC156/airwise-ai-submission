import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("air-quality route", () => {
  it("rejects missing city input", async () => {
    const response = await GET(new Request("http://localhost/api/air-quality"));

    expect(response.status).toBe(400);
  });

  it.each([
    ["blank city", "   "],
    ["city longer than 100 characters", "x".repeat(101)],
  ])("rejects %s input without making an upstream request", async (_label, city) => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(
      new Request(`http://localhost/api/air-quality?city=${encodeURIComponent(city)}`),
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Enter a city name to search.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 404 when geocoding finds no matching city", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ results: [] })));

    const response = await GET(
      new Request("http://localhost/api/air-quality?city=NoSuchPlace"),
    );

    expect(response.status).toBe(404);
  });

  it("returns 502 when the geocoding service responds unsuccessfully", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 503 })));

    const response = await GET(
      new Request("http://localhost/api/air-quality?city=Delhi"),
    );
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body.error).toBe(
      "City search is temporarily unavailable. Please try again.",
    );
  });

  it("returns 502 when the geocoding service returns invalid JSON", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("{invalid", { status: 200 })),
    );

    const response = await GET(
      new Request("http://localhost/api/air-quality?city=Delhi"),
    );
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body.error).toBe(
      "The live data source returned an unreadable response.",
    );
  });

  it("returns 502 when geocoding data does not match the expected schema", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          results: [{ name: "Delhi", latitude: 91, longitude: 77 }],
        }),
      ),
    );

    const response = await GET(
      new Request("http://localhost/api/air-quality?city=Delhi"),
    );
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body.error).toBe("The city search returned an unexpected response.");
  });

  it("combines validated geocoding and modeled air-quality responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn()
        .mockResolvedValueOnce(Response.json({
          results: [{
            name: "Tokyo",
            country: "Japan",
            admin1: "Tokyo",
            latitude: 35.6762,
            longitude: 139.6503,
            timezone: "Asia/Tokyo",
          }],
        }))
        .mockResolvedValueOnce(Response.json({
          current: {
            time: "2026-11-25T15:00",
            us_aqi: 64,
            pm2_5: 4.3,
            pm10: 5.3,
            carbon_monoxide: 131,
            nitrogen_dioxide: 10.2,
            sulphur_dioxide: 8,
            ozone: 68,
          },
          hourly: {
            time: ["2026-11-25T15:00", "2026-11-25T16:00"],
            us_aqi: [64, 62],
            pm2_5: [4.3, 4.1],
          },
        })),
    );

    const response = await GET(
      new Request("http://localhost/api/air-quality?city=Tokyo"),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.location.name).toBe("Tokyo");
    expect(body.location.timezone).toBe("Asia/Tokyo");
    expect(body.current).toEqual({
      time: "2026-11-25T15:00",
      aqi: 64,
      pm25: 4.3,
      pm10: 5.3,
      co: 131,
      no2: 10.2,
      so2: 8,
      o3: 68,
    });
    expect(body.hourly).toHaveLength(2);
  });

  it("returns a user-safe 502 for upstream geocoding failures", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network unavailable")));

    const response = await GET(
      new Request("http://localhost/api/air-quality?city=Delhi"),
    );

    expect(response.status).toBe(502);
  });

  it("returns 502 when the air-quality request fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          results: [
            {
              name: "Delhi",
              latitude: 28.6139,
              longitude: 77.209,
              timezone: "Asia/Kolkata",
            },
          ],
        }),
      )
      .mockRejectedValueOnce(new Error("network unavailable"));
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(
      new Request("http://localhost/api/air-quality?city=Delhi"),
    );
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body.error).toBe(
      "Live air-quality data is temporarily unavailable. Please try again.",
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("returns 502 when the air-quality service responds unsuccessfully", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({
            results: [
              {
                name: "Delhi",
                latitude: 28.6139,
                longitude: 77.209,
                timezone: "Asia/Kolkata",
              },
            ],
          }),
        )
        .mockResolvedValueOnce(new Response(null, { status: 503 })),
    );

    const response = await GET(
      new Request("http://localhost/api/air-quality?city=Delhi"),
    );
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body.error).toBe(
      "Live air-quality data is temporarily unavailable. Please try again.",
    );
  });

  it("returns 502 when the air-quality service returns invalid JSON", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({
            results: [
              {
                name: "Delhi",
                latitude: 28.6139,
                longitude: 77.209,
                timezone: "Asia/Kolkata",
              },
            ],
          }),
        )
        .mockResolvedValueOnce(new Response("{invalid", { status: 200 })),
    );

    const response = await GET(
      new Request("http://localhost/api/air-quality?city=Delhi"),
    );
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body.error).toBe(
      "The live data source returned an unreadable response.",
    );
  });

  it("returns 502 when air-quality data does not match the expected schema", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({
            results: [
              {
                name: "Delhi",
                latitude: 28.6139,
                longitude: 77.209,
                timezone: "Asia/Kolkata",
              },
            ],
          }),
        )
        .mockResolvedValueOnce(
          Response.json({
            current: { time: "2026-11-25T15:00", us_aqi: "64" },
            hourly: { time: [], us_aqi: [], pm2_5: [] },
          }),
        ),
    );

    const response = await GET(
      new Request("http://localhost/api/air-quality?city=Delhi"),
    );
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body.error).toBe(
      "Live air-quality data returned an unexpected response.",
    );
  });

  it("uses null defaults for missing location and pollutant values", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({
            results: [
              {
                name: "Delhi",
                latitude: 28.6139,
                longitude: 77.209,
              },
            ],
          }),
        )
        .mockResolvedValueOnce(
          Response.json({
            current: { time: "2026-11-25T15:00", us_aqi: null },
            hourly: {
              time: ["2026-11-25T15:00", "2026-11-25T16:00"],
              us_aqi: [null],
              pm2_5: [4.3],
            },
          }),
        ),
    );

    const response = await GET(
      new Request("http://localhost/api/air-quality?city=Delhi"),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.location).toMatchObject({
      name: "Delhi",
      region: null,
      country: null,
      timezone: null,
    });
    expect(body.current).toEqual({
      time: "2026-11-25T15:00",
      aqi: null,
      pm25: null,
      pm10: null,
      co: null,
      no2: null,
      so2: null,
      o3: null,
    });
    expect(body.hourly).toEqual([
      { time: "2026-11-25T15:00", aqi: null, pm25: 4.3 },
      { time: "2026-11-25T16:00", aqi: null, pm25: null },
    ]);
  });
});
