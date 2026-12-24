# APEX ADVANTAGE — COMPLETION SPRINT ACCEPTANCE REPORT

**Prepared:** 2026-12-24  
**Scope:** coordinated read-only audit and local verification  
**Release recommendation:** **NO-GO — READY FOR OWNER REVIEW, not release-authorized**  
**Membership PR #432 implementation baseline:** `f6b24b7` (CI passed: lint/test/build, Cloudflare Pages, Workers Builds; Supabase Preview skipped).
**Phase 2 follow-up:** documentation-only readiness and packaging evidence are prepared on the integration candidate; no release behavior changed.
**ACS worktrees:** preserved; no active ACS branch was edited, merged, deployed, seeded, or published.

## 1. Executive summary

The completion sprint produced evidence packets for ACS, Systems Lab, and platform readiness. Local validators and focused test suites are substantially green, but mandatory instructional, hosted, device, packaging, analytics-integrity, and migration/recovery gates remain open. No workstream is classified as release-ready.

| Workstream | Classification | Reason |
|---|---|---|
| ACS instructional completion | **BLOCKED** | Two requested revisions are not applied on the audited #436 head; `PPL-G-I-D-K5` still needs correction and re-review; eight conflict dispositions require exact-tree reconciliation and qualified sign-off; #433/#436 overlap is unresolved. |
| Systems Lab | **BLOCKED** | Local code/package validators pass, but controlled live packaging, independent instructor evidence, physical/accessibility testing, real offline persistence, and technical-reference gates remain incomplete. |
| Platform quality | **BLOCKED** | Paid-registration analytics is emitted before server confirmation; analytics RLS hardening is not applied; client entitlement state can diverge from server purchase state; signed-in/device verification is unavailable. |
| APEX-MEM-001 membership | **BLOCKED / NO-GO** | PR remains draft/default-off; hosted membership functions are not deployed; migration v197 is unapplied; legacy subscriber inventory and hosted entitlement verification remain unauthorized/unavailable. |

## 2. Repository and branch inventory

- Repository: `andrewserrazina/apexaviation`.
- Membership branch: `feature/apex-mem-001-all-access`; PR #432 remains open/draft. At finalization, `lint-test-build`, Cloudflare Pages, and Workers Builds passed; Supabase Preview was skipped by provider configuration.
- Active ACS stack:
  - #434 ACS-002 → `main`
  - #435 ACS-003 → ACS-002
  - #436 ACS-004 → ACS-003
  - #438 ACS-005 → ACS-004
  - #439 ACS launch packet → ACS-005
  - #441 CFI revisions → source-fix lineage
- #433 Checkride Prep integration is a separate draft against `main` and overlaps `checkride-prep/index.ts`, `_shared/checkridePrep.ts`, and review surfaces.
- Detached review worktrees were created from the relevant remote heads:
  - ACS: `origin/feature/apex-acs-004-instructional-depth` at `f53dd905`
  - Systems Lab/platform: `origin/main` at `df94aeb`
- No active Claude ACS worktree was modified.

## 3. Completed changes and exact commits

### Membership readiness branch

Existing APEX-MEM-001 implementation and readiness commits remain on PR #432, including:

- `034d804` — Phase 4 offline readiness implementation.
- `a2dc8e6` — synthetic lifecycle readiness tests.
- `09f7e6c` — CI readiness report.
- `002ad8e` — release verification packet.
- `d39159a` — mobile and baseline verification update.

This sprint added documentation-only evidence packets to the membership branch. No product source, instructional content, entitlement, billing, migration, or feature-flag changes were made.

### Evidence packets

- `docs/completion-sprint-review/acs-review-packet.md`
- `docs/completion-sprint-review/systems-lab-acceptance-matrix.md`
- `docs/completion-sprint-review/platform-defect-register.md`
- `docs/completion-sprint-review/systems-lab-raw-url-exposure-evidence.md`
- `docs/mem-001/PHASE2_READINESS.md`
- This report.

## 4. ACS item-by-item decisions and remaining CFI approvals

### CAS-Q-I-A-004 — REVISE

The owner-proposed answer remains a candidate, not approval. It correctly moves toward fact-specific analysis of operational control, holding out, common/private carriage, and §119.1 exceptions. The audited #436 head still contains the prior answer; proposed wording is not applied there.

Remaining gates:

- Verify current 14 CFR 1.1, 119.1, applicable Part 135, and AC 120-12A status.
- Resolve the missing operational-control facts.
- Obtain qualified CFI re-review.

### CAS-Q-I-A-005 — REVISE

The owner-proposed answer correctly distinguishes common carriage, private carriage, and hired pilot services, and avoids treating compensation or aircraft ownership as dispositive. The audited #436 head still contains the prior answer.

Remaining gates:

- Confirm current Part 110/119/135 applicability.
- Establish whether AC 120-12A remains current or is superseded.
- Obtain qualified CFI re-review.

### PR #441 12-item re-review

Recorded tally: **11 APPROVE, 1 REVISE, 0 REJECT**. The recorded approvals retain individual prepublication source and student-path checks; they are not treated here as publication approval.

- `PPL-G-I-D-K5` remains **REVISE**: the 30-minute overdue threshold initiates overdue-aircraft procedures, not automatically a full SAR operation. Correct and re-review against current AIM/Flight Service guidance.
- The 11 recorded approvals require their documented prepublication verification checks before release.

### Hypothermia question

`PPL-Q-A4-HT-01`, mapped to `PA.I.H.K1j`, remains **draft**. The FAA Federal Air Surgeon advisory is a supplemental source-disposition decision only. The draft contains no unsupported temperature thresholds or stages, but it requires line-by-line CFI review, mapping verification, and separate approval.

### Eight text conflicts

The audited #436 head reports eight conflicts awaiting instructor review. The later source-fix lineage records seven accepted dispositions and one rejected proposal, but that lineage is not integrated into #436 here.

| ID | Current disposition | Release status |
|---|---|---|
| `PPL-Q-I-A-001` | Proposed change rejected; preserve 61.51(i)(2) requirement | Requires exact-tree reconciliation and qualified sign-off |
| `PPL-Q-GAP2-IX-20` | Accepted in later source-fix lineage | Requires integration/revalidation |
| `IRA-Q-I-B-024` | Accepted in later source-fix lineage | Requires integration/revalidation |
| `CAS-Q-IX-D-004` | Accepted in later source-fix lineage | Requires integration/revalidation |
| `PPL-Q-A3-CERT-01` | Accepted in later source-fix lineage | Requires integration/revalidation |
| `CAS-Q-I-B-001` | Accepted in later source-fix lineage | Requires integration/revalidation |
| `CAS-Q-I-B-006` | Accepted with model-answer rewrite | Requires integration/revalidation |
| `CAS-Q-I-A-003` | Accepted in later source-fix lineage | Requires integration/revalidation |

No item is treated as instructor-approved or publishable by this report.

## 5. Systems Lab acceptance matrix

The detailed matrix is in `systems-lab-acceptance-matrix.md`.

### PASS evidence

- PR #398 and #402 merge ancestry verified.
- Local Systems Lab suite: **117/117 passed**.
- O-360 Diagnose content schema, scenario preservation, magneto-check safe-return grading, conceptual illustration labeling, package coupling, hash checks, local packager, rollback mechanics, and offline queue isolation passed their automated checks.
- Local production packager completed with **214 copied, 3 excluded** in the audited mainline.

### Phase 2 packaging evidence

- The local controlled packager still produces **214 copied / 3 excluded** files.
- The three excluded files return **404** from the generated package but **200** when the raw `site/` tree is served locally. This proves a deployment-configuration boundary, not current production exposure.
- No repository-level configuration was found that forces Cloudflare Pages to invoke the packager. The required external Pages configuration and post-deployment 404 checks remain owner-controlled.

### BLOCKED/NOT VERIFIED

- Raw `site/` hosting would expose files the controlled package excludes, but current production host configuration is unverified. The new evidence packet proves the local distinction and identifies the external Cloudflare configuration gate.
- Independent instructor/content review is not evidenced.
- Physical iPhone/Safari, Android/Chrome, VoiceOver, TalkBack, orientation, performance, heat, and touch checks are not independently evidenced.
- Real offline physical-device persistence and reconnect/readback are not verified.
- FAA-H-8083-32B R7 edition/section gate remains open.
- TCDS Rev 21/authentication gate remains open.
- Native O-360 parity is not implemented; the native release bundle covers Pitot-Static only.

## 6. Student-path and accessibility results

Static route and entitlement inspection found the main journey surfaces, but no authenticated hosted student flow or physical-device test was performed.

| Journey | Result |
|---|---|
| Registration | **BLOCKED for release analytics correctness** — paid `registration_completed` is emitted before server-confirmed payment. |
| Free access | Static route/access exists; hosted signed-in verification unavailable. |
| Paid access | **BLOCKED** — client profile flag and server purchase-row access can diverge. |
| ACS / DPE / Scenarios / AI Oral | Routes and server-backed content exist; signed-in/hosted verification unavailable. |
| Readiness / Progress | Static profile-scoped reads exist; authenticated verification unavailable. |
| Systems Lab | Same-origin session gate exists; device/accessibility/student acceptance incomplete. |
| Mobile navigation | Native test suite is not evidence of physical device behavior; device/TestFlight verification remains unavailable. |

## 7. Analytics and checkout integrity findings

Three platform blockers are recorded in `platform-defect-register.md`:

1. `registration_completed` fires before payment/server fulfillment, causing abandoned or failed checkouts to be counted as completed registration. No source edit was made because the latest PR #432 owner work order restricted this phase to documentation/local readiness.
2. Analytics RLS v187 hardening is prepared but not applied; client rows can impersonate `profile_id`, backdate events, and submit server-only event names.
3. Web UI entitlement gating relies on `profiles.checkride_prep_unlocked`, while the server also accepts valid `portal_access_purchases`; a valid purchaser may be incorrectly paywalled by the client.

These are release blockers for trusted measurement/access consistency. No migration or production correction was performed.

## 8. Automated tests and CI evidence

### Local evidence

- ACS validators on #436 head:
  - Checkride validator: exit 0, zero errors.
  - ACS source audit: exit 0; eight conflicts and one unresolved target remain reported.
  - Link verification: exit 0, zero findings.
- Systems Lab: **117/117 passed**.
- Portal membership focused tests previously verified: **97/97 across 7 files**.
- Mobile after lockfile restoration:
  - Jest: **854/854 across 78 suites**.
  - TypeScript: passed.
  - Expo lint: passed.
- Expo web export: blocked by undeclared `react-dom` and `react-native-web`; no package changes were made.
- Platform static checks: JS syntax passed; JSON parse probe passed for 37 files.

### CI

PR #432 CI at implementation baseline `f6b24b7` passed `lint-test-build`, Cloudflare Pages, and Workers Builds; Supabase Preview was skipped by provider configuration. The Phase 2 follow-up adds documentation only; its CI must be checked on the eventual pushed head. These checks do not prove hosted instructional, device, or production data behavior.

## 9. Remaining blockers and ownership

| Blocker | Severity | Owner/workstream |
|---|---:|---|
| CAS-Q-I-A-004/005 source verification and CFI re-review | Critical | ACS-004 / qualified CFI |
| PPL-G-I-D-K5 correction and re-review | Critical | ACS-003/CFI revisions |
| Eight conflict exact-tree reconciliation | Critical | ACS-003/ACS-004 |
| #433/#436 checkride-prep overlap reconciliation | Critical | ACS integration owner |
| Independent instructional review for Systems Lab | Critical | Education/CFI owner |
| Cloudflare Pages packager configuration and post-deployment 404 verification | Critical | Systems Lab/Cloudflare owner |
| Physical/accessibility/device acceptance | Critical | Owner-nominated tester |
| R7 and TCDS Rev 21 gates | High | Systems Lab technical reviewer |
| Analytics payment-confirmation ordering | Critical | Platform/analytics owner; source fix remains separately authorized work |
| Analytics RLS hardening | Critical | Platform/database owner |
| Client/server entitlement consistency | Critical | Platform/membership owner |
| Read-only subscriber inventory | High | Owner-authorized data operator |
| v197 recovery point and restore rehearsal | Critical | Database/release owner |
| Expo web dependency gap | Medium | Mobile owner; scope decision required |
| Hosted Deno/RLS/Checkout verification | Critical | Release owner after isolated target approval |

## 10. Integration and merge sequence

1. Keep all ACS PRs draft and preserve the existing stack.
2. Reconcile #433's `checkride-prep/index.ts` and helper changes with ACS-003/#436; do not resolve by choosing one file wholesale.
3. Complete and re-review #436 revisions and #441's `PPL-G-I-D-K5` correction.
4. Reconcile #438/#439 content and review lineage only after the lower stack is consistent.
5. Resolve platform analytics and entitlement blockers in their dedicated PRs after explicit source-edit authorization; this Phase 2 packet records the blockers but does not change production behavior.
6. Re-verify migration reservations and recovery gates before any v197 decision.
7. Obtain explicit owner/CFI approvals, then run isolated hosted and device acceptance.
8. Only after all gates pass should the owner consider merge/deploy/publish actions. This report authorizes none of them.

## 11. Deployment and rollback readiness

- Membership v197 remains unapplied.
- ACS v196 remains reserved by APEX-ACS-002.
- Systems Lab rollback documentation exists and local withdrawal tests pass, but no live rollback rehearsal was performed.
- Production deployment, Cloudflare packaging changes, hosted function deployment, feature-flag enablement, billing activation, content seeding, and migrations remain separate approval gates.
- Proposed migration abort criteria: migration-history mismatch, missing recovery point, failed isolated restore, unexpected schema/object diff, RLS regression, nonzero unintended data delta, checksum mismatch, or failed post-rollback entitlement check.

## 12. Explicit owner decisions required

1. CFI re-review decisions for the two revised common/private-carriage questions.
2. CFI re-review of corrected `PPL-G-I-D-K5`.
3. Acceptance or further revision of the eight conflict reconciliations.
4. Whether AC 120-12A remains acceptable as supplemental/current guidance.
5. Whether Systems Lab is web-only or requires native O-360 parity.
6. Whether documented owner/device exceptions are acceptable or physical evidence is required.
7. Approval of the analytics event-contract/RLS remediation path.
8. Approval of the client/server entitlement consistency remediation path.
9. Separate authorization for read-only production subscriber inventory.
10. Recovery-point/restore rehearsal owner and v197 application decision.
11. Hosted isolated verification target, tester, cleanup policy, and rollback authority.
12. Whether to add web-preview dependencies or explicitly exclude web export from release scope.

## 13. Recommended next actions

1. Keep NO-GO and all release flags disabled.
2. Have the active ACS agents complete their existing PR-specific revisions; do not duplicate their edits.
3. Reconcile #433/#436 on a dedicated integration review after both source branches stabilize.
4. Fix analytics event ordering and harden analytics RLS in their dedicated workstreams.
5. Resolve the client/server entitlement mismatch before any paid-access pilot.
6. Obtain explicit CFI and Systems Lab review decisions.
7. Arrange physical/device acceptance and controlled packaging verification.
8. Obtain separate authorization for the read-only subscriber inventory and run only aggregate/redacted queries.
9. Prepare an isolated hosted verification environment and recovery rehearsal; do not deploy or invoke from this phase.
10. Re-run all targeted validators and CI on the final integrated candidate before any owner GO decision.

**Final recommendation:** **NO-GO. READY FOR OWNER REVIEW only.** Release-ready does not mean release-authorized, and no action in this report changes that boundary.
