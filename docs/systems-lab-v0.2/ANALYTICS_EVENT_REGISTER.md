# Systems Lab v0.2: analytics event register

Transport: the existing `window.apexTrack` (`site/analytics-events.js`): GA4, Meta and an `analytics_events`
insert with `profile_id`. No new platform. Lab pages now load `analytics-events.js` (before v0.2 they did not, so
every lab event was silently dropped). Events are appended to the end of `EVENT_ALLOWLIST` (the allowlist warns,
it does not block).

Rules: learning milestones only; never per frame, slider move, hover or camera change. `once` events fire at
most once per page load per key (event + lab + mode/lesson/scenario); `always` events fire per completed
attempt. Unknown event names throw in tests.

| Event | When | Properties | Dedupe |
|---|---|---|---|
| systems_lab_hub_viewed | Hub opened | — | once |
| systems_lab_opened | Lab page opened (existing name) | lab, version | once |
| systems_lab_mode_entered | First entry to a mode | lab, mode (explore/learn/check/diagnose) | once per mode |
| systems_lab_lesson_started | Learn opened at step 1 | lab, lesson | once |
| systems_lab_lesson_resumed | Learn reopened at a saved step | lab, lesson, step | once |
| systems_lab_lesson_completed | Last step first reached | lab, lesson | once, and only on the transition to complete |
| systems_lab_quiz_completed | Check submitted (existing name) | lab, lab_version, score, total, passed | per attempt |
| systems_lab_scenario_started | Scenario opened | lab, scenario | once per scenario |
| systems_lab_scenario_completed | Scenario submitted | lab, scenario, content_version, score, total, passed | per attempt |

All events also carry `profile_id` (signed-in members only; set by the shell).

Verified in e2e (`v02.e2e.mjs`, stubbed client): opened, mode_entered and quiz_completed sent with
`profile_id`; re-entering a mode does not resend; lesson_resumed sent after reload. Test runs never reach the
production `analytics_events` table (every e2e context stubs the client).

Open (owner): no consent mechanism was found in site code; this applies to the whole site, not only labs.
