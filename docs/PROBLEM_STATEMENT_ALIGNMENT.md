# AIRWISE AI - Problem Statement Alignment

This matrix traces the challenge requirements to implemented features and actual verification evidence.

| Requirement | Implemented feature | Source files | Verification | Status / limitation |
|---|---|---|---|---|
| A. Location-aware environmental intelligence | City search and Open-Meteo AQI/pollutant/forecast data with timezone and freshness | `src/components/air-quality-section.tsx`, `src/app/dashboard.tsx`, `src/app/api/air-quality/route.ts`, `src/components/aqi-forecast-chart.tsx`, `src/components/pollutant-dashboard.tsx` | 72 Vitest tests, mocked Playwright city-change tests, live API smoke where available | PASS — modeled data is labeled as such; sensor coverage is not claimed |
| B. Winter smog and urban pollution guidance | AQI categories, forecast windows, pollutant context, cautious routines | `src/lib/domain.ts`, `src/lib/planner.ts`, `src/components/smart-day-planner.tsx` | 72 Vitest tests and desktop/mobile Playwright workflows | PASS — thresholds are cautious heuristics, not guarantees |
| C. Personalized household/lifestyle recommendations | Routine sensitivity and household presets | `src/app/dashboard.tsx`, `src/lib/planner.ts`, `src/lib/family-profile.ts` | Vitest planner/persistence tests and browser controls | PASS — local-only profile; no medical profile |
| D. Low-emission daily routines | Plan A/B/C, indoor source control, community and transport choices | `src/lib/planner.ts`, `src/components/smart-day-planner.tsx`, `src/app/dashboard.tsx` | Decision-plan unit tests and browser checks | PASS — alternatives and assumptions are shown |
| E. Practical indoor air improvements | Room/condition advice and metric/imperial CADR estimate | `src/lib/indoor-guidance.ts`, `src/lib/cadr.ts`, `src/components/indoor-air-advisor.tsx` | 72-test suite includes CADR and indoor guidance tests | PASS — explicitly an engineering estimate, not indoor measurement |
| F. Sustainable transport alternatives | Car/bus/metro/cycling/walking emissions comparison | `src/lib/domain.ts`, `src/lib/visualization-data.ts`, `src/app/dashboard.tsx` | Emissions and visualization unit tests plus browser chart checks | PASS — no claim that CO2e changes AQI |
| G. Explanation of environmental impact | Source, timestamp, timezone, uncertainty, plan evidence cards, transport emissions | `src/lib/planner.ts`, `src/components/smart-day-planner.tsx`, `src/components/community-advisory.tsx` | Decision evidence and chart text-alternative tests | PASS — fabricated health or exposure outcomes are not used |
| H. Meaningful GenAI integration | Gemini daily briefing and Ask Airwise grounded in bounded supplied context | `src/app/api/assistant/route.ts`, `src/lib/briefing-validation.ts`, `src/components/smart-day-planner.tsx`, `src/app/dashboard.tsx` | 12 route tests and one real Gemini smoke request | PASS/PARTIAL — live success verified once; upstream failure has labeled deterministic fallback |
| I. Family protection | Family household presets and Plan A/B/C | `src/lib/planner.ts`, `src/lib/family-profile.ts`, `src/app/dashboard.tsx` | Planner and browser tests | PASS — advisory-only, no medical claims |
| J. Community-level practical guidance | Shareable/copyable community advisory | `src/lib/community-advisory.ts`, `src/components/community-advisory.tsx` | Community component tests and browser suite | PASS — clearly not an official alert |
| K. Explainable recommendations and alternatives | What/why/when/evidence/alternatives/assumptions in decision plans | `src/lib/planner.ts`, `src/components/smart-day-planner.tsx` | Planner unit tests and browser accessibility workflow | PASS |
| L. Accurate environmental data and assumptions | Zod validation, source timestamps, stale/missing handling, CADR limitations | `src/app/api/air-quality/route.ts`, `src/lib/domain.ts`, `src/lib/cadr.ts` | Live API, unit, and browser mocked tests | PASS/PARTIAL — external source and Gemini availability remain dependencies |

## Verification commands

```powershell
npm test
npm run test:e2e
npm run test:supabase
npm run lint
npx tsc --noEmit
npm run build
npm audit --omit=dev
```

The 2026-11-27 follow-up passed 72 Vitest tests across 12 files and 13 desktop/mobile Playwright checks; one desktop-only touch-target check was skipped by its viewport guard. The assistant and air-quality APIs were mocked in those browser tests. See [FINAL_QUALITY_EXCELLENCE_REPORT.md](./FINAL_QUALITY_EXCELLENCE_REPORT.md) for the full verification scope and limitations.
