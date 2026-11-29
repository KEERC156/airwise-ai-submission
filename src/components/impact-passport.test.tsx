import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ImpactPassport from "./impact-passport";

describe("ImpactPassport rendering", () => {
  it("gives the daily progress indicator an accessible name and value", () => {
    const markup = renderToStaticMarkup(
      <ImpactPassport
        completedActionIds={["plan-commute"]}
        impactRecords={[]}
        dailyActionTarget={3}
        persistenceStatus="Local-only guest mode"
      />,
    );

    expect(markup).toContain('role="progressbar"');
    expect(markup).toContain('aria-label="Daily action completion"');
    expect(markup).toContain('aria-valuetext="1 of 3 daily actions completed"');
  });
});
