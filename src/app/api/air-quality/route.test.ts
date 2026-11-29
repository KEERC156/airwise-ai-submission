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

  it("returns 404 when geocoding finds no matching city", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ results: [] })));

    const response = await GET(
      new Request("http://localhost/api/air-quality?city=NoSuchPlace"),
    );

    expect(response.status).toBe(404);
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
});
