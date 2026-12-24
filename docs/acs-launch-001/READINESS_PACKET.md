# APEX-ACS-LAUNCH-001: Private Pilot ACS Mastery release-candidate readiness

Updated 2026-12-24. Based on a local merge of #438 (3abf4519), the newer #436 (f53dd905) and #440 (e3302a84); that merge
was not pushed. No merge of any PR, seed, migration, deployment, publication, billing or entitlement change was made.
Production was only read.

## Verdict

| Decision | Recommendation |
|---|---|
| Start instructor review | **GO**. The eight text conflicts are decided (#440); the other items are waiting |
| Limited student pilot | **NO-GO** |
| Public release | **NO-GO** |

## Blockers

| # | Blocker | Evidence | Needed |
|---|---|---|---|
| B1 | No instructor-approved content. All 878 production rows are drafts | read-only count, 2026-12-24 | CFI/CFII review |
| B2 | Students have no route. Every `/acs` page is admin-only in the client | `portal/src/App.jsx` on the branch | code change in a later PR |
| B3 | No limited cohort exists. Access is `is_public` plus entitlement, so releasing Private would open it to all **30** entitled non-admin accounts, and it releases the whole Private Checkride Prep, not only ACS | `can_use_checkride_prep`, `has_checkride_prep_access` (v195) | pilot allowlist (new migration) or accept the wider release |
| B4 | Production drafts are older than the stack: Private 62 new and 26 changed items, Instrument 5 and 14, Commercial 5 and 24. Approving today's drafts would approve old text | content diff against `main`, which is what was loaded | reseed before approval |
| B5 | The 8 element guides cannot be seeded until V196 is applied; the seed is one transaction, so the whole Private load would fail | V195 collection constraint; `generate_seed.mjs` output | apply V196 first |
| B6 | `checkride-prep/index.ts` conflicts with PR #433 | simulated merge | resolve whichever merges second |
| B7 | Open source questions: CAS-Q-I-A-004/005 conclusions and the currency of AC 120-12A; old wording left in IRA-Q-I-B-019, CAS-Q-I-A-007 and CAS-Q-I-B-005 (none in Private v1) | ledger and content search | instructor decision |
| B8 | Only 1 admin account can approve; the 2 instructor accounts cannot, and approval records no certificate number | `review_checkride_content` | owner picks who signs |
| B9 | The stack has diverged: #438 and this packet's branch do not contain #436's two newer commits, and #440 sits beside them | branch history | merge in the order below |

## Proposed Private Pilot v1 (limited pilot)

- **Include:** official ACS wording and navigation for all of Private; approved practice and guides for **Area I Task B (Airworthiness) and Task C (Weather)** only: 40 candidate items (32 questions, 5 element guides, 2 scenarios, 1 oral flow); saved attempts, bookmarks, deficiency codes; study suggestions from recorded gaps.
- **Exclude:** all other areas (shown as "no approved material yet"), all Skill-element claims, Instrument and Commercial, simulated oral, free explorer samples (`ACS_EXPLORER_PUBLIC` stays unset).
- **Wording:** never state full coverage, readiness or a pass prediction. Self-graded practice stays labelled self-graded.

### Coverage of the proposed slice (mapped draft items, not approval)

| Task | K/R elements | with practice | with a guide |
|---|---:|---:|---:|
| PA.I.B Airworthiness | 12 | 12 | 5 |
| PA.I.C Weather | 27 | 27 | 0 |

Whole Private bank: 348 items; K 255/264 and R 264/264 have practice; S 0/254 (assessed in flight). Full report: `docs/acs-003/coverage/`.
Inventory with element IDs, source-check state, approval, publication and production state: `private-launch-inventory.csv`.
Most items have at least one reference matched to the source index only, not read.

The UI must be checked to say "no approved material" for empty elements under a student account; that path has only been tested with stubs.

## PR and migration order (not executed)

| Order | Step | Note |
|---|---|---|
| 1 | Merge #434 → #435 → #436 → #440 → #438 → this PR, retargeting each to `main` | #440 and this packet branch merge cleanly with #436's head and `main`. Use merge commits. **Merging #434 auto-deploys the admin-only ACS pages to production** |
| 2 | Resolve `checkride-prep/index.ts` with #433 | keep #433's membership branch and ACS `explorer_samples` |
| 3 | Back up, apply V196, run its verify script | additive; V196 is reserved and unapplied. Existing `acs_versions`, `acs_tasks` tables do not collide |
| 4 | Regenerate the seed and load as drafts | new versions, not overwrites |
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

## Test evidence (this container, the local merge)

| Check | Result |
|---|---|
| Full portal suite | 97 files, **2274/2274 passed** (LF checkout) |
| ACS-focused tests | 10 files, 126/126 |
| V196 pglite: verify script, RLS by role, append-only, rollback | passed (part of the above) |
| `validate.mjs` | 0 errors, three programs |
| Source audit / link check | 0 findings; 0 text conflicts open, 1 ledger entry unresolved (CAS-Q-I-A-004/005) |
| Mapping and source ledgers `--check` | 0 unapplied |
| `vite build` | passed; none of 1,683 draft answer/explanation strings appear in built assets |
| `oxlint` | warnings only, in files the ACS work did not add |
| CI | `lint-test-build` passed on #434; the stacked PRs (#435 to #440) show Cloudflare builds only, because CI runs on PRs to `main` |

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
- Instructional accuracy of the items beyond the decided conflicts, the gaps and the ACS-005 notes was not reviewed.
- The project register could not be updated: the Drive connector reports it cannot edit those documents.

## Owner decisions

Done: the eight text conflicts (seven accepted, one rejected), applied in draft PR #440.

Open:

1. Approve the v1 slice (Area I Tasks B and C), or name another.
2. Who signs the remaining items, and how is the certificate recorded?
3. Pilot gate: build a small allowlist (recommended) or release to all 30 entitled accounts.
4. CAS-Q-I-A-004/005: confirm the conclusions and AC 120-12A, or supply a current source.
5. PPL-Q-A4-HT-01: accept an FAA aeromedical advisory page as the hypothermia source.
6. Authorize, when ready and separately: merges, V196, reseed, function deploy.

## Recommended next actions

1. Review #440's diff, including the two replacement caveats (CAS-Q-I-B-006 and CAS-Q-I-A-003).
2. Have the instructor work through the 23 items in the review packet, Area I Tasks B and C first.
3. Design the pilot allowlist and student routes as one reviewable PR with a new, unreserved migration number.
4. After review, run the order above against a backup, one authorization at a time.
