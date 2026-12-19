# SL-001 deployment and rollback runbook (O-360 Diagnose v1)

Prepared 2026-12-18 by Claude Code; updated 2026-12-19 with the owner's release decision and device-evidence exception (section 6). Execution is logged in section 7.

## 1. What deploys

| PR | Branch | Contents |
|---|---|---|
| #398 | `claude/sl001-engine-diagnose` | Draft content 0.3.1, runner illustration support, offline attempt queue, tests, docs, approval record |
| #402 | `claude/sl001-promote-diagnose` (contains #398) | Registry: O-360 Diagnose `released`; content and component statuses `released`; `SL001_RELEASE.json`; release tests driven by the release records |

**Production effect after #402 is on `main`:**
- `apexaviationtx.com/systems-lab/o360-engine` shows a Diagnose tab with 7 scenarios.
- The hub lists the O-360 Diagnose challenge. Pitot Diagnose stays draft and hidden.
- In Explore, part selection shows the approved component descriptions (`o360-four-stroke-components.json`) instead of the one-line lesson notes. The released Explore code is unchanged: the pinned `o360-app.js` already loads them whenever Diagnose is visible.
- New production files: `content/o360-engine-diagnose.json`, `content/o360-four-stroke-components.json`, `lib/diagnose-illustration.css`. The superseded `content/o360-four-stroke-diagnose.json` (0.2.0) stays excluded.

**Not changed:** no locked Explore, Learn or Check file (`o360-app.js`, `o360-engine.html`, `o360.css`, `lib/o360-cycle.js`, `lib/engine3d.js`, `systems-lab.css`), no Pitot file, no database schema, no entitlement, no customer message.

## 2. Gates: all must be true before merging

| # | Gate | Evidence location | Status 2026-12-19 |
|---|---|---|---|
| G1 | Grading correction | `SL001_APPROVAL_RECORD.json` `gates.grading_correction` | Done |
| G2 | Owner content approval | `owner_content_approval` | Done (owner, 2026-12-18, stated in chat) |
| G3 | CFI/CFII technical review of o3-dx-05/06/07 and illustrations, per scenario | `gates.technical_instructor_review` | Done: owner Andrew Serrazina, CFI/CFII, approved 05/06/07 and illustrations (PR #402 comment 7871917922; owner attestation, Claude did not review) |
| G4 | Source decision | `gates.source_decision` | Done (owner approved content as cited) |
| G5 | Physical iPhone Safari, Android Chrome, VoiceOver, TalkBack (checklist D1–D6 in `SL001_ENGINE_DIAGNOSE_V1.md` §11) | `gates.physical_device_accessibility` | **Owner exception, not a pass** (section 6) |
| G5b | Live production excludes unreleased files (the package does; Pages serves the raw tree) | `gates.production_draft_exclusion` | **Owner exception, not a pass** (section 6b) |
| G6 | Offline attempt persistence | `gates.offline_attempt_persistence` | Done |
| G7 | CI green on the final heads of #398 and #402 | GitHub checks | Checked at merge time; logged in section 7 |
| G8 | Owner sign-off: `owner_signoff` (decision, date, content digest) **and** `SL001_RELEASE.json` `owner_release_approval` set to the same date; `decision: approve` | both records | Done: 2026-12-19, `decision: approve_with_owner_exception`, sign-off names the G5 exception (PR #402 comment 7872008022) |

The release tests enforce G3, G5 and G8 through `test/systems-lab/tools/approval-record.mjs`. Only G5 and G5b may be satisfied by an owner exception; the validator rejects an exception on any other gate, any recorded results on an excepted gate, any unclassified required item, and a sign-off that does not name the exception.

## 3. Procedure (once G1–G8 are true)

1. Record the G3 and G5 evidence (or the G5 owner exception) and the G8 sign-off in a commit on #398, then merge #398 into #402.
2. Confirm CI is green on both heads: `physics-parity-and-content`, `lint-test-build`, `typecheck-and-test` and `estimator`.
3. Merge #398 into `main`. Nothing visible changes in production, because Diagnose is still draft.
4. Check that production still returns 404 for `/systems-lab/content/o360-engine-diagnose.json`.
5. Merge #402 into `main`. Cloudflare Pages `apexaviation` builds `main` with `node scripts/systems-lab/package-site.mjs`, using the production channel.
6. Wait until the Cloudflare Pages check on the merge commit reports "Deploy successful".
7. Run the live verification (section 4).

## 4. Live verification (after step 6)

| Check | Expected |
|---|---|
| `GET /systems-lab/content/o360-engine-diagnose.json` | 200; `version` 0.3.1, `status` released |
| `GET /systems-lab/content/o360-four-stroke-diagnose.json` | 404 in the package. Live: 200 accepted under G5b until Pages uses the packager |
| `GET /systems-lab/content/pitot-static-diagnose.json` | 404 in the package. Live: 200 accepted under G5b; Pitot Diagnose must still be absent from every page |
| `GET /systems-lab/lib/diagnose-illustration.css?v=0.3.0` | 200 |
| `/systems-lab/o360-engine#diagnose` in a browser | Diagnose tab visible; 7 scenarios; feedback only after Submit; "Conceptual … not physically simulated" illustration in debriefs 5–7 |
| Explore, Learn, Check on the same page | Load as before; Check has 7 questions; guided lesson advances |
| Pitot lab | Explore, Learn and Check only |
| Signed-in attempt | One `systems_lab_attempts` row: `attempt_type` diagnostic_scenario, `lab_version` 0.3.1. Check by read-only query of your own test account only |
| Physical phone (checklist D7) | Same as the browser row |

## 5. Rollback

| Trigger | Action | Effect |
|---|---|---|
| Any live check fails, or an instructional error is found | Revert the #402 merge commit on `main` (`git revert -m 1 <merge>`), push, and wait for the Pages deploy | Diagnose returns to draft. Production returns 404 for the content again and Explore falls back to the one-line notes. Existing attempt rows stay valid self-checks, and readiness is never affected |
| Need to roll back faster than a build | Cloudflare dashboard → Pages `apexaviation` → Deployments → roll back to the previous production deployment (owner) | Immediate. Follow up with the git revert so `main` matches |
| A defect in the #398 code itself | Revert the #398 merge after the #402 revert | Restores the earlier runner and progress code. Queued offline attempts on devices are then not resent, and are harmless |

No database migration is involved, so there is no data rollback.

## 6. Owner release exception (G5), 2026-12-19

**Decision.** The owner, Andrew Serrazina (CFI/CFII), stated "I want to release this as is." (PR #402 comment 7872008022) and authorized release of Diagnose v0.3.1 in chat on 2026-12-19. The project precedent is the LAB002-R5 release (merge `8f952ec`), which also went ahead on the owner's explicit direction with partial device coverage, recorded as not evidence that the device gate passed.

| Item | Status | Source |
|---|---|---|
| Physical iPhone, Safari | Owner-reported: tested and approved. Model and iOS version not recorded | comment 7871980656 |
| VoiceOver | Owner-reported: testing performed on a physical iPhone in Safari. Item outcomes not recorded | comment 7871991807 |
| Physical Android, Chrome | **Unverified** | — |
| TalkBack | **Unverified** | — |
| Checklist D1–D6, item by item | **Unverified** | — |

Claude performed no device or screen-reader test. Emulated Chrome results (section 4 of `SL001_ENGINE_DIAGNOSE_V1.md`) are not physical-device evidence.

**Residual risk.** Android Chrome layout, touch or offline-queue differences; TalkBack and VoiceOver announcement order, grouping and focus after Submit; older or smaller iPhones.

**Why the risk is bounded.** Diagnose is self-check practice and never counts toward portal readiness. Explore, Learn and Check files are unchanged and byte-pinned. Emulated small-Android, iPhone SE, tablet, 200% zoom, no-WebGL and offline checks pass. Rollback is one revert with no database change.

**Monitoring after release (owner or nominated tester).**
1. Run D2, D4 and D6 on a physical Android phone in Chrome with TalkBack. Record device, OS version and per-item results in `SL001_ENGINE_DIAGNOSE_V1.md` §11.
2. Record per-item D1, D3 and D5 results and the iPhone model and iOS version.
3. Watch for student reports about Diagnose on Android or with screen readers.
4. When all items are recorded, change `gates.physical_device_accessibility` to `done` with results and remove the exception in a follow-up PR.

**Rollback triggers.** Any item showing Diagnose unusable on a supported platform, a screen reader unable to complete a scenario, or an instructional error: follow section 5.

## 6b. Owner release exception (G5b): raw-site draft-file exposure, 2026-12-19

**Decision.** The owner stated they are not concerned about the publicly accessible draft JSON files and directed release without waiting for the Cloudflare Pages build change (PR #402 comment 7872473892; chat instruction the same day).

**Why policy permits it.** The Systems Lab gating model is navigation gating, not access control: `lib/release.js` states that every file under `site/` is static and public. The packager is defense in depth, and the requirement to use it live (`docs/mob03b/MOB03C.md`) is an owner-set release condition, which the owner may accept as a risk. No student, customer or credential data is involved. Gates that protect instructional accuracy, grading, sources, physics and the packaged artifact cannot be excepted, and the validator rejects any attempt.

**Scope (pinned by `release-package.test.mjs`).** Exactly what the raw site serves beyond the package after #402:
- `systems-lab/content/o360-four-stroke-diagnose.json` (superseded 0.2.0)
- `systems-lab/content/pitot-static-diagnose.json` (unreleased draft)
- `systems-lab/packages/o360-engine/0.1.1/manifest.json` (superseded)
- `systems-lab/content/labs.json` served unfiltered (draft metadata visible, draft modes not linked)

Every other file is byte-identical in the raw and packaged trees. If a new unreleased file appears on the raw site, the test fails and the release is blocked until a new decision is made.

**Still required (verified, not excepted).** Draft modes are hidden from production navigation. Explore, Learn and Check are unchanged. The packaged artifact excludes all four items.

**Follow-up.** The owner sets the Pages build to `node scripts/systems-lab/package-site.mjs --src site --out dist`, output `dist`, root at the repository root, and redeploys `main`. Then: 404 for the three files and a filtered registry, mark G5b done, and remove the exception.

## 7. Execution log

| Step | Result |
|---|---|
| 2026-12-19: CI on #398 head `3cf20dd` and #402 head `5ff3446` | All checks green; Supabase Preview skipped |
| 2026-12-19: merge #398 to `main` | `04699be06bb99c1b0615f1e420ffe19ae79a5c47`; GitHub shows #398 merged. Pages deploy successful. Supabase Preview failed with "Remote migration versions not found in local migrations directory", the same failure as on the previous `main` commits `1948ce8`, `3d1dc87` and `91ef7d3`; no `supabase/` file changed |
| 2026-12-19: step 4, draft exclusion after #398 | **Failed.** `apexaviationtx.com` and `apexaviation.pages.dev` return 200 for `content/o360-engine-diagnose.json` (draft) and, as before this merge, for `pitot-static-diagnose.json` and `o360-four-stroke-diagnose.json`. Production Pages serves the raw `site/` tree, not the packaged artifact. This is the existing blocker recorded in `docs/mob03b/MOB03C.md` (2026-12-15), which needs separate owner authorization to change the Pages build settings. The Diagnose UI stays hidden because the registry marks it draft |
| 2026-12-19: merge #402 | **Not performed.** Stopped at step 4: the live draft-exclusion check cannot pass until Pages builds with `node scripts/systems-lab/package-site.mjs --src site --out dist` (output `dist`, production channel on `main`) |
| 2026-12-19: G5b recorded | Owner exception for raw-site exposure (comment 7872473892); scope pinned by test; unit 117/117 |
| 2026-12-19: pre-merge live check of production (after #398) | 51/51: Pitot Diagnose hidden and never fetched; O-360 Diagnose hidden before release; Explore, Learn and Check working on desktop, iPhone SE and small-Android emulation. Supabase client stubbed (no database writes) |
| 2026-12-19: CI on #402 head `3f7d8ed` | All checks green; Supabase Preview skipped |
| 2026-12-19: merge #402 to `main` | `973353bb149f531762bb71aa5ca1445f53a3b797`, on base `8055720` (#407, `mobile-expo` only, disjoint). GitHub shows #402 merged. Pages `apexaviation` deploy successful. Supabase Preview failure is the existing one |
| 2026-12-19: live files | Registry: O-360 Diagnose released, Pitot Diagnose draft. `o360-engine-diagnose.json` 0.3.1, released, 7 scenarios. The 5 released assets and `o360-app.js` match the pinned SHA-256 byte for byte. The three G5b files return 200, as accepted |
| 2026-12-19: live browser verification | 132/132 (desktop, iPhone SE, small Android; Chrome emulation, not physical devices): hub links only the O-360 Diagnose challenge; Pitot Diagnose hidden and not fetched; all 7 scenarios open, show no feedback before Submit, grade best answers, and show conceptual illustrations in 05–07; Explore shows the released component text; Learn renders; Check has 7 questions and submits; no console errors |
| 2026-12-19: Pitot `lab.e2e.mjs --base` on production | 64/67. The 3 failures are one check that assumes a preview host (End key to the draft Diagnose tab). On production, End correctly lands on the last visible tab (Check) for Pitot and on About for O-360. No Pitot file changed |
| 2026-12-19: rollback | Not needed |
