# AA-UX-003: Engagement data integrity

Issue #404, deliverable 4. It builds on #403 (instrumentation, switched off) and #405 (v187 ingestion hardening, not applied).

## 1. Deduplication: client plus server

| Layer | Mechanism | Where |
|---|---|---|
| Client, per launch | `session` / `consecutive` dedupe scopes | `shared/engagement/core.js` (#403) |
| Client, per device | `persistent` scope: completions by attempt/drill id; drill impression and start by drill id | dictionary (#403, tightened here) |
| **Server** | partial unique index on `properties->>'client_event_id'` | v187 (#405) |
| Client ↔ server | a `23505` reply means "already stored": counted as delivered and removed from the offline queue | `core.js` (this PR) |

**Why the server index matters:** an insert can succeed while the reply is lost (flaky mobile network). The client then queues and replays the same row, which carries the same `client_event_id`. Without the index the row would be counted twice. With it, the replay gets `23505` and the client drops it. If v187 is not applied yet, the replay inserts a duplicate, and Q9 and Q11 in `AA-UX-002_COHORT_QUERIES.sql` already count distinct `client_event_id`.

**Permanent refusals are dropped, not retried:**
- `42501` (RLS, e.g. a server-only name);
- `23514` (check);
- `22P02` (bad input).

Before this change the native queue would have retried such a row for up to 7 days.

**Tests (`portal/test/engagementTracking.test.js`):**
- *core: server answers*: delivered on 23505 (live and on replay), dropped on permanent refusal, retried on ordinary failures;
- the v187 pglite tests in #405, which prove the index rejects the duplicate with `23505`.

## 2. Ingestion design

Considered: an edge function `ingest-engagement` (validates and writes with service role) versus a direct insert hardened by a trigger and policy (v187).

**Chosen: trigger plus policy.**
- It gives the same guarantees (identity from the JWT, server time, size and name caps, idempotency) with no new deployed code path.
- Writes stay fire-and-forget.
- It works for the ~150 existing `apexTrack` events too, not just AA-UX-002.

**Revisit an edge function only if** per-event schema validation on the server becomes necessary (the dictionary is enforced client-side today) or rate limiting per profile is required.

**Server-truth rule (unchanged):** money, completion and readiness are never derived from client events.
- Purchases come from `checkout_session_attempts`, `portal_access_purchases` and `apple_iap_transactions`.
- Practice comes from `portal_practice_attempts.completed_at`.
- Drills come from `daily_drills.status`.
- Readiness comes from `task_evidence`.

Client events describe *behaviour* (what was seen, opened, attempted) and are joined to server truth for outcomes.

## 3. Daily Drill: impression vs start vs completion

| Stage | Server truth | Client event | When it fires | Dedupe |
|---|---|---|---|---|
| **Offered** | a `daily_drills` row exists (`get_or_create_daily_drill()` on Home/Practice fetch) | none | the server made today's drill | n/a |
| **Shown** (new) | none | `daily_drill_shown` {drill_id, surface, status} | the Today's Drill card rendered for a pending or in-progress drill | once per drill per device |
| **Started** | `status in ('in_progress','completed')` with `attempt_id` (v118 `start_daily_drill_practice_session()`) | `daily_drill_started` {drill_id} | the drill screen got a linked, unfinished session | **now once per drill per device** (was once per app launch, so a resume the next day re-counted as a start) |
| **Completed** | `status = 'completed'`, `completed_at` (set in the same transaction as the attempt by `complete_mobile_practice_session()`) | `daily_drill_completed` {drill_id, attempt_id} | the completion RPC returned and `already_completed` was false | once per drill per device |

**Preserved:**
- The completion path is untouched: no change to `useDrillSession.complete`, the RPCs or the server tables. The #401 investigation found all 4 historical completions consistent.
- The client events stay **diagnostic**; drill funnel numbers should come from `daily_drills` (Q4 in `AA-UX-002_COHORT_QUERIES.sql`; Q12 adds the client-only "shown" stage).
- "Shown" is the one stage only a client can see. "0 completed in 30 days" can now be split into *never shown*, *shown not started*, and *started not finished*.

**Tests:**
- *core: Daily Drill semantics* (web): stage separation, cross-launch dedupe, no impression for completed drills, native only;
- `mobile-expo/test/TodaysDrillCardEngagement.test.tsx`: the card fires only for unfinished drills with an id and surface.

## 4. Remaining integrity limits

- `anon_id` and per-device dedupe can't follow a student across devices. Use server truth for counts, and `distinct profile_id` for people.
- With tracking off nothing is recorded, so baselines before enablement come only from server tables (#401 baseline).
- Persistent dedupe is per install: reinstalling the app can re-send one impression or start per drill.
