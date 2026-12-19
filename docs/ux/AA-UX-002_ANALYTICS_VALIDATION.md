# AA-UX-002: Analytics validation, Daily Drill investigation and instrumentation plan

Issue #401 (Phase 0 of #399). Audit reviewed: PR #400. Date: 2026-12-18. Status: **draft for owner review**.

Companion files:

| File | Contents |
|---|---|
| this file | What exists, what the numbers mean, Daily Drill finding, identity/attribution limits, the implementation in this PR, test plan, rollout, PR #400 errata |
| `AA-UX-002_ENGAGEMENT_EVENT_DICTIONARY.md` | Event definitions, properties, dedupe rules and the first-party funnel |
| `AA-UX-002_COHORT_QUERIES.sql` | Read-only baseline and cohort queries with windows and exclusions |
| `shared/engagement/dictionary.json` | Machine-readable dictionary used by the code |

## 0. Authority and method

- The owner authorized **read-only** production analytics review (PR #400 comment, 2026-12-18; issue #401). No writes,
  migrations, grants, deployments or instrumentation activation were performed.
- Every production query was an aggregate `SELECT` (or a catalog read of `pg_policies` / `information_schema`).
  No row-level personal data was retrieved or copied into this repo.
- Numbers below are **counts of records**, not users, DAU/MAU or conversion rates, unless stated.

## 1. Current tracking architecture (verified)

| Writer | Destination | Identity | Trust |
|---|---|---|---|
| `apexTrack()` (`site/analytics-events.js:692`, allowlist `:68`) | GA4 + Meta + `analytics_events` | `anon_id` cookie/localStorage (`apex_anon_id`, `:387`), `profile_id` when known | Client: **forgeable** (see §1.1) |
| `logEventOnce()` (portal) | `portal_events` | `profile_id`, RLS `auth.uid() = profile_id` + event allowlist | Client, constrained |
| Edge functions / cron (`send-lifecycle-emails`, `create-free-account`, Stripe webhook) | `analytics_events`, `portal_events` (service role) | `profile_id` | Server |
| Systems Lab `labTracker` (web), `lib/systemsLab/progress.ts` (native) | `analytics_events` | `profile_id` | Client; SL-001 owns this code |
| Native app (other screens) | **nothing** | — | — |

Reliable activity sources (server-written, cannot be faked by a client insert):

| Signal | Table | Notes |
|---|---|---|
| Demonstrated learning | `task_evidence_sources.recorded_at` | Only written by service-role evidence functions (v139) |
| Practice completion | `portal_practice_attempts.completed_at` | Set by `complete_mobile_practice_session()` |
| Drill completion | `daily_drills.status='completed'` | Set in the same transaction as the attempt (v118, v143) |
| Study time | `portal_study_activity` (date, seconds) | Written by study RPCs (v148) |
| Web payment | `checkout_session_attempts.completed_at` (+ `fulfillment_status='succeeded'`), `portal_access_purchases` | Stripe webhook |
| Native payment | `apple_iap_transactions` (`environment`, `revoked_at`) | `mobile-iap-verify-purchase`, App Store notifications |
| Entitlement | `profiles.checkride_prep_unlocked` | No unlock timestamp column: "when" comes from the payment tables |

### 1.1 Findings about the analytics data itself

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| V1 | **`analytics_events` accepts any insert.** Policy "Anyone can log an analytics event" is `INSERT … WITH CHECK (true)` for role `public`; no trigger. Anyone with the public anon key can insert any `event_name` and any `profile_id`. | `pg_policies` (live), `portal/supabase-portal-schema-v39.sql:44` | Client events are behaviour signals only. Revenue, completion and evidence must come from the server tables above. A hardening migration (`profile_id is null or profile_id = auth.uid()`) is **proposed, not included** (no migrations in this issue) |
| V2 | **Most "identified" analytics activity is lifecycle email, not student activity.** 36 of the 44 distinct profiles in 30-day `analytics_events` appear through `activation_email_4_sent`; `portal_events` 30-day rows are almost all email sends (`new_member_activation_day*`, `checkride_upsell_day*`). | Aggregate by event name, 30 d | "44 profiles with events" must not be read as 44 active students |
| V3 | **`profiles.portal_last_active_at` is not a usable activity signal**: 0 students updated in 30 d while 8 students have `portal_study_activity` rows. | Aggregate, 30 d | Use study activity / evidence, not this column |
| V4 | **1,020 anon ids ≠ 1,020 people.** `apex_anon_id` is per browser (cookie on `.apexaviationtx.com`, ~13 months), so one person on phone + laptop is two ids; cleared cookies mint new ids; bots that run JS also get ids. 837 anon ids fired `landing_page_viewed`. No bot filter exists in `analytics-events.js`. | `site/analytics-events.js:355-392` | Report anonymous traffic as "browser ids", never people |
| V5 | **Admin/test traffic is mixed in.** 1 admin profile generated 25 of the 30-day identified events; 1 of the 5 Daily Drill profiles is non-student; both Apple IAP rows are `Sandbox`. There is no `is_test` flag. | Aggregates | Cohort queries exclude `role <> 'student'`, Sandbox IAP and an owner-maintained exclusion list |
| V6 | **`registration_completed` on instant-access paths fires before payment**, once `create-checkout-session` returns a URL (the account exists, payment not yet taken). | `site/portal-login.html:771`, `:817`; `apex-advantage-mock-oral.html:849`; `apex-advantage-private-instruction.html:799` | It is a true *account* creation but must never be read as a *purchase*. Not changed here (would alter live funnels); the new design never uses it as a conversion. Recommend renaming the property semantics in a separate SEO-01 follow-up |
| V7 | **Native app emits no product analytics** apart from Systems Lab milestones. | `mobile-expo/lib/systemsLab/progress.ts:33` is the only writer | Native funnels can only use server tables until this PR is switched on |
| V8 | **Web and native create practice attempts at different times.** Web inserts `portal_practice_attempts` only at the end of a session (`portal-stable.js` practice summary); native creates it at start (`mobile-practice` `start`). | Code | "Attempts started" from the table is native-only; web starts are visible only through the new `practice_session_started` event |
| V9 | **No consent mechanism; privacy policy names GA4, Meta and Clarity but not first-party in-portal learning events.** | `site/privacy.html:146-171` | [D] owner/legal: update the policy (and App Store privacy label for native) before switching the new events on |

## 2. Daily Drill completion: investigation

Issue #401 reported 5 `daily_drills` records in 30 days across 3 profiles, 0 with `completed_at`. Read-only checks:

| Check | Result |
|---|---|
| All-time by status | `completed` 4 (all with `started_at`, `completed_at` and a linked attempt) · `in_progress` 2 · `pending` 15 |
| Last 30 d (`created_at`) | `pending` 3 (2 profiles), `in_progress` 1 (1 profile), `completed` 0 |
| Completed drills whose `completed_at` equals the linked attempt's `completed_at` | 4 of 4 |
| `in_progress` drills whose linked attempt is already complete | 0 |
| Last drill completion | 2026-10-15 |
| Drill profiles that are not students | 1 |

**How completion works** (code): `get_or_create_daily_drill()` (v115) **creates the row when the app fetches today's
drill** — Home does this on load (`hooks/useHomeDrill.ts` → `mobile-daily-drill` default action). So a `pending`
row means *offered*, not *started*. `start_daily_drill_practice_session()` (v118) links an attempt and sets
`in_progress`; `complete_mobile_practice_session()` (v118, carried into v143) marks the linked drill `completed`
in the same transaction.

**Conclusion.** The completion logic works: every historical completion is consistent with its attempt, and no
drill is stuck behind a completed attempt. The 30-day "0 completed" is 3 drills offered and never started plus 1
started and not finished, from 2–3 profiles, one of them non-student. That is **too small to call drop-off**, and
the old metric conflated "offered" with "started". The new events separate the steps: Home render → `daily_drill_started`
(linked session exists) → `daily_drill_completed` (first completion only). Server truth stays in `daily_drills`.

## 2a. Server-truth baseline (aggregate, read-only, run 2026-12-18)

From `AA-UX-002_COHORT_QUERIES.sql`. No exclusion list was applied beyond `role = 'student'`, because the owner has
not supplied QA account ids yet; treat every figure as an upper bound.

| Query | Result |
|---|---|
| Q3 active students (any server learning signal) | **3** in 7 d · **8** in 30 d |
| Q2 identified 30 d `analytics_events` | student client behaviour: 87 rows / 10 profiles · student system/email rows: 44 / 37 profiles · admin: 25 / 1 |
| Q5 practice attempts, 12 weeks | 12 attempts, about 7 web (zero duration) and 5 native (heuristic) |
| Q9 rows carrying `schema_version` | **0** (clean "before" state for the merge check) |

Q6 signup cohorts (students, by signup month; learning = evidence, completed practice/drill, saved module quiz or
study time; paid = verified payment within 30 d):

| Month | Signups | Learned ≤ 7 d | Returned ≤ 14 d | Practice completed ≤ 30 d | Paid ≤ 30 d |
|---|---|---|---|---|---|
| 2026-07 | 67 | 9 | 6 | 1 | 7 |
| 2026-08 | 66 | 14 | 2 | 2 | 6 |
| 2026-09 | 110 | 16 | 6 | 4 | 5 |
| 2026-10 | 56 | 6 | 0 | 3 | 4 |
| 2026-11 | 7 | 0 | 0 | 0 | 0 |
| 2026-12 (partial) | 2 | 1 | 0 | 0 | 0 |

How to read this: monthly cohorts are small, and November/December are below the 30-student threshold, so report
counts only. "Learned" leaves out Question of the Day and scenario "studied" ticks, because those are
student-writable (`portal_question_progress`, `portal_scenario_progress`), so real engagement is understated. Paid
includes instant-access purchasers, who pay at signup. This is a baseline to compare against, not a finding about
behaviour.

## 3. What this PR implements

All of it is inert until switched on.

| Piece | File | Notes |
|---|---|---|
| Dictionary | `shared/engagement/dictionary.json` | Single source for web and native |
| Core | `shared/engagement/core.js` (+ `core.d.ts`) | Validation, dedupe, kill switch, rate cap, offline queue; no I/O |
| Web copy | `site/engagement-core.js` (generated by `scripts/sync-engagement-web.mjs`) | Test fails if it drifts |
| Web adapter | `site/engagement-events.js` | **`ENGAGEMENT_MODE = 'off'`**; `?apx_engagement=dry_run` logs only; no URL override to `on` |
| Web wiring | `site/portal-stable.js` (≈ 40 lines), `site/portal.html` (2 script tags) | section views, next action, practice, module workbook, paywall; Training Plan tasks gain `ruleId`/`actionType` |
| Native adapter | `mobile-expo/lib/engagement/index.ts` | `EXPO_PUBLIC_ENGAGEMENT_TRACKING` unset = off; offline queue in AsyncStorage |
| Native wiring | `_layout.tsx` (screens), `practice/index.tsx`, `useAdHocPracticeSession.ts`, `useDrillSession.ts`, `useModuleQuiz.ts`, `ground-school/[moduleId].tsx`, `CheckridePrepPaywall.tsx`, Home (surface prop) | |
| Tests | `portal/test/engagementTracking.test.js` (29), `mobile-expo/test/engagement.test.ts` (11) | |

Not included (each needs separate approval): migrations or grants (V1 hardening, an `is_test` flag, a
`client_event_id` unique index), server-side events in edge functions, GA4/Meta forwarding, native
`next_action_*` (needs the Phase 3 resolver), any change to existing events, Systems Lab files.

## 4. Test plan

| Requirement (#401 §6) | Automated | Manual before switching on |
|---|---|---|
| Duplicate prevention | Session / consecutive / persistent dedupe; completion counted once across page loads and app restarts; rate cap | Reload portal on a section; finish a drill twice (replay) |
| No PII | Undeclared props dropped; slug/uuid/enum/int/bool only; email or free text in a slug rejected; dictionary has no PII-like names; wiring passes no score/answer/identity | Inspect 20 dry-run payloads in the console |
| No failed-checkout conversion events | Dictionary has no client purchase/checkout/registration event; `purchase_verified` is server-derived only | — |
| Completion only after success | Static checks: practice requires `!rpcRes.error && !row.already_completed`; module completion after the save's error return; native hooks check `already_completed` | Force an RPC failure in dev; confirm no completion event |
| Web/native parity | Same core and dictionary; section enum = `portal.html` sections; route enum = Expo `app/(app)` files; web-only events refused on native | Same student, both clients, compare event names |
| Offline replay | Queue on failure, replay once, same `client_event_id`, only for the same profile, expiry after 7 days | Airplane mode on device, study, reconnect |
| Analytics failure never blocks studying | Tracker never throws/rejects when auth, storage or insert throw; call sites are fire-and-forget | Block `analytics_events` in devtools; complete a session |
| Kill switch | `off` touches no storage/network (web and native); default asserted in a test; no URL override to `on` | Preview deploy: zero new rows |
| Accessibility / performance | No UI changes; web scripts ≈ 22 KB unminified (≈ 7 KB gzip est.), loaded before `portal-stable.js`; with the switch off they only define functions; inserts are async | Lighthouse on `/portal` before/after: no LCP regression |
| SL-001 separation | No Systems Lab file references the module | `git diff --name-only main` shows no `site/systems-lab/`, `test/systems-lab/` or `docs/systems-lab-*` |

## 5. Rollout (each step needs owner approval)

1. Review and merge with both switches off. Cloudflare branch previews use the production Supabase project, so `off`
   is what keeps previews from writing rows. Verify zero `schema_version`-tagged rows after merge.
2. Privacy policy and App Store privacy-label update (V9).
3. Web `dry_run` QA on a preview (`?apx_engagement=dry_run`).
4. Web `on` (one-line change to `ENGAGEMENT_MODE`), watch for 7 days with `AA-UX-002_COHORT_QUERIES.sql` Q9 (coverage) and Q10 (volume).
5. Native: set `EXPO_PUBLIC_ENGAGEMENT_TRACKING=on` in an EAS build; TestFlight first.

Rollback: set the mode back to `off` (web: one line; native: env + build). Rows already written can be ignored
by filtering `properties->>'schema_version'`; deleting them would be a production write and needs approval.

## 6. SL-001 coordination

SL-001 (#397 / PR #398, branch `claude/sl001-engine-diagnose`) changes only `site/systems-lab/**`,
`test/systems-lab/**` and `docs/systems-lab-v0.2/**`. This PR touches none of those. Systems Lab keeps its own
`systems_lab_*` events; the dictionary lists `systems_lab_opened` and `systems_lab_lesson_completed` as
existing, non-client events, so this module refuses them and cannot double-count. Lab results stay self-checks,
never readiness evidence.

## 7. Errata for the AA-UX-001 audit (PR #400)

| Audit statement | Correction |
|---|---|
| §2.3 / F6: native locked tabs show a generic `LockedState` "with no purchase path" | Wrong. `LockedState` renders `CheckridePrepPaywall` (`components/StateViews.tsx:70-76`), so locked tabs do offer Apple IAP |
| §6 / F12: "native: only `systems_lab_*` milestones" | Confirmed (V7) |
| Measurement plan B1–B5 | Superseded by `AA-UX-002_COHORT_QUERIES.sql`; B3 needs the payment tables (no unlock timestamp exists) |
| Measurement plan §1 rule 2 | Confirmed by V1 (live policy is `WITH CHECK (true)`) |
| Event names `next_action_presented`, `iap_purchase_verified`, `daily_drill_completed` (server) | Renamed to issue #401's list: `next_action_shown`; purchases are server-derived in SQL, not events |
