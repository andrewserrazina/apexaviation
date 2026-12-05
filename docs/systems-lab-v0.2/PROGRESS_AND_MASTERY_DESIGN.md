# Systems Lab v0.2: progress and mastery design

Minimal design that reuses the two existing tables. No new table, function, trigger or entitlement.
**Readiness scoring is unchanged** and cannot read any of this (guard: `portal/test/labEvidenceIsolation.test.js`,
now covering v168 and v169).

## Storage

| What | Table | Key | Migration |
|---|---|---|---|
| Lab opened (exposure) | `portal_lesson_progress` | `lesson_id = 'lab-<lab>'` | Existing |
| Guided-lesson position and completion | `portal_lesson_progress` | `lesson_id = 'lab-<lab>/<lesson>'`, plus `step_index`, `content_version` | **v169 (not applied)** |
| Knowledge check | `systems_lab_attempts` | `attempt_type = 'knowledge_check'` (row shape unchanged) | v168 (applied) |
| Diagnostic scenario | `systems_lab_attempts` | `attempt_type = 'diagnostic_scenario'`, `item_id`, `client_attempt_id` | **v169 (not applied)** |

RLS: unchanged policies. Members insert/read their own attempts (append-only, no update/delete) and manage
their own lesson rows; admins read. v169 adds no policy.

## Idempotency and resilience

- Lesson rows are upserts on `(profile_id, lesson_id)`; completion is sticky in `nextLessonState()`, so a
  repeat or out-of-order write can never un-complete a lesson.
- Scenario attempts carry a browser UUID; the unique index `(profile_id, client_attempt_id)` turns a retried
  insert into a 23505, which the lab treats as saved. Exactly one row per attempt (PGlite-tested).
- `withRetry` retries transient errors only (network/timeout, HTTP 5xx), three tries with backoff (400, 800 ms);
  constraint and permission errors are final.
- Lesson position is also written to `localStorage` (`apex.systemsLab.lessons.v1`); on load the newer of server
  and local wins. A saved position from another content version restarts at step 1 but keeps completion.

## Before v169 is applied (current production)

Lesson reads fail on the unknown columns and fall back to the local copy; lesson upserts and scenario inserts
fail and are logged to the console only; knowledge checks and lab views keep saving exactly as today. No student
sees an error.

## Mastery levels

Exposure, Completion, Knowledge, Application — see LEARNING_FRAMEWORK.md. Computed client-side from the member's
own rows. Labelled as self-checks; never ACS evidence.

## Migration v169 test record

`portal/supabase-portal-schema-v169-systems-lab-progress.sql`, tested with `test/systems-lab/db/v169.pglite.mjs`
in PGlite 0.3 (PostgreSQL 17, WASM), with production constraint names and RLS policies mirrored from
information_schema/pg_policies (read 2026-12-05). Result 23/23, including: re-runnable; existing rows unchanged;
member isolation; append-only attempts; NULL `item_id` rejected (a defect the test caught and v169 now fixes);
no triggers or functions. Not tested on a Supabase branch database (would need owner approval for a paid branch).
