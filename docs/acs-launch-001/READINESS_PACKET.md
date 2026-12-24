# APEX-ACS-LAUNCH-001: Private Pilot ACS Mastery release-candidate readiness

Prepared 2026-12-24 from `feature/apex-acs-005-depth-batch1` (3abf4519, contains #434, #435, #436, #438).
No merge, seed, migration, deployment, publication, billing or entitlement change was made. Production was only read.

## Verdict

| Decision | Recommendation |
|---|---|
| Start instructor review | **GO**, after the content refresh in step 3 of the plan (or review from the files now) |
| Limited student pilot | **NO-GO** |
| Public release | **NO-GO** |

## Blockers

| # | Blocker | Evidence | Needed |
|---|---|---|---|
| B1 | No instructor-approved content. All 878 production rows are drafts | read-only count, 2026-12-24 | CFI/CFII review |
| B2 | Students have no route. Every `/acs` page is admin-only in the client | `portal/src/App.jsx` on the branch | code change in a later PR |
| B3 | No limited cohort exists. Access is `is_public` plus entitlement, so releasing Private would open it to all **30** entitled non-admin accounts, and it releases the whole Private Checkride Prep, not only ACS | `can_use_checkride_prep`, `has_checkride_prep_access` (v195) | pilot allowlist (new migration) or accept the wider release |
| B4 | Production drafts are older than the branch: Private 61 new and 26 changed items, Instrument 5 and 14, Commercial 5 and 24. Approving today's drafts would approve old text | content diff against `main`, which is what was loaded | reseed before approval |
| B5 | The 8 element guides cannot be seeded until V196 is applied; the seed is one transaction, so the whole Private load would fail | V195 collection constraint; `generate_seed.mjs` output | apply V196 first |
| B6 | `checkride-prep/index.ts` conflicts with PR #433 | simulated merge | resolve whichever merges second |
| B7 | One wrong "correction" is queued for instructors (PPL-Q-I-A-001) and one model answer is wrong (CAS-Q-I-B-006, outside Private v1) | review packet, Part A | reject / fix |
| B8 | Only 1 admin account can approve; the 2 instructor accounts cannot, and approval records no certificate number | `review_checkride_content` | owner picks who signs |

## Proposed Private Pilot v1 (limited pilot)

- **Include:** official ACS wording and navigation for all of Private; approved practice and guides for **Area I Task B (Airworthiness) and Task C (Weather)** only: 40 candidate items (32 questions, 5 element guides, 2 scenarios, 1 oral flow); saved attempts, bookmarks, deficiency codes; study suggestions from recorded gaps.
- **Exclude:** all other areas (shown as "no approved material yet"), all Skill-element claims, hypothermia, Instrument and Commercial, simulated oral, free explorer samples (`ACS_EXPLORER_PUBLIC` stays unset).
- **Wording:** never state full coverage, readiness or a pass prediction. Self-graded practice stays labelled self-graded.

### Coverage of the proposed slice (mapped draft items, not approval)

| Task | K/R elements | with practice | with a guide |
|---|---:|---:|---:|
| PA.I.B Airworthiness | 12 | 12 | 5 |
| PA.I.C Weather | 27 | 27 | 0 |

Whole Private bank: 347 items; K 254/264 and R 264/264 have practice; S 0/254 (assessed in flight). Full report: `docs/acs-003/coverage/`.
Inventory with element IDs, source-check state, approval, publication and production state: `private-launch-inventory.csv`.
Most items have at least one reference matched to the source index only, not read.

The UI must be checked to say "no approved material" for empty elements under a student account; that path has only been tested with stubs.

## PR and migration order (not executed)

| Order | Step | Note |
|---|---|---|
| 1 | Merge #434 → #435 → #436 → #438, retargeting each to `main` | #434 to #438 merge cleanly with `main` and with #432. Use merge commits so stacked diffs stay correct. **Merging #434 auto-deploys the admin-only ACS pages to production** |
| 2 | Resolve `checkride-prep/index.ts` with #433 | keep #433's membership branch and ACS `explorer_samples` |
| 3 | Back up, apply V196, run its verify script | additive; V196 is reserved and unapplied. Existing `acs_versions`, `acs_tasks` tables do not collide |
| 4 | Apply decided text fixes, regenerate seed, load as drafts | new versions, not overwrites |
| 5 | Deploy `checkride-prep` | only for the explorer sample action |
| 6 | Instructor approves item by item in the review desk | |
| 7 | Separate PR: student routes and pilot gate | needed for B2 and B3 |
| 8 | Owner releases | `is_public` or pilot allowlist |

V197 (PR #432) is independent. Do not apply it as part of this.

## Rollback

| Layer | Action |
|---|---|
| Student access | set `is_public` back to false (or empty the allowlist). This also closes the Private Checkride Prep for students |
| Portal | revert the merge commit; Cloudflare redeploys |
| Edge Function | redeploy the previous `checkride-prep` |
| Content | retire approved items; versions are kept |
| V196 | run the rollback script **only** after exporting the four tables; it refuses while element guides exist |

## Limited pilot acceptance criteria

1. Every item a pilot student can see is `approved`, with a named CFI/CFII on record.
2. A non-pilot entitled account, a free account and a signed-out visitor see no ACS content.
3. A pilot student's attempts and bookmarks save, survive reload and are invisible to another student.
4. A student cannot write an instructor assessment or approve content.
5. Empty elements say there is no approved material; no page claims completeness or predicts a result.
6. Phone and desktop: no horizontal overflow, no unlabeled controls, keyboard usable.
7. Rollback rehearsed once on a non-production copy.
8. 3 to 5 students for two weeks; zero access leaks and zero uncorrected factual errors to continue.

## Test evidence (this container, commit 3abf4519)

| Check | Result |
|---|---|
| Full portal suite | 97 files, **2271/2271 passed** (LF checkout) |
| ACS-focused tests | 10 files, 123/123 |
| V196 pglite: verify script, RLS by role, append-only, rollback | passed (part of the above) |
| `validate.mjs` | 0 errors, three programs |
| Source audit / link check | 0 findings; 8 conflicts and 4 gaps listed as open |
| Mapping and source ledgers `--check` | 0 unapplied |
| `vite build` | passed; none of 1,683 draft answer/explanation strings appear in built assets |
| `oxlint` | warnings only, in files the ACS work did not add |
| CI on #434 and #435 to #438 heads | `lint-test-build` passed on #434; the stacked PRs show Cloudflare builds only, because CI runs on PRs to `main` |

**Note:** `resolutions.json` (internal review notes) does ship in the admin coverage chunk, which anyone can download once merged. It holds no model answers.

### The two known failures

| Test | Reproduction | Scope | Impact |
|---|---|---|---|
| `centralTexasConversionSprint` "uses lower(trim(email))" | Fails 1 of 5 on a CRLF checkout (`core.autocrlf=true`); passes LF and in CI | pre-existing v194 test, matches SQL text across line breaks | none on ACS; Windows-only noise |
| `invoiceLifecycle.pglite` timeout | Not reproduced: 27/27 in three isolated runs (~47 s) and in the full run | per-test database setup under default timeouts is the likely cause, not proven | none on ACS |

### Not verified

- No hosted or staging run: there is no non-production Supabase project, the Edge Function was not executed (no Deno), and V196 was tested on pglite only.
- No real student journey: the routes are admin-only.
- Screenshots are the existing ones from a stubbed harness (`docs/acs-002/screenshots/`, `docs/acs-004/screenshots/`); none were retaken.
- Instructional accuracy of the items beyond Part A to C was not reviewed.
- The project register could not be updated: the Drive connector reports it cannot edit those documents.

## Owner decisions

1. Approve the v1 slice (Area I Tasks B and C), or name another.
2. Who is the qualified reviewer, and how is their certificate recorded?
3. Pilot gate: build a small allowlist (recommended) or release to all 30 entitled accounts.
4. Accept conflicts 2 to 8 and reject conflict 1 (with the CFI).
5. Hypothermia: supply a source or leave excluded.
6. Authorize, when ready and separately: merges, V196, reseed, function deploy.

## Recommended next actions

1. Send the review packet to the CFI (no code needed to start).
2. Authorize a small draft PR on top of #438: correct the ledger entry for PPL-Q-I-A-001, index parts 5 and 110, apply CFI-accepted fixes.
3. Design the pilot allowlist and student routes as one reviewable PR with a new, unreserved migration number.
4. After review, run the order above against a backup, one authorization at a time.
