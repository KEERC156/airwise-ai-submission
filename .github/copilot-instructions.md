# AIRWISE AI — Workspace Instructions

These rules apply to all implementation, review, and documentation work in this repository. Preserve working behavior and make the smallest complete change relevant to the request.

## Product and data integrity

- AIRWISE AI turns verified environmental information into explainable, personalized decisions: predict, personalize, protect, explain, act.
- Keep recommendations actionable and explain what, why, when, supporting data, alternatives, assumptions, and limitations.
- Reuse existing features and environmental requests; do not duplicate working functionality or add unrelated features.
- Distinguish modeled forecasts from observations; expose source, timestamp, timezone, units, staleness, and missing values where relevant.
- Never fabricate AQI, pollutant readings, history, emissions savings, or medical claims. Do not label lower pollution as safe or claim CO₂e reductions directly lower AQI.
- Use the existing AQI standard and calculations. Treat CADR as an engineering estimate, not an indoor measurement.
- Keep README and `docs/FINAL_QUALITY_AUDIT.md` aligned with actual behavior and verification.

## Code and architecture

- Use strict TypeScript and existing project patterns. Avoid `any`, unnecessary assertions, suppressions, dead code, duplicated business logic, and unnecessary dependencies.
- Keep deterministic calculations independently testable. Validate external input and responses with the existing Zod patterns.
- Handle errors explicitly; do not hide failures with broad catches, silent fallbacks, or success-shaped defaults.
- Preserve functionality outside the requested scope. Do not remove meaningful tests or perform broad refactors without need.
- Prevent stale async updates and clean up listeners, timers, observers, and animation frames.

## Security and privacy

- Keep `GEMINI_API_KEY` server-side; never expose secrets, service-role credentials, tokens, or private identifiers in client code, logs, or reports.
- Keep `.env.local` and other sensitive files out of Git. Do not read, print, or copy secret values.
- Validate and bound request bodies, external inputs, AI context, and output. Treat user input and AI output as untrusted; guard against prompt injection and unsafe HTML.
- Preserve server-side authorization, Supabase RLS, ownership checks, and rate limiting. Use only client-safe Supabase credentials in browser code.
- Do not add migrations, destructive database operations, deployments, or pushes without explicit approval.
- Describe local/process-only safeguards accurately; do not imply they are production-grade or distributed.
- Document security limits honestly and never claim an unperformed security review.

## Efficiency and reliability

- Reuse and deduplicate existing data requests, use explicit cache freshness, and cancel obsolete work when practical.
- Prefer deterministic code for calculations; call Gemini only when needed and bound retries, context, timeouts, and output.
- Minimize client JavaScript and avoid avoidable re-renders or work in animation loops.
- Maintain exactly one global decorative particle canvas and one managed animation loop. Bound particle count and device pixel ratio; pause for hidden tabs and reduced motion; clean up on unmount.
- Preserve usability on slower mobile devices and avoid layout shifts and horizontal overflow.

## Accessibility and Next.js rendering

- Use semantic structure, logical headings, labeled controls, meaningful names, visible focus, keyboard operation, and announced loading/error states.
- Communicate severity with text as well as color. Provide textual alternatives for charts and respect reduced motion.
- Keep decorative canvases `aria-hidden`, non-focusable, and non-interactive.
- Ensure layouts work at 390px and narrower; do not claim WCAG compliance without a full audit.
- Keep server output and the initial client render deterministic. Do not read browser-only APIs during initial rendering when that changes markup.
- Fix real hydration mismatches; never use `suppressHydrationWarning` or disable SSR as a workaround.
- Read the applicable guide in `node_modules/next/dist/docs/` before changing Next.js APIs or conventions.

## Testing and verification

- Add focused tests for new business logic and confirmed regressions; test valid, invalid, boundary, missing, stale, and failure cases as applicable.
- Use existing Vitest and browser tooling. Distinguish mocked tests from live integrations.
- For significant changes, run:
  - `npm run lint`
  - `npx tsc --noEmit`
  - `npm test`
  - `npm run build`
- Run relevant browser, accessibility, dependency, live API, Gemini, and Supabase/RLS checks when available and in scope. Mark unrun checks `NOT VERIFIED`.
- Do not claim a check passed unless it was executed on the final source state. Stop temporary servers started for verification.

## Quality reporting

- Treat code quality, security, efficiency, testing, accessibility, and problem alignment as engineering goals, not numerical scores.
- In `docs/FINAL_QUALITY_AUDIT.md`, record evidence, strengths, weaknesses, and remaining risks using `PASS`, `FAIL`, `PARTIAL`, or `NOT VERIFIED`.
- Do not invent competition scores, Lighthouse values, coverage, performance metrics, compliance, or integration results.
- Keep reports concise, reproducible, and free of credentials or private identifiers.

## Change workflow

- Inspect relevant implementation and tests before editing; consult prior patterns and documentation.
- Prefer surgical changes and focused validation. Preserve unrelated worktree changes and never use destructive Git commands.
- Do not install dependencies, push, deploy, or expand scope without a clear need or authorization.
