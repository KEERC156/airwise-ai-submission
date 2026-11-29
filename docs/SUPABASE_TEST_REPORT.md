# AIRWISE AI Supabase Test Report

**Test date:** 2026-11-20
**Project root:** `D:\Projects\airwise-ai`

## Summary

The configured Supabase project passed anonymous-auth, persistence, input-constraint, and cross-user isolation tests using the publishable key and ordinary anonymous user sessions. No service-role key was used. No migration or destructive SQL was run.

The migration source defines `ENABLE ROW LEVEL SECURITY` and `auth.uid() = user_id` policies for all three tables. Live API tests also confirmed the policies are enforced. The PostgreSQL catalog flag (`pg_class.relrowsecurity`) was not queried directly; the read-only SQL to confirm it independently is included below.

## Environment

| Check | Result |
|---|---|
| Workspace root | `D:\Projects\airwise-ai` |
| `.env.local` at project root | PASS |
| Supabase URL configured | PASS; value not displayed |
| Supabase publishable key configured | PASS; value not displayed |
| `.env.local` ignored by Git | PASS |
| App at `http://localhost:3000` | PASS; HTTP 200 |
| App connected to intended Supabase project | PASS; anonymous auth and all three table operations succeeded against the environment-configured project |
| Credentials or session tokens printed | No |

## Authentication and persistence

| Area | Result | Evidence |
|---|---|---|
| Anonymous sign-in | PASS | Two isolated clients signed in without email or password and received distinct anonymous users. |
| `auth.uid()` ownership | PASS, behaviorally verified | Each anonymous user's inserts passed the ownership policies only with its own `user_id`; cross-owner inserts returned `42501`. User IDs and tokens were not printed. |
| Browser session persistence | PASS | Reloading the application restored its signed-in Supabase state; the footer showed “Synced with your private Supabase account.” |
| Preferences | PASS | The app saved changed preferences; after refresh they loaded from Supabase. Original preference values were restored and verified after another refresh. Invalid sensitivity was rejected with PostgreSQL `23514`. |
| Daily actions | PASS | Marking an action complete survived refresh. Unchecking it also survived refresh; the action was left in its original incomplete state. |
| Impact records | PASS | An 8.6 km bus trip was estimated at 0.903 kg CO₂e, saved, and observed again after refresh. The exact test trip was removed through the app's user-scoped delete action and verified absent. Negative distance was rejected in the UI; a negative database insert was rejected with `23514`. |

## Row Level Security and cross-user tests

The smoke test used separate clients and sessions for User A and User B. It created uniquely identified rows, performed cross-user probes, and deleted only rows created by that run.

| Table | Effective RLS result | User B read A | User B update/delete A | User B insert as A |
|---|---|---:|---:|---|
| `public.user_preferences` | PASS | 0 rows | 0 rows affected | Denied, `42501` |
| `public.completed_actions` | PASS | 0 rows | 0 rows affected | Denied, `42501` |
| `public.impact_records` | PASS | 0 rows | 0 rows affected | Denied, `42501` |

Both users could insert and read their own rows in all three tables. A fresh authenticated client restored User A's session and read the saved preference, action, and impact row, confirming cloud persistence independently of the original client.

The migration file [`20261120000000_airwise_guest_data.sql`](../supabase/migrations/20261120000000_airwise_guest_data.sql) enables RLS on each table and defines `FOR ALL` policies with both `USING (auth.uid() = user_id)` and `WITH CHECK (auth.uid() = user_id)`.

### Optional direct catalog confirmation

The live publishable-key tests verify enforcement, but do not expose PostgreSQL catalog metadata. To directly inspect the RLS flag and installed policy expressions, run this **read-only** query in the Supabase SQL Editor:

```sql
select
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  p.policyname,
  p.cmd,
  p.qual as using_expression,
  p.with_check as check_expression
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
left join pg_policies p
  on p.schemaname = n.nspname
 and p.tablename = c.relname
where n.nspname = 'public'
  and c.relname in ('user_preferences', 'completed_actions', 'impact_records')
order by c.relname, p.policyname;
```

Expect `rls_enabled = true` for all three tables and the `USING`/`WITH CHECK` expressions to restrict rows to `auth.uid() = user_id`.

## Fallback and browser checks

- Aborted Supabase requests produced a visible sync error, changed the footer to **Local-only guest mode**, and left the dashboard usable.
- A simulated failed preference write displayed an error, changed the footer to **Supabase sync failed — change not saved**, and rolled the UI value back. After reconnect and refresh, the database value remained intact.
- A local-only preference edit during the simulated outage did not appear as cloud-synced; reconnecting restored the saved cloud preference.
- Browser console/request logs were checked for API keys, bearer tokens, publishable-key values, and JWT-like strings; none were found.
- Repeated development reloads had exposed duplicate Supabase client instances. Client/session initialization was consolidated to avoid the duplicate-client race.

## Commands executed

| Command | Result |
|---|---|
| `npm run lint` | PASS |
| `npx tsc --noEmit` | PASS |
| `npm test` | PASS — 17 tests |
| `npm run test:supabase` | PASS — two-user live API/RLS matrix, including fresh-client persistence and scoped row cleanup |
| `npm run build` | PASS |
| `git check-ignore -q .env.local` | PASS |

An initial lint attempt flagged CommonJS imports in the new smoke-test script; the script was converted to ESM and lint passed. No database or application secrets were added to output or files.

## Test cleanup and remaining notes

- All table rows created by the CLI RLS tests were removed using their generated IDs and owner filters. The UI-created impact test trip was also removed after refresh verification.
- Four successful CLI smoke-test runs created eight anonymous Auth users in total. Their table rows were cleaned, but the Auth identities remain in Supabase Auth; no service-role key was available or used to delete them. Remove them later only if desired through an authorized Supabase admin workflow.
- The database catalog `relrowsecurity` flag and installed `pg_policies` definitions still need the optional read-only SQL query above for direct catalog confirmation. Behavioral enforcement for all three tables is verified.
- No production migration was run by this test, and no existing user records were deleted or altered beyond restoring the tested preferences to their original values.
