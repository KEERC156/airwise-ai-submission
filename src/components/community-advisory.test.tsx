import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import CommunityAdvisory from "./community-advisory";

describe("CommunityAdvisory server rendering", () => {
  it("renders both share actions without relying on browser API availability", () => {
    const markup = renderToStaticMarkup(
      <CommunityAdvisory
        city="Delhi"
        aqi={154}
        timestamp="2026-11-24T20:00"
        source="Open-Meteo"
        stale={false}
      />,
    );

    expect(markup).toContain(">Copy advisory</button>");
    expect(markup).toContain("> Share</button>");
  });
});
