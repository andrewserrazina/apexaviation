# AA-UX-003: non-writing engagement analytics dry run, results

Issue #404, step 8. Run on 2026-12-19 against this branch (#403 with #408 merged in).
- **Command:** `node scripts/engagement-dry-run.mjs`.
- **CI:** `portal/test/engagementDryRun.test.js` runs the same check on every PR.

## What was exercised

- **Web:** the shipped `site/engagement-core.js` and `site/engagement-events.js`, loaded in jsdom exactly as `portal.html` loads them. A recording stand-in replaced the Supabase client and `fetch`, so any write attempt would be counted, never sent.
- **Native:** the same shared core with `platform: 'ios'` and the native options (persistent storage, offline queue on).
- **Payloads:** every dictionary event, using valid example payloads plus hostile extra fields (email, name, answer text, notes, score, another profile id). Each event was sent twice to exercise dedupe, and a runaway loop exercised the rate cap.

**Nothing touched production.** Nothing contacted Supabase, Google, Meta or Clarity.

## Results

Result: **PASS**. 79/79 checks passed; writes attempted: **0**. Dictionary schema_version 1.

| Platform | Event | 1st call | Repeat call | Keys | Bytes |
|---|---|---|---|---|---|
| web | `portal_section_viewed` | dry_run | skipped:duplicate | 7 | 209 |
| web | `next_action_shown` | dry_run | skipped:duplicate | 7 | 222 |
| web | `next_action_clicked` | dry_run | dry_run | 7 | 222 |
| web | `learning_content_started` | dry_run | skipped:duplicate | 6 | 207 |
| web | `learning_content_completed` | dry_run | skipped:duplicate | 7 | 246 |
| web | `practice_session_started` | dry_run | dry_run | 7 | 236 |
| web | `practice_session_completed` | dry_run | skipped:duplicate | 7 | 236 |
| web | `paywall_viewed` | dry_run | skipped:duplicate | 6 | 200 |
| ios | `next_action_shown` | dry_run | skipped:duplicate | 8 | 246 |
| ios | `next_action_clicked` | dry_run | dry_run | 8 | 246 |
| ios | `learning_content_started` | dry_run | skipped:duplicate | 7 | 231 |
| ios | `learning_content_completed` | dry_run | skipped:duplicate | 8 | 270 |
| ios | `practice_session_started` | dry_run | dry_run | 8 | 260 |
| ios | `practice_session_completed` | dry_run | skipped:duplicate | 8 | 260 |
| ios | `daily_drill_shown` | dry_run | skipped:duplicate | 8 | 263 |
| ios | `daily_drill_started` | dry_run | skipped:duplicate | 6 | 220 |
| ios | `daily_drill_completed` | dry_run | skipped:duplicate | 7 | 272 |
| ios | `paywall_viewed` | dry_run | skipped:duplicate | 7 | 224 |
| ios | `app_screen_viewed` | dry_run | skipped:duplicate | 6 | 186 |

All checks passed, including:
- PASS: shipped web kill switch is off (ENGAGEMENT_MODE = 'off')
- PASS: default mode is off and does nothing (mode=off, result=skipped:off)
- PASS: ?apx_engagement=on cannot turn sending on (mode=off)
- PASS: ?apx_engagement=dry_run selects dry_run (mode=dry_run)
- PASS: daily_drill_shown: native-only, skipped on web (skipped:platform)
- PASS: daily_drill_started: native-only, skipped on web (skipped:platform)
- PASS: daily_drill_completed: native-only, skipped on web (skipped:platform)
- PASS: app_screen_viewed: native-only, skipped on web (skipped:platform)
- PASS: systems_lab_opened: source 'existing_systems_lab', refused by the engagement tracker (skipped:not_client_event)
- PASS: systems_lab_lesson_completed: source 'existing_systems_lab', refused by the engagement tracker (skipped:not_client_event)
- PASS: purchase_verified: source 'server_derived', refused by the engagement tracker (skipped:not_client_event)
- PASS: rate cap holds at 200 per session (200 logged)
- PASS: no Supabase table call, insert, auth lookup or fetch happened (0 writes)

**Reading the table:**
- `next_action_clicked` and `practice_session_started` use dedupe scope `none`, so the repeat call logs again by design. Every other event's repeat is a duplicate.
- Keys are the declared properties plus the common envelope: `schema_version`, `platform`, `client_event_id`, `session_id`, and `app_version` on native.
- No payload exceeds 300 bytes (limit 1024).

## What this does not cover (owner QA, checklist Gate 3)

- **Real signed-in clicks through the portal and app.** This run proves the tracker, the switch and the payload rules, not that every call site fires at the right moment. The call sites are covered by `portal/test/engagementTracking.test.js` and the mobile jest tests. Owner QA follows the Gate 3 script in a signed-in preview.
- **Existing tracking keeps writing during preview QA.** A Cloudflare preview shares the production database. `apexTrack` funnel events, an existing writer unrelated to engagement, still insert rows when pages load. For a strictly non-writing browser session, block `*/rest/v1/analytics_events*` in DevTools (Network → Block request URL) before testing.
