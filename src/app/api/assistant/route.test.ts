import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const originalKey = process.env.GEMINI_API_KEY;

const validAssistantBody = {
  message: "Give me a briefing.",
  context: {
    city: "Delhi",
    aqi: 90,
    aqiCategory: "Moderate",
    pm25: 31,
    sensitivity: "general",
    routine: "commute",
  },
};

let requestSequence = 0;

function makeAssistantRequest(
  body: unknown = validAssistantBody,
  clientIp = `assistant-test-${++requestSequence}`,
  origin?: string,
) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "CF-Connecting-IP": clientIp,
  };
  if (origin !== undefined) headers.Origin = origin;

  return new Request("http://localhost/api/assistant", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

function makeRawAssistantRequest(
  body: string,
  clientIp = `assistant-test-${++requestSequence}`,
) {
  return new Request("http://localhost/api/assistant", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "CF-Connecting-IP": clientIp,
    },
    body,
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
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

  it("rejects an origin that cannot be parsed", async () => {
    const response = await POST(
      makeAssistantRequest(validAssistantBody, undefined, "http://[invalid"),
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: "This request origin is not allowed.",
    });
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

  it.each([
    [
      "messages longer than the limit",
      { ...validAssistantBody, message: "x".repeat(2001) },
    ],
    [
      "forecasts longer than the limit",
      {
        ...validAssistantBody,
        context: {
          ...validAssistantBody.context,
          forecast: Array.from({ length: 9 }, (_, index) => ({
            time: `2026-11-24T${String(index).padStart(2, "0")}:00`,
            aqi: 50,
          })),
        },
      },
    ],
  ])("rejects %s", async (_description, body) => {
    const response = await POST(makeAssistantRequest(body));
    const result = await response.json();

    expect(response.status).toBe(400);
    expect(result.error).toBe(
      "Check your message and preferences, then try again.",
    );
  });

  it("rejects malformed JSON request bodies", async () => {
    const response = await POST(makeRawAssistantRequest("{"));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "Request body must be valid JSON.",
    });
  });

  it("rejects a request with no body", async () => {
    const response = await POST(
      new Request("http://localhost/api/assistant", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "CF-Connecting-IP": `assistant-test-${++requestSequence}`,
        },
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "Request body must be valid JSON.",
    });
  });

  it("returns a clear validation response when reading the request body fails", async () => {
    const request = makeRawAssistantRequest("{}");
    Object.defineProperty(request, "body", {
      configurable: true,
      value: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.error(new Error("stream read failed"));
        },
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "Request body could not be read.",
    });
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

  it("uses an HTTP-date Retry-After value before retrying", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(null, {
            status: 503,
            headers: { "Retry-After": new Date(Date.now() - 1000).toUTCString() },
          }),
        )
        .mockResolvedValueOnce(
          Response.json({
            candidates: [{ content: { parts: [{ text: "Try a short walk." }] } }],
          }),
        ),
    );

    const response = await POST(makeAssistantRequest());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ answer: "Try a short walk." });
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2);
  });

  it("uses the exponential retry delay when Retry-After is invalid", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(Math, "random").mockReturnValue(0);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 503,
          headers: { "Retry-After": "not-a-date" },
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          candidates: [{ content: { parts: [{ text: "Try a short walk." }] } }],
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(makeAssistantRequest());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ answer: "Try a short walk." });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("falls back rather than waiting when Retry-After exceeds the remaining budget", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(null, {
        status: 503,
        headers: { "Retry-After": "12" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(makeAssistantRequest());
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.source).toBe("fallback");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns a generic fallback after retrying persistent Gemini 500 errors", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(null, {
        status: 500,
        headers: { "Retry-After": "0" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(makeAssistantRequest());
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body).toEqual({
      error: "The assistant could not complete that request. Please try again.",
      source: "fallback",
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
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

  it("returns a safe fallback for a Gemini 401 response", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(makeAssistantRequest());
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body).toEqual({
      error: "Gemini authentication failed. Check the server API key configuration.",
      source: "fallback",
    });
    expect(JSON.stringify(body)).not.toContain("test-key");
    expect(fetchMock).toHaveBeenCalledTimes(1);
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

  it("retries connection failures and returns a fallback after the final attempt", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(Math, "random").mockReturnValue(0);
    const fetchMock = vi.fn().mockRejectedValue(new Error("connection reset"));
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(makeAssistantRequest());
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body).toEqual({
      error: "The assistant could not connect right now. Please try again.",
      source: "fallback",
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("stops retrying when a connection failure would exceed the overall timeout", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(Math, "random").mockReturnValue(0);
    const fetchMock = vi.fn().mockRejectedValue(new Error("connection reset"));
    vi.stubGlobal("fetch", fetchMock);
    const request = makeAssistantRequest();
    vi.spyOn(Date, "now")
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(11_750)
      .mockReturnValue(11_750);

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body).toEqual({
      error: "Gemini is temporarily unavailable. Rule-based guidance is shown instead.",
      source: "fallback",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns a timeout when the overall budget is exhausted before a retry", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(null, { status: 503, headers: { "Retry-After": "0" } }),
      );
    vi.stubGlobal("fetch", fetchMock);
    const request = makeAssistantRequest();
    vi.spyOn(Date, "now")
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0)
      .mockReturnValue(12_001);

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(504);
    expect(body).toEqual({
      error: "The assistant timed out. Please try again.",
      source: "fallback",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("aborts a Gemini request when its per-attempt timer expires", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.useFakeTimers();
    let markFetchStarted!: () => void;
    const fetchStarted = new Promise<void>((resolve) => {
      markFetchStarted = resolve;
    });
    const fetchMock = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          markFetchStarted();
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("timeout", "AbortError"));
          });
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const pendingResponse = POST(makeAssistantRequest());
    await fetchStarted;
    await vi.advanceTimersByTimeAsync(5_000);
    const response = await pendingResponse;
    const body = await response.json();

    expect(response.status).toBe(504);
    expect(body.source).toBe("fallback");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns a safe error when Gemini responds with malformed JSON", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response("{invalid", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(makeAssistantRequest());
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body).toEqual({
      error: "The assistant returned an unreadable response. Please try again.",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns a safe error when Gemini's response does not match the schema", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          candidates: [{ content: { parts: [{ text: 64 }] } }],
        }),
      ),
    );

    const response = await POST(makeAssistantRequest());
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body).toEqual({
      error: "The assistant returned an empty response. Please try again.",
    });
  });

  it("rejects a valid Gemini response that contains no text", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          candidates: [{ content: { parts: [{}] } }],
        }),
      ),
    );

    const response = await POST(makeAssistantRequest());
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body).toEqual({
      error: "The assistant returned an empty response. Please try again.",
    });
  });

  it("rejects a duplicate request while the matching Gemini request is in flight", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    let markFetchStarted!: () => void;
    const fetchStarted = new Promise<void>((resolve) => {
      markFetchStarted = resolve;
    });
    let resolveGemini!: (response: Response) => void;
    const pendingGeminiResponse = new Promise<Response>((resolve) => {
      resolveGemini = resolve;
    });
    const fetchMock = vi.fn(() => {
      markFetchStarted();
      return pendingGeminiResponse;
    });
    vi.stubGlobal("fetch", fetchMock);

    const clientIp = "assistant-in-flight-test";
    const originalRequest = POST(
      makeAssistantRequest(validAssistantBody, clientIp),
    );
    await fetchStarted;

    const duplicateResponse = await POST(
      makeAssistantRequest(validAssistantBody, clientIp),
    );
    expect(duplicateResponse.status).toBe(409);
    expect(await duplicateResponse.json()).toEqual({
      error: "This request is already in progress. Please wait for it to finish.",
      source: "fallback",
    });

    resolveGemini(
      Response.json({
        candidates: [{ content: { parts: [{ text: "Air quality briefing." }] } }],
      }),
    );
    const response = await originalRequest;

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ answer: "Air quality briefing." });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
