import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("major application sections have no axe violations", async ({ page }) => {
  test.setTimeout(60_000);
  await page.route("**/api/air-quality?*", async (route) => {
    await route.fulfill({
      json: {
        location: {
          name: "New Delhi",
          region: "Delhi",
          country: "India",
          latitude: 28.6139,
          longitude: 77.209,
          timezone: "Asia/Kolkata",
        },
        current: {
          time: "2026-11-25T12:00",
          aqi: 155,
          pm25: 89.2,
          pm10: 90.3,
          co: 1243,
          no2: 66.2,
          so2: 34.9,
          o3: 21,
        },
        hourly: Array.from({ length: 24 }, (_, index) => ({
          time: `2026-11-25T${String(index + 12).padStart(2, "0")}:00`,
          aqi: 155 - index * 2,
          pm25: 89.2 - index,
        })),
        source: "Open-Meteo Air Quality API",
      },
    });
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Today, at a glance" })).toBeVisible();

  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations, JSON.stringify(results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    nodes: violation.nodes.map((node) => node.target),
  })))).toEqual([]);
});
