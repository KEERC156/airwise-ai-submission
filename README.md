# AIRWISE AI

**Don't just monitor the air. Plan your life around it.**

AIRWISE AI is a PromptWars Challenge 6 prototype for helping families and communities navigate urban air pollution. It combines city-specific Open-Meteo data with deterministic planning tools, optional server-side Gemini explanations, indoor guidance, and transport-emissions estimates.

## What is implemented

- **Understand your air:** city search, current model AQI and pollutants, category labels, source timestamps, and an interactive next-24-hour AQI graph with city-local times, relative highs/lows, min/max, and hover/touch details.
- **Pollutant profile:** individual concentration indicators for available PM2.5, PM10, CO, NO₂, SO₂, and O₃ readings. Missing values stay unavailable; each bar has its own visible numeric scale and does not imply AQI contribution or relative toxicity.
- **Smart Day Planner:** choose an activity, household profile, and preferred local time period to see future city-local AQI windows alongside the interactive forecast. Evidence-backed Plan A/B/C options explain the modeled readings, assumptions, and limitations; lower-AQI periods are not represented as safe-air guarantees.
- **Family Protection Mode:** general adult, child, older adult, pollution-sensitive, and outdoor-worker presets. Profiles are stored locally in this browser and add no sensitive health records or database schema changes.
- **AI Daily Air Briefing:** on-demand Gemini response using current city data, forecast, routine, and household profile. If Gemini is unavailable or its output fails validation, a clearly labeled deterministic briefing is shown instead.
- **What-if transport comparison:** adjust trip distance with a keyboard-accessible slider or numeric input and compare animated horizontal emission bars for car, bus, metro, cycling, and walking using the existing passenger-kilometre factors. Chart motion respects reduced-motion preference. Results are estimates, not AQI or exposure changes.
- **Indoor Air Advisor:** room and condition selections produce practical source-control, ventilation, dust, and filtration suggestions. A metric/imperial room-sizing calculator estimates target purifier CADR from room volume and selected ACH. It is engineering guidance—not indoor monitoring or a guarantee of air quality.
- **Green Impact Passport:** the circular progress ring and completed/remaining count derive from actual completed actions; saved-trip CO₂e differences are recalculated against the car estimate and deduplicated by saved record ID. No synthetic history is charted.
- **Community advisory:** copy or share a city advisory with source time, available AQI, precautions, a sustainable choice, and a non-official-alert disclaimer.
- **Decorative global particle canvas:** one fixed canvas with reduced-motion support and an accessible pause control.

## Technology and architecture

- Next.js App Router, React, TypeScript, and CSS.
- `/api/air-quality` validates upstream geocoding and air-quality data, requests two local forecast days, and returns the city timezone.
- `src/lib/domain.ts`, `src/lib/planner.ts`, `src/lib/indoor-guidance.ts`, and `src/lib/impact-passport.ts` contain deterministic calculations and decision logic.
- `/api/assistant` validates requests, applies request limits, keeps `GEMINI_API_KEY` server-side, and sends only bounded relevant context to Gemini.
- Supabase anonymous auth and RLS remain optional for existing preferences, completed actions, and impact records. Family profiles use separate local browser storage; no migration is required.
- Workspace implementation standards are in [`.github/copilot-instructions.md`](./.github/copilot-instructions.md); current verification evidence and limitations are tracked in [`docs/FINAL_QUALITY_AUDIT.md`](./docs/FINAL_QUALITY_AUDIT.md).

## Run locally

Requirements: Node.js 20.9+, npm.

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The dashboard defaults to New Delhi and never substitutes sample readings when the data source fails.

## Environment variables

Set values in `.env.local` or the deployment environment; do not commit secrets.

- `GEMINI_API_KEY` — optional, server-only AI briefing and assistant.
- `NEXT_PUBLIC_SUPABASE_URL` — optional Supabase project URL.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — optional client-safe publishable/legacy anon key. Never use a service-role key here.

For Supabase persistence, enable anonymous sign-ins and apply [`supabase/migrations/20261120000000_airwise_guest_data.sql`](./supabase/migrations/20261120000000_airwise_guest_data.sql). RLS scopes existing records to the authenticated user. Family profile selection remains local-only.

## Data sources and limitations

- Current and hourly air-quality values come from the Open-Meteo Geocoding and Air Quality APIs. AQI and pollutant values are modeled data, not a local sensor reading. City-local timestamps, data freshness, and missing values are surfaced.
- Gemini is optional and may be unavailable due to configuration, model access, or quota. Rule-based fallback is labeled as such. Briefing outputs must follow required sections and may only repeat numbers supplied by the app.
- AQI planning is general information, not medical advice or a guarantee of safe conditions. Follow official local alerts and clinician guidance for individual health concerns.
- Transport factors are illustrative passenger-kilometre estimates informed by the UK Government's [2024 Greenhouse Gas Conversion Factors](https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2024). Actual emissions vary by vehicle, occupancy, route, and energy mix. Cycling/walking direct-trip estimates omit vehicle manufacture and infrastructure. CO₂e is not a measure of local AQI or personal exposure.
- Indoor recommendations do not measure indoor air. The family preset is local-only and is not a medical profile.
- A complete WCAG 2.2 AA audit, production deployment, and distributed rate limiting are not included.

## Verify

```powershell
npm run lint
npx tsc --noEmit
npm test
npm run build
npm run test:e2e
npm run test:a11y
npm run test:supabase
```

`npm run test:supabase` runs the existing optional two-user RLS smoke test when Supabase environment variables and anonymous sign-in are configured. It does not use a service-role key; created auth identities may remain for authorized admin cleanup.

## 90-second demo

1. Search a city and point out its modeled AQI, category, timestamp, and pollutants.
2. Select a child or sensitive household profile and an activity in the Smart Day Planner.
3. Compare current and lower forecast AQI; call out when no cautious window is available.
4. Generate the on-demand briefing and identify whether it is Gemini or rule-based fallback.
5. Compare a car trip with metro or bus; explain that transport CO₂e is separate from AQI.
6. Select a room and indoor condition to see actionable guidance.
7. Mark a daily action complete, show earned progress, and copy a community advisory.

## Deploy

Deploy to Vercel using the standard Next.js build. Set optional Gemini and Supabase variables in project settings. Configure Supabase anonymous sign-in and apply the migration before expecting cloud persistence. Deployment itself has not been verified by this repository's local checks.
