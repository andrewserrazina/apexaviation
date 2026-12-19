# SL-001 deployment and rollback runbook (O-360 Diagnose v1)

Prepared 2026-12-18 by Claude Code. **Nothing in this runbook has been executed.** The owner has authorized deployment (PR #398, 2026-12-18) conditional on the gates below; that authorization is not evidence that the gates are met.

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

| # | Gate | Evidence location | Status 2026-12-18 |
|---|---|---|---|
| G1 | Grading correction | `SL001_APPROVAL_RECORD.json` `gates.grading_correction` | Done |
| G2 | Owner content approval | `owner_content_approval` | Done (owner, 2026-12-18, stated in chat) |
| G3 | CFI/CFII technical review of o3-dx-05/06/07 and illustrations, per scenario | `gates.technical_instructor_review` | **Pending** |
| G4 | Source decision | `gates.source_decision` | Done (owner approved content as cited) |
| G5 | Physical iPhone Safari, Android Chrome, VoiceOver, TalkBack (checklist D1–D6 in `SL001_ENGINE_DIAGNOSE_V1.md` §11) | `gates.physical_device_accessibility` | **Pending** |
| G6 | Offline attempt persistence | `gates.offline_attempt_persistence` | Done |
| G7 | CI green on the final heads of #398 and #402 | GitHub checks | #398 green; #402 green except the two evidence gates (G3, G5, owner sign-off) |
| G8 | Owner sign-off: `owner_signoff` (decision, date, content digest) **and** `SL001_RELEASE.json` `owner_release_approval` set to the same date; `decision: approve` | both records | **Pending** |

The release tests enforce G3, G5 and G8: CI on #402 stays red until they are recorded. A simulation with placeholder evidence (not committed) showed all 115 unit tests pass once they are recorded, so no other failure is hidden behind these gates.

## 3. Procedure (once G1–G8 are true)

1. Record the G3 and G5 evidence and the G8 sign-off in a commit on #398, then merge #398 into #402.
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
| `GET /systems-lab/content/o360-four-stroke-diagnose.json` | 404 (superseded file not shipped) |
| `GET /systems-lab/content/pitot-static-diagnose.json` | 404 (still draft) |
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
