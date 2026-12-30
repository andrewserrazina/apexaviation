# Progress integration plan — weak areas, learning states, Systems Lab results

Date: 2026-11-30. Owner priorities 2, 3, 4, 6, 7 (Systems Lab 002 owner decisions). Nothing here is merged or
deployed; every step below is a separate PR that needs owner authorization.

## 1. Where evidence comes from today (verified, priority 7)

Readiness (`compute_readiness_snapshot()`, algorithm v3) reads only `task_evidence`. `task_evidence` is written
only by `record_task_evidence_internal()`, which is `service_role`-only (v139) and is called from:

| Caller | Evidence source |
|---|---|
| Practice / Checkride Mode / Daily Drill attempt functions (v113, v117, v118, v143) | `dpe_question`, `scenario` |
| `record_ground_school_evidence()` (v127) | `module_quiz_question` |
| `record_review_outcome()` (v127, v132, v136) | `review_outcome` |
| v128 backfill | historical attempts only |

No trigger or function reads `portal_lesson_progress`, `portal_scenario_progress.completed` or anything a
Systems Lab writes. **Result: lab participation cannot change readiness today.** The labs save nothing at all
(no progress rows, no `portal_study_activity`), and the client fallback `computeReadiness()` reads only
question/scenario "studied" flags, streaks and study time, none of which a lab writes. The pitot lab's quiz
currently fires no analytics event either; the engine lab fires `systems_lab_quiz_completed` only.

Two facts constrain the design:
- `portal_lesson_progress` and `portal_scenario_progress` are **student-writable** (RLS `for all`, own row).
  Anything stored there is self-reported.
- Lab knowledge checks are **scored in the browser**. A client-scored result cannot be treated as evidence.

## 2. Learning states (priority 4)

One vocabulary, used in code, analytics and UI copy:

| State | Meaning | Recorded by | Counts toward readiness? |
|---|---|---|---|
| **Viewed** | Opened the content | System (`last_viewed_at`, `viewed_count`) | No |
| **Reviewed** | Student says they are done (today's "Mark as reviewed" / lesson checkbox) | Student | No (only the coverage fallback, when no snapshot exists) |
| **Self-check passed** | Passed a browser-scored check (Systems Lab knowledge check, Study Pack check) | Student's browser | **No** |
| **Demonstrated** | Server-scored answers recorded as `task_evidence` | Server functions only | **Yes — the only state that does** |

UI rules: never call a Viewed/Reviewed/Self-check item "mastered" or "demonstrated"; readiness copy keeps saying
it is based on answers. Scenarios: "Reviewed" becomes available only after "Reveal model answer" (P2). For
scenarios, `portal_scenario_progress.viewed_count` is the reveal count: nothing else may increment it.

## 3. Persistent lab results (priority 6)

New table, additive, mirrors the existing `study_pack_attempts` pattern:

```sql
create table public.systems_lab_attempts (
  id            uuid primary key default gen_random_uuid(),
  profile_id    uuid not null references public.profiles(id) on delete cascade,
  lab_id        text not null check (lab_id in ('pitot-static', 'o360-four-stroke')),  -- extended per lab
  lab_version   text not null,             -- package version, e.g. '0.1.1'
  attempt_type  text not null check (attempt_type in ('knowledge_check')),
  answers       jsonb not null default '{}'::jsonb,
  score         integer not null check (score >= 0),
  total         integer not null check (total > 0 and score <= total),
  passed        boolean not null,
  started_at    timestamptz,
  completed_at  timestamptz not null default now()
);
alter table public.systems_lab_attempts enable row level security;
create policy "own lab attempts: insert" on public.systems_lab_attempts for insert with check (auth.uid() = profile_id);
create policy "own lab attempts: read"   on public.systems_lab_attempts for select using (auth.uid() = profile_id);
create policy "admins read lab attempts" on public.systems_lab_attempts for select
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));
-- No update/delete policy: attempts are append-only history.
comment on table public.systems_lab_attempts is
  'Self-check results from Systems Labs. Browser-scored: NOT ACS evidence and never read by readiness.';
```

- **Viewed** for a lab: upsert `portal_lesson_progress` with `lesson_id = 'lab-<lab_id>'` (`last_viewed_at`),
  through the existing `upsertRow()` pattern. Not in `LESSON_LIST`, so ACS Lesson progress is unaffected.
- Historically free for authenticated members; superseded by MEM-036/v200 premium entitlement enforcement. RLS remains per member and now also requires Systems Lab entitlement.
- ACS link is **navigational only**: labs map to I.G Operation of Systems (`aircraft-systems`), so the weak-area
  row for that category gains a "Systems Lab" link. No score flows the other way.
- Analytics keep using `apexTrack('systems_lab_quiz_completed', …)`; add `lab_version`.

## 4. Implementation sequence

| Step | Scope | Depends on | Size |
|---|---|---|---|
| **P0** ✅ (this PR) | One evidence-based weak-area ranking for Weak Areas, Suggested strip, Your Week and Training Plan; links to lesson / scenarios / questions | — | done |
| **P1** ✅ (draft PR, stacked on P0) | States vocabulary in UI copy; Progress page "How progress is counted" with demonstrated-task count; tracks say "marked" | P0 | done |
| **P2** ✅ (same PR) | "Mark as reviewed" enabled only after the model answer is revealed. **No migration:** fixing a bug (scenario writes sent a non-existent `first_viewed_at` column and were rejected) makes `viewed_count > 0` a reliable "revealed" signal, since only the reveal toggle writes it | P1 | done |
| **P3** | `systems_lab_attempts` migration + RLS; pitot and engine labs write attempts and the lab "viewed" marker | #349 merged; owner approval of the migration | M |
| **P4** | **Guard tests** (land with P3): (a) the set of `record_task_evidence*` callers and `source_type` values is an allowlist with no lab entries; (b) `compute_readiness_snapshot()` never references `systems_lab_attempts`; (c) client `computeReadiness()` ignores `lab-*` ids | P3 | S |
| **P5** | Portal: "Systems Labs" card showing last self-check per lab; "Systems Lab" link on the `aircraft-systems` weak-area row | P3, #354 merged | S–M |
| Later (decision) | Making lab questions count as evidence would need server-scored delivery through the existing practice path and instructor-approved ACS mapping. Not planned without an owner decision. | — | — |

## 5. Systems Lab 001 physical-device acceptance (priority 8, before merging #349)

Emulated viewports pass in CI-style e2e; physical devices have not been tested. Owner or instructor, on the
Cloudflare preview of #349, signed in with a real member account:

- [ ] iPhone (Safari), portrait and landscape: sign-in return, model loads, orbit/pinch, tap pitot mast, four
      scenarios, guided lesson, knowledge check, back to portal.
- [ ] Android phone (Chrome): same steps.
- [ ] iPad or Android tablet: same steps.
- [ ] Slow network (phone on cellular): first load time noted; no blank viewer.
- [ ] Reduced-motion setting on: no auto-animation.
- [ ] Signed-out visit redirects to login and returns to the lab.
Record device, OS, browser and result in the #349 PR before merge.
