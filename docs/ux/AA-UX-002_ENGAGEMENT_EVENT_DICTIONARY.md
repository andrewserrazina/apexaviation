# AA-UX-002: Engagement event dictionary and first-party funnel

Human-readable form of `shared/engagement/dictionary.json` (the code reads the JSON; if the two disagree, the
JSON wins and this file is out of date). Issue #401.

## Rules that apply to every event

- **First party only.** Rows go to `public.analytics_events` through the Supabase client already on each
  surface. Never GA4, Meta, Clarity or any other third party. These events do not use `apexTrack()`.
- **Signed-in only.** `profile_id` is taken from the current Supabase session at send time. No session → nothing sent.
  No anonymous rows, no `anon_id`.
- **Typed properties only.** Each property is an enum, boolean, bounded integer, slug
  (`^[A-Za-z0-9][A-Za-z0-9._:/\[\]-]{0,63}$`) or UUID. Undeclared properties are dropped; an invalid declared value
  drops the whole event. No answer text, notes, names, emails, scores or device identifiers.
- **Common properties** added by the core: `schema_version` (1), `platform` (`web`/`ios`/`android`),
  `client_event_id` (random UUID per event, for query-side dedupe), `session_id` (random per page load or app
  launch; not persisted), `app_version` (native).
- **Limits:** 200 events per session; properties ≤ 1 KB; native offline queue ≤ 100 rows, ≤ 7 days old.
- **Kill switch:** web `ENGAGEMENT_MODE` in `site/engagement-events.js`; native `EXPO_PUBLIC_ENGAGEMENT_TRACKING`.
  Both default to `off`. `dry_run` logs to the console only.
- **Never conversions.** No client event means "paid". Purchases are derived in SQL from payment tables.
- **Never readiness.** Viewed, Reviewed and Self-check states are behaviour only; readiness reads `task_evidence`.

## Events

Dedupe scopes: **session** = once per session per key; **consecutive** = skip an immediate repeat of the same key;
**persistent** = once ever per device (localStorage / AsyncStorage, last 500 keys); **none** = every occurrence.

| Event | Platforms | Fires when | Properties (required in bold) | Dedupe |
|---|---|---|---|---|
| `portal_section_viewed` | web | A portal section becomes active **after** access checks (a locked bounce records `dashboard` + `locked_redirect`) | **`section`** (24 section ids), **`entry`** (`initial`/`nav`/`in_app`), `locked_redirect` | session: section |
| `next_action_shown` | web (native later) | Home primary CTA rendered | **`rule_id`**, **`action_type`**, **`surface`** | session: rule_id |
| `next_action_clicked` | web (native later) | Home primary CTA clicked | same | none |
| `learning_content_started` | web, native | Entitled workbook / Ground School module opened | **`content_type`** (`module_workbook`, `ground_school_module`, `study_pack`), **`content_id`** | session: type+id |
| `learning_content_completed` | web, native | Module quiz attempt row **saved** | **`content_type`**, **`content_id`**, **`completion_basis`** (`module_quiz_saved`) | session |
| `practice_session_started` | web, native | Web: Checkride/Rapid Fire launched. Native: `mobile-practice` start returned a session | **`mode`** (client kind), `question_count`, `attempt_id` (native) | none |
| `practice_session_completed` | web, native | `complete_mobile_practice_session()` succeeded and `already_completed` is false | **`mode`** (server attempt mode), **`attempt_id`**, `question_count` | persistent: attempt_id |
| `daily_drill_shown` | native | Today's Drill card rendered for a pending or in-progress drill (impression, not a start). Added in AA-UX-003 | **`drill_id`**, **`surface`** (native_home, native_practice), **`status`** (pending, in_progress) | persistent: drill_id |
| `daily_drill_started` | native | `start_daily_drill_practice_session()` returned a linked, unfinished session. First start only: a later resume is not a new start (AA-UX-003) | **`drill_id`** | persistent: drill_id |
| `daily_drill_completed` | native | The drill's session completed for the first time | **`drill_id`**, `attempt_id` | persistent: drill_id |
| `paywall_viewed` | web, native | Unlock modal opened / native paywall mounted (Home teaser or locked screen) | **`surface`** (`web_unlock_modal`, `native_home_paywall`, `native_locked_state`), `section` | session: surface+section |
| `app_screen_viewed` | native | Expo route focused; value is the file pattern (`practice/session/[sessionId]`), never the id | **`route`** (20 patterns) | consecutive: route |
| `systems_lab_opened`, `systems_lab_lesson_completed` | — | **Existing** Systems Lab events (SL-001). Refused by this module. Self-check, not readiness | — | — |
| `purchase_verified` | — | **Not an event.** SQL over payment tables (see funnel) | — | — |

### `rule_id` values (web Training Plan, `computeTrainingPlan()`)

`class_imminent`, `daily_question`, `free_unlock_checkride_prep`, `free_early_stage_private_instruction`,
`free_first_scenario_unlock`, `weak_category_review_due`, `weak_category_practice`, `weak_category_scenario`,
`all_areas_complete`, `scenario_training`, `other_reviews_due`, `ai_oral_weekly`, `rapid_fire`, and
`fallback_explore` when no task exists. These are additive fields on the existing tasks; the existing
`resume_training_clicked` event and its `task_type` are unchanged.

### Mode values

`practice_session_started.mode` is the client kind: web `checkride` / `rapidfire`; native `adhoc` (Quick, Standard),
`weak_area`, `checkride`, `rapidfire`. `practice_session_completed.mode` is the **server** attempt mode
(`portal_practice_attempts.mode`): web `checkride` / `rapidfire`, native `dpe_questions`. Join start → completion
on `attempt_id` (native) or treat web starts as session-level.

## Relationship to existing events

| Existing | Kept? | Relationship |
|---|---|---|
| `practice_started` / `practice_completed` (apexTrack → GA4 + Meta + DB) | Yes, unchanged | New events are first-party, deduped and typed; the old ones carry `score` and go to third parties |
| `resume_training_clicked`, `first_action_presented` | Yes | `next_action_*` covers every rule, not only the first action |
| `module_quiz_completed` | Yes | `learning_content_completed` adds a stable content id and completion basis |
| `upgrade_prompt_viewed`, `checkride_prep_upgrade_modal_opened` | Yes | `paywall_viewed` is the cross-platform equivalent |
| `registration_completed` | Yes, unchanged | Account created; on instant-access paths it fires **before** payment (validation doc V6). Never a conversion |
| `systems_lab_*` | Yes, SL-001 owned | Referenced, not emitted |

## First-party funnel

Stages for a **signup cohort** (students who created an account in the window):

| # | Stage | Source of truth | Event support |
|---|---|---|---|
| 1 | New signup | `profiles.created_at`, `role='student'`, not excluded | `portal_events.signup` (server) |
| 2 | First meaningful learning action (≤ 7 d) | First of: `task_evidence_sources.recorded_at`, completed `portal_practice_attempts`, completed `daily_drills`, `module_quiz_attempts.completed_at`, `portal_study_activity` row | `learning_content_started`, `practice_session_started` for intent |
| 3 | Return study (a later calendar day, ≤ 14 d) | A stage-2 signal on a date after the first | `portal_section_viewed`, `app_screen_viewed` |
| 4 | Practice completion | `portal_practice_attempts.completed_at` or `daily_drills.status='completed'` | `practice_session_completed`, `daily_drill_completed` |
| 5 | Paid conversion (≤ 30 d) | `checkout_session_attempts.completed_at` (purpose like `%checkride-prep%`) or `portal_access_purchases` or `apple_iap_transactions` (`environment='Production'`, `revoked_at is null`) | `paywall_viewed` only as exposure |

Eligibility and exclusions: `role='student'`; not in the owner-maintained `excluded_profiles` list (QA, staff,
family test accounts); Sandbox IAP excluded; profiles already unlocked before signup date (grants, founders)
reported separately. Anonymous traffic is not part of this funnel; acquisition → signup stays on the existing
`anon_id` / `analytics_identity_map` attribution with the limits in the validation doc (V4).

Minimum cohort size for any rate: 30 students; below that, report counts only.
