# Systems Lab v0.2: current-state audit

Audit date 2026-12-05. Base commits: apexaviation `origin/main` e01a337, APOS `origin/main` 0aa6214.
Everything below was checked in the repositories, in production schema metadata (information_schema /
pg_policies only; no student rows were read) or by running the test suites.

## 1. What is in production today

| Item | State | Evidence |
|---|---|---|
| Lab 001 Pitot-Static (`/systems-lab/pitot-static`) | Released to signed-in members; portal menu link | apexaviation PR #349 merged (aabb203) |
| Lab 002 Inside the Engine (`/systems-lab/o360-engine`) | Deployed as CANDIDATE, not linked from the menu | PR #354 merged (3e6f2f3); APOS PR #11 merged (0aa6214) |
| Lab progress (knowledge checks, lab views) | Saved: `systems_lab_attempts` (v168, applied), `portal_lesson_progress` `lab-<id>` rows | PR #358 merged (7c7b0f7) |
| Portal "Systems Labs" progress card | Live | PR #359 merged (e01a337) |
| Readiness isolation | Guarded: lab data never reaches `task_evidence` / readiness | `portal/test/labEvidenceIsolation.test.js` |

## 2. Reconciliation of the referenced documents

| Document | Claim | Reality | Action |
|---|---|---|---|
| STUDENT_PORTAL_AUDIT_2026-11 A5 | Lab not reachable from the portal | Fixed by #349 | Closed |
| … A6 | Lab results not saved | Fixed by #358 (v168) | Closed; v0.2 extends with v172 (not applied) |
| … A7 | Free vs paid | Owner decided free for members (2026-11-30, recorded in v168) | Closed; no entitlement change in v0.2 |
| SYSTEMS_LAB_002_PLAN §8.1 | Operator's Manual needed | Read 2026-11-30; gate `operators_manual_verified = true` | Closed |
| … §8.3 | Merge order #349 before #354 | Both merged | Closed |
| SYSTEMS_LAB_002_PLAN §6 | MA-4-5 carburetor release 2 | Not started | Carried into SYSTEMS_LAB_003_CARBURETION_PLAN.md |
| APOS PR #11 | O-360 cycle model | Merged; release gates `tcds_latest_compared` and `instructor_technical_review` still false | Owner/instructor items |
| Pitot-Static v1.1 technical review (APOS docs/reviews) | Review record | Unsigned | Owner/instructor item |

## 3. Findings (before v0.2 work)

| # | Finding | Severity | Fixed in v0.2 |
|---|---|---|---|
| F1 | Lab pages never loaded `analytics-events.js`, so every `apexTrack` call was a no-op; lab events were not in the allowlist | High (no product data) | Yes |
| F2 | Engine lab had no WebGL fallback (blank canvas) and neither lab disposed GPU resources | Medium | Yes |
| F3 | Guided lessons restart at step 1 on every visit | Medium | Yes (local now; server after v172) |
| F4 | Database cannot store diagnostic attempts or lesson position | Medium | v172 prepared, NOT applied |
| F5 | On phones the engine canvas was mostly empty and the lesson text sat below the fold | Medium | Yes (engine pinned, 34svh) |
| F6 | Pitot sticky instrument stage covered the screen in phone landscape | Medium | Yes |
| F7 | No shared hub; each lab was a separate page with its own gate code | Low | Yes (`/systems-lab/` hub, shared shell) |
| F8 | No Diagnose mode or scenario schema | Feature gap | Yes (DRAFT content) |
| F9 | Alternate static source and combined pitot + static icing not modelled | Model limit | No: documented; ps-dx-06 is described, not simulated |
| F10 | Site favicon `/apexfacivon.png` is 1.99 MB and loads on every page (largest asset on every lab page) | Medium (site-wide performance) | Corrected 2026-12-06: lab pages only; fixed (backlog E1) |
| F11 | No consent mechanism found for analytics in site code | Governance | No: owner item (applies site-wide) |

## 4. Overlap with other active branches

| Branch | Touches | Conflict risk with v0.2 |
|---|---|---|
| claude/project-takeoff, claude/project-takeoff-pricing-fix | `analytics-events.js` (+8 lines near line 73) | Low: v0.2 appends lab events at the END of the allowlist |
| claude/content-quality-organic-growth | `analytics-events.js` (same area), `portal.html` (colours), `portal-stable.js` (W&B) | Low: v0.2 changes one `portal.html` nav href only |
| — | `site/systems-lab/` | None of the above touch it |

## 5. Baselines recorded before changes

| Suite | Result |
|---|---|
| APOS unittest | 455/455 (663 s) |
| Website lab unit tests | 45/45 |
| e2e pitot / engine | 67/67, 54/54 |
| Portal vitest | 1373 pass, 5 fail (pre-existing at e01a337, unrelated files) |
| Ready time ms (pitot / engine) | desktop 2315 / 1719, iPhone 967 / 725, Android 808 / 762 (emulated) |

## 6. Prioritized backlog

See IMPLEMENTATION_BACKLOG.md. Top items: (1) owner/instructor review of DRAFT content; (2) apply v172 with
approval; (3) TCDS Rev 21; (4) physical-device test pass; (5) favicon size (site-wide).
