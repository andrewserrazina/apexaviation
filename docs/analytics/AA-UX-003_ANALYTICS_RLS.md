# AA-UX-003: `analytics_events` ingestion hardening (v187)

Issue #404, deliverable 1. Follows #401 / draft PR #403.
**Status: prepared and tested. Not applied.** Nothing here changes production until the owner approves applying v187.

## 1. What is wrong today (verified read-only, 2026-12-19)

| Check | Live value | Risk |
|---|---|---|
| INSERT policy | `Anyone can log an analytics event`, role `public`, `WITH CHECK (true)` | Anyone with the public anon key can insert rows as **any `profile_id`**. |
| `created_at` | client-settable | Rows can be backdated or future-dated into any report window. |
| Server-only events | accepted from clients | `activation_email_N_sent`, `checkout_recovery_N_sent`, `checkout_abandoned`, `checkout_recovered`, `seven_day_active_user` feed the activation and recovery KPI RPCs and can be inflated. |
| Grants | anon/authenticated: SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER | UPDATE/DELETE/SELECT are blocked by RLS. TRUNCATE is **not** governed by RLS; it is only unreachable because PostgREST doesn't expose it. |
| Triggers | none | |
| Size | max event name 39 chars, anon_id 36, properties 813 bytes (21,559 rows) | No caps exist. |

No metric of record depends on these rows: revenue comes from payment tables (v153), and readiness from `task_evidence`. But identified engagement, activation and email KPIs do, and AA-UX-002 would add more.

## 2. Every writer, and what v187 does to it

| Writer | Role | Events | `profile_id` | After v187 |
|---|---|---|---|---|
| `create-free-account` | service_role | `activation_email_1_sent` | new user | unchanged (trusted) |
| `send-lifecycle-emails` | service_role | `activation_email_N_sent`, `checkout_abandoned`, `checkout_recovery_N_sent`, `seven_day_active_user` | recipient | unchanged (trusted) |
| `stripe-webhook` | service_role | `checkout_recovered` | buyer | unchanged (trusted) |
| `create-checkout-session` | service_role | `checkout_session_create_failed` | none | unchanged |
| `apexTrack()` (site, ~150 events, incl. web Systems Lab) | anon key | funnel events | `member.id` / first-login claimant | own id: **kept** |
| `readiness-assessment.html` | anon key | `readiness_*` | `currentProfileId` (set only from an authenticated session) | own id: **kept** |
| `portal-login.html` after `create-free-account` | anon key, **no session yet** | `registration_completed` | new profile | **kept** by rule (c) below |
| `purchase_completed` on browser success pages | anon key | intent only | member or none | **kept**; v146 session_id dedupe unchanged |
| mobile-expo Systems Lab progress | authenticated | `systems_lab_*` | verified session user | **kept** |
| AA-UX-002 engagement (#403, switched off) | authenticated | 11 events | session user | **kept**; now idempotent by `client_event_id` |
| `MockOralAssessment.jsx` (staff portal) | authenticated **instructor/admin** | `mock_oral_session_started/completed` | the **student** | **kept** by rule (b) |
| Database functions | | none write analytics_events | | |

`portal/test/analyticsWriterInventory.test.js` re-derives this table from the code on every test run. It fails if:
- a writer attaches a profile the rule would drop;
- a client sends a server-only event;
- an edge function stops using the service-role client.

## 3. Design

1. **Claim rule:** `public.analytics_profile_claim_allowed(event, profile)`, a SECURITY DEFINER function that returns only a boolean. A client may attach a `profile_id` only when one of these holds:
   - a) it is its own `auth.uid()`;
   - b) the caller is staff (`is_staff()`: admin or instructor) and the event is `mock_oral_session_started` or `mock_oral_session_completed`;
   - c) the event is `registration_completed`, there is no session, the profile is a student created in the last 15 minutes, and that profile has no `registration_completed` row yet. This keeps the post-signup event without letting anyone attach events to established accounts.
2. **Normalising BEFORE INSERT trigger.** This is SECURITY INVOKER, so `current_user` tells trusted roles from client roles; it does nothing for service_role or the owner. For `anon` and `authenticated` it:
   - forces `created_at = now()`;
   - **drops** a disallowed `profile_id` instead of rejecting the row, and marks it `properties.profile_claim_dropped = true` (a tracking call never errors and the anonymous event still counts);
   - makes `properties.profile_id` agree with the column (apexTrack copies it into properties).
3. **Policy** `Clients log analytics events without impersonation` (`TO anon, authenticated`) applies the same claim rule as defence in depth, plus:
   - an event-name format check (`^[a-z0-9_]{1,64}$`);
   - rejection of server-only names;
   - `anon_id` ≤ 64 characters;
   - properties must be an object of ≤ 4 KB.
   Postgres evaluates `WITH CHECK` after BEFORE triggers, so a dropped claim passes. If the trigger were ever removed, the policy would reject the row instead.
4. **Grants:** anon keeps INSERT only. authenticated keeps INSERT and SELECT; SELECT is still admin-only through the existing policy.
5. **Idempotency:** a partial unique index on `properties->>'client_event_id'`. No current row has that key, so building the index cannot fail. Data-integrity notes are in #403's follow-up doc.

**Not done, deliberately:**
- No server-side ingestion endpoint. A trigger plus policy gives the same guarantee with no new code path and no edge-function deploy.
- No tracked copy in `supabase/migrations/`. In case a Supabase GitHub integration applies that folder on merge, the tracked copy should be added in the same change that the owner approves for apply.
- `anon_id` stays forgeable. It is a browser cookie and can't be verified; it is never treated as identity.

## 4. Tests

`portal/test/analyticsEventsIngestion.pglite.test.js` runs real Postgres (pglite) against a fixture copied from the live definitions. It covers:
- the pre-v187 forgery (baseline);
- anon: ordinary events kept, claims dropped and flagged, server time forced, the post-signup registration kept once, old or non-student claims dropped, server-only events rejected, size/format caps, and no UPDATE, DELETE, TRUNCATE or SELECT;
- authenticated: own events kept; claims on other students dropped; instructor/admin mock oral kept and nothing broader; office manager not treated as staff; admin read kept; student read denied; trigger can't be disabled;
- service_role: lifecycle, recovery and seven-day rows untouched, and backfill timestamps kept;
- `client_event_id` duplicates rejected with `23505`, and the v146 purchase dedupe kept;
- re-running is idempotent;
- the rollback restores the exact pre-v187 policies, grants, indexes and triggers.

## 5. Apply runbook

See **`AA-UX-003_V187_DEPLOYMENT_PLAN.md`**: pre-checks with their 2026-12-19 results, hand apply (not through the GitHub integration), the rolled-back verify script, watch queries, rollback and the tracked-copy follow-up.

The engagement client's `23505` handling (#408, now part of #403) is **not** a prerequisite. While the switches are off, no client sends `client_event_id`, and production has 0 rows carrying it.

## 6. Owner decisions (issue #404, comment 7873578121)

- **D1, apply v187:** recommended first, ahead of v188. Not applied: it needs the owner to run the plan.
- **D2, 15-minute signup window:** **approved temporarily**. Follow-up: log `registration_completed` server-side from `create-free-account`, then remove the window.
- **D3, office managers and mock oral:** not addressed in the decisions. v187 keeps instructors and admins only (`is_staff()`). Production has had 0 mock oral events in the last 60 days, so nothing current is affected.

## 7. Read-only verification queries

```sql
select policyname, cmd, roles, with_check from pg_policies where tablename = 'analytics_events';
select grantee, string_agg(privilege_type, ',' order by privilege_type)
  from information_schema.role_table_grants
 where table_name = 'analytics_events' and grantee in ('anon','authenticated') group by 1;
select tgname from pg_trigger where tgrelid = 'public.analytics_events'::regclass and not tgisinternal;
-- after apply: dropped claims per day and event
select created_at::date d, event_name, count(*)
  from public.analytics_events where properties ? 'profile_claim_dropped'
 group by 1, 2 order by 1 desc, 3 desc;
```
