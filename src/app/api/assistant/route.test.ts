import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const originalKey = process.env.GEMINI_API_KEY;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (originalKey === undefined) {
    delete process.env.GEMINI_API_KEY;
  } else {
    process.env.GEMINI_API_KEY = originalKey;
  }
});

describe("Gemini assistant route", () => {
  it("rejects requests from untrusted origins", async () => {
    const response = await POST(
      new Request("http://localhost/api/assistant", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://malicious.example",
        },
        body: "{}",
      }),
    );
    expect(response.status).toBe(403);
  });

  it("rate limits repeated requests for a trusted client identity", async () => {
    const makeRequest = () =>
      new Request("http://localhost/api/assistant", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "CF-Connecting-IP": "203.0.113.42",
        },
        body: JSON.stringify({
          message: "Give me a briefing",
          context: {
            city: "Delhi",
            aqi: 90,
            aqiCategory: "Moderate",
            pm25: null,
            sensitivity: "general",
            routine: "commute",
          },
        }),
      });

    let lastStatus = 0;
    for (let index = 0; index < 13; index += 1) {
      lastStatus = (await POST(makeRequest())).status;
    }
    expect(lastStatus).toBe(429);
  });

  it("rejects invalid request bodies", async () => {
    const response = await POST(
      new Request("http://localhost/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "", context: {} }),
      }),
    );

    expect(response.status).toBe(400);
  });

  it("rejects requests above the server body limit", async () => {
    const response = await POST(
      new Request("http://localhost/api/assistant", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": "16385",
        },
        body: "{}",
      }),
    );

    expect(response.status).toBe(413);
  });

  it("enforces the server body limit when Content-Length is absent", async () => {
    const request = new Request("http://localhost/api/assistant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: " ".repeat(16_385),
    });

    expect(request.headers.has("content-length")).toBe(false);
    expect((await POST(request)).status).toBe(413);
  });

  it("returns a configured-state response without exposing a key", async () => {
    delete process.env.GEMINI_API_KEY;
    const response = await POST(
      new Request("http://localhost/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "Is a short walk okay?",
          context: {
            city: "New Delhi",
            aqi: 75,
            aqiCategory: "Moderate",
            pm25: 31,
            sensitivity: "general",
            routine: "commute",
            profile: "child",
            forecast: [
              { time: "2026-11-24T11:00", aqi: 72 },
              { time: "2026-11-24T12:00", aqi: null },
            ],
            forecastFreshness: "fresh",
          },
        }),
      }),
    );

    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body).toEqual({
      error:
        "Gemini is not configured yet. Add GEMINI_API_KEY to enable the assistant.",
    });
  });

  it("rejects unknown household profiles", async () => {
    const response = await POST(
      new Request("http://localhost/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "Give me a briefing",
          context: {
            city: "Delhi",
            aqi: 90,
            aqiCategory: "Moderate",
            pm25: null,
            sensitivity: "general",
            routine: "commute",
            profile: "medical-record",
          },
        }),
      }),
    );
    expect(response.status).toBe(400);
  });

  it("sends current household and forecast context to Gemini and returns its answer", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          candidates: [{ content: { parts: [{ text: "Today: AQI 90." }] } }],
        }),
      ),
    );
    const response = await POST(
      new Request("http://localhost/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "Give a short briefing.",
          context: {
            city: "Delhi",
            aqi: 90,
            aqiCategory: "Moderate",
            pm25: null,
            sensitivity: "general",
            routine: "exercise",
            profile: "child",
            forecast: [{ time: "2026-11-24T11:00", aqi: 70 }],
            forecastFreshness: "fresh",
          },
        }),
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ answer: "Today: AQI 90." });
    const requestInit = vi.mocked(fetch).mock.calls[0][1];
    const sentBody = JSON.parse(String(requestInit?.body)) as {
      contents: { parts: { text: string }[] }[];
    };
    expect(sentBody.contents[0].parts[0].text).toContain("Household profile: child");
    expect(sentBody.contents[0].parts[0].text).toContain("2026-11-24T11:00");
  });

  it("returns a user-safe failure when Gemini times out or returns an invalid answer", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new DOMException("timeout", "AbortError")));
    const request = new Request("http://localhost/api/assistant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "Give a briefing.",
        context: {
          city: "Delhi",
          aqi: null,
          aqiCategory: "Unavailable",
          pm25: null,
          sensitivity: "general",
          routine: "commute",
        },
      }),
    });
    expect((await POST(request)).status).toBe(504);

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ candidates: [] })));
    const invalidResponse = await POST(
      new Request("http://localhost/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "Give a briefing.",
          context: {
            city: "Delhi",
            aqi: null,
            aqiCategory: "Unavailable",
            pm25: null,
            sensitivity: "general",
            routine: "commute",
          },
        }),
      }),
    );
    expect(invalidResponse.status).toBe(502);
  });

  it("retries a transient 503 and returns a successful Gemini response", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn()
        .mockResolvedValueOnce(new Response(null, { status: 503 }))
        .mockResolvedValueOnce(
          Response.json({
            candidates: [{ content: { parts: [{ text: "Try a short morning walk." }] } }],
          }),
        ),
    );
    const response = await POST(
      new Request("http://localhost/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "What is a practical routine?",
          context: {
            city: "Delhi",
            aqi: 90,
            aqiCategory: "Moderate",
            pm25: 31,
            sensitivity: "general",
            routine: "exercise",
          },
        }),
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ answer: "Try a short morning walk." });
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2);
  });

  it("uses at most two retries for persistent 503 responses", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
    const response = await POST(
      new Request("http://localhost/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "Give me a briefing.",
          context: {
            city: "Delhi",
            aqi: 90,
            aqiCategory: "Moderate",
            pm25: 31,
            sensitivity: "general",
            routine: "commute",
          },
        }),
      }),
    );
    expect(response.status).toBe(503);
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(3);
  });

  it("does not retry authentication failures", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 403 })));
    const response = await POST(
      new Request("http://localhost/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "Give me a briefing.",
          context: {
            city: "Delhi",
            aqi: 90,
            aqiCategory: "Moderate",
            pm25: 31,
            sensitivity: "general",
            routine: "commute",
          },
        }),
      }),
    );
    expect(response.status).toBe(502);
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
  });

  it("handles HTTP 429 with a clear busy response", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(null, { status: 429, headers: { "Retry-After": "1" } }),
    ));
    const response = await POST(
      new Request("http://localhost/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "Give me a briefing.",
          context: {
            city: "Delhi",
            aqi: 90,
            aqiCategory: "Moderate",
            pm25: 31,
            sensitivity: "general",
            routine: "commute",
          },
        }),
      }),
    );
    expect(response.status).toBe(429);
    expect((await response.json()).source).toBe("fallback");
  });

  it("returns a fallback when Gemini timeout is followed by no successful retry", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new DOMException("timeout", "AbortError")));
    const response = await POST(
      new Request("http://localhost/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "Give me a briefing.",
          context: {
            city: "Delhi",
            aqi: null,
            aqiCategory: "Unavailable",
            pm25: null,
            sensitivity: "general",
            routine: "commute",
          },
        }),
      }),
    );
    expect(response.status).toBe(504);
    expect((await response.json()).source).toBe("fallback");
  });
});
