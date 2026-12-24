# Systems Lab completion acceptance matrix

**Audit basis:** detached worktree `origin/main` at `df94aeb9c2af451ace6c0110841091c213ef3476`.
**Scope:** read-only completion audit of SL-001 O-360 Diagnose and the related Systems Lab v0.2/LAB002 package. No source, deployment, migration, merge, approval, or production record was changed by this audit.

## Status vocabulary

- **PASS** — evidence is present and the stated gate is satisfied for the scope named.
- **FAIL** — an executed check contradicts the gate.
- **BLOCKED** — the gate requires evidence or an external action that is absent or not authorized.
- **NOT APPLICABLE** — the gate does not apply to this release; it is not a substitute for missing evidence.
- **NOT VERIFIED** is used in notes where a source records a claim but this audit cannot treat it as independently verified.

## Executive disposition

| Release question | Status | Audit finding |
|---|---|---|
| SL-001 code is merged | **PASS** | Merge commits for PR #398 (`04699be`) and PR #402 (`973353b`) are ancestors of `df94aeb`. |
| SL-001 content is enabled in the repository registry | **PASS** | `site/systems-lab/content/labs.json` marks O-360 Diagnose `released` and points to `o360-engine-diagnose.json`; the local release-gate tests pass. |
| SL-001 content is deployed to the raw production site | **PASS** | Read-only HTTP checks returned 200 for the released Diagnose JSON, the superseded Diagnose JSON, the Pitot Diagnose draft, the old 0.1.1 manifest, and `/systems-lab/o360-engine`. This confirms raw-site publication, not a safe packaged deployment. |
| Production is using the release packager | **BLOCKED** | The local packager is correct, but the current live raw-site checks still expose files the package excludes. The owner exception in `SL001_APPROVAL_RECORD.json` records this as not a pass. |
| Content approval exists | **PASS (recorded owner decision only)** | `SL001_APPROVAL_RECORD.json` records owner approval and CFI/CFII owner attestations for SL-001. This audit does not convert that record into independent instructor evidence. |
| Independent instructor/content review exists | **BLOCKED / NOT VERIFIED** | The record explicitly says the reviewer is the owner/approver and that no second independent instructor reviewed o3-dx-05/06/07 or the illustrations. |
| Student experience is verified | **BLOCKED** | Existing browser evidence is emulated Chrome; physical-device, Safari/WebKit, VoiceOver/TalkBack, and real student runs are absent. |
| Overall completion | **BLOCKED** | Code and local validators are green, but packaging, physical/accessibility evidence, live persistence, and unresolved technical-reference gates prevent a verified completion claim. |

## Acceptance matrix

| ID | Gate | Status | Evidence / finding |
|---|---|---:|---|
| G-01 | Correct repository/base and clean audit scope | **PASS** | HEAD is `df94aeb`; worktree was detached and had no reported changes before this report. Only this report is being added. |
| G-02 | PR #398 Engine Diagnose implementation merged | **PASS** | `04699be` is `Merge PR #398 — SL-001 Engine Diagnose v1`; it is an ancestor of HEAD. |
| G-03 | PR #402 Diagnose promotion merged | **PASS** | `973353b` is `Merge PR #402 — SL-001 release: O-360 Diagnose v0.3.1`; it is an ancestor of HEAD. |
| G-04 | Release registry coupling | **PASS** | Registry marks `o360-four-stroke` and Explore/Learn/Check/Diagnose as released; Diagnose references `/systems-lab/content/o360-engine-diagnose.json`; components reference `/systems-lab/content/o360-four-stroke-components.json`. |
| G-05 | Diagnose content schema and scenario count | **PASS** | `o360-engine-diagnose.json` is v0.3.1, released, and contains seven scenarios: o3-dx-01 through o3-dx-07. Local Systems Lab suite: **117/117 pass**. |
| G-06 | Existing scenarios preserved | **PASS** | The SL-001 test asserts scenarios 01–04 are byte/content-equivalent to the approved 0.2.0 file and that the original file remains unchanged. |
| G-07 | Preignition scenario (o3-dx-05) | **PASS (code/content contract)** | Described, not simulated; hot-spot timing is distinguished from detonation; no invented pressure, temperature, rpm, or power values; POH/AFM framing is present. Human instructional approval remains recorded owner evidence only. |
| G-08 | Detonation scenario (o3-dx-06) | **PASS (code/content contract)** | Normal ignition versus later uncontrolled combustion is distinguished; high-power/lean/cooling context is framed as contributing conditions, not a confirmed diagnosis; no generic pilot procedure is taught. Human instructional approval remains recorded owner evidence only. |
| G-09 | Spark-plug-fouling / magneto-check scenario (o3-dx-07) | **PASS (code/content contract)** | Roughness and excessive drop identify an ignition-path problem, not a certain fouled plug; no-drop and out-of-limit outcomes are no-go; safe return for maintenance is graded best; POH/AFM controls limits and procedures. Human instructional approval remains recorded owner evidence only. |
| G-10 | Magneto-check grading correction | **PASS** | Local test explicitly verifies that returning for maintenance is never penalized and that unresolved out-of-limit takeoff choices are incorrect. |
| G-11 | Conceptual illustrations and accessibility text contract | **PASS (validator)** | Illustrations are debrief-only, labelled conceptual/not simulated, not to scale, and have text equivalents. Validator rejects unlabelled, malformed, or unsupported illustration kinds. |
| G-12 | O-360 engine package coupling | **PASS (web registry/test coupling)** | Diagnose references package `o360-engine/0.1.2`; the manifest and release tests pin the package/assets and preserve Explore/Learn/Check files. |
| G-13 | Components package coupling | **PASS** | Components v0.2.0 is released, has eight selectable-part descriptions, and is included in the SL-001 release assets. Hash and digest checks pass after the repository's documented CRLF→LF normalization. |
| G-14 | Native/mobile O-360 package availability | **BLOCKED for native distribution** | `mobile-expo/systems-lab/release.json` bundles Pitot-Static only; native O-360 Diagnose is not implemented. This is not a blocker to the web-only SL-001 scope, but it blocks any claim of native parity. |
| G-15 | Release-record hashes | **PASS** | All five SL-001 asset hashes match `SL001_RELEASE.json` when normalized to LF, exactly as the release-package tests do. Raw byte hashes differ because this checkout uses CRLF; that is line-ending normalization, not content drift. |
| G-16 | Source references for new scenarios | **PASS (recorded/read sources)** | PHAK 25C, AFH 3C, TCDS Rev 20, and Lycoming L192B are recorded as read/verified for the new scenarios in `TECHNICAL_REFERENCE_REGISTER.md` and the SL-001 document. |
| G-17 | Carried-over R7 reference gate | **BLOCKED** | FAA-H-8083-32B edition/section confirmation for carried-over o3-dx-03/04 remains open in the reference register. |
| G-18 | Current TCDS comparison / FAA authentication | **BLOCKED** | LAB002 records Rev 21 comparison/authentication as incomplete/open; the O-360 0.1.2 manifest also keeps `tcds_latest_compared` and `faa_authentication` false. |
| G-19 | ACS mapping | **PASS at task level; BLOCKED at element level** | PA.I.G, PA.II.F, and PA.IX.C task tags are validated. Element-level mapping remains pending because the exact FAA ACS PDF/elements were not accepted as release evidence. |
| G-20 | Offline attempt persistence in code | **PASS** | Four local offline tests pass: owner-scoped queueing, idempotent replay, foreign/expired-row rejection, queue cap, and readiness/ACS isolation. |
| G-21 | Offline persistence in a real production Supabase path | **NOT VERIFIED** | Tests use an in-memory fake server; repository documents read-only RLS/unique-index checks, but this audit did not perform a real signed-in production submission or reconnect readback. |
| G-22 | Production packaging rules | **PASS (local artifact)** | `node scripts/systems-lab/package-site.mjs --src site --out <temp> --channel production` completed: 214 copied, exactly three excluded: the superseded O-360 Diagnose JSON, Pitot Diagnose draft, and old 0.1.1 manifest. The 117-test suite also passes package fail-closed and registry checks. |
| G-23 | Packaged artifact is the live production artifact | **BLOCKED** | Live HTTP returned 200 for the three files the local production package excludes, and for the raw engine page. `production_draft_exclusion` is explicitly an owner exception, not a pass. |
| G-24 | Production navigation / enabled mode | **PASS in code; NOT VERIFIED end-to-end live** | Registry and local release tests expose Diagnose as released and preserve Explore/Learn/Check. A live page walkthrough of the seven-scenario student flow was not performed in this audit. |
| G-25 | Deployment status | **PASS for raw publication; BLOCKED for controlled package deployment** | Raw production URLs are reachable. No evidence shows the Cloudflare build command/output directory has been changed to use the packager; the live result indicates it has not. |
| G-26 | Content published versus content approved | **PASS / separate** | The content is published in the repository and reachable at the raw production URL. Publication does not prove independent instructor approval; approval is only the recorded owner decision described above. |
| G-27 | Physical iPhone + Safari | **BLOCKED / NOT VERIFIED** | The record contains an owner-reported iPhone test but no model, iOS version, checklist results, or reproducible evidence. This audit did not perform a device test. |
| G-28 | Physical Android + Chrome | **BLOCKED / NOT VERIFIED** | Explicitly unverified in the approval record; no device, OS, browser, or per-item evidence exists. |
| G-29 | VoiceOver | **BLOCKED / NOT VERIFIED** | The record says the owner reported testing with VoiceOver, but D1–D6 per-item outcomes and iPhone details are absent. This audit did not test VoiceOver. |
| G-30 | TalkBack | **BLOCKED / NOT VERIFIED** | Explicitly unverified. No Android screen-reader evidence exists. |
| G-31 | iPhone/Android orientation, touch, performance, heat, and reduced motion | **BLOCKED / NOT VERIFIED** | Existing evidence is Playwright/Chromium emulation. The device checklists require physical touch/orientation, frame-rate, heat, paused battery/heat, and screen-reader observations. |
| G-32 | Offline physical-device experience | **BLOCKED / NOT VERIFIED** | The code contract is tested, but D6 requires a physical phone in airplane mode, offline submit, reconnect, and a persisted attempt readback. No such evidence is recorded. |
| G-33 | Existing e2e evidence | **PASS as recorded evidence; NOT independently rerun here** | SL-001 records 223/223 emulated checks and regression suites 145/145, 76/76, 96/96, and 67/67. The current audit independently reran the local Node suite, not the Playwright suites. |
| G-34 | Local Systems Lab validators | **PASS** | `node --test "test/systems-lab/*.test.mjs"`: **117 tests, 117 pass, 0 fail** on Node v26.13.1. Packager CLI also completed successfully in a temporary output directory. |
| G-35 | Rollback documentation | **PASS (documented, not exercised against production)** | SL-001 runbook defines promotion revert, faster Pages rollback, code rollback, no database rollback, and offline-row behavior. No production rollback was executed or authorized. |
| G-36 | Rollback rehearsal | **PASS (local test only)** | `release-package.test.mjs` verifies withdrawal restores redirects and excludes engine assets. A live rollback/deploy rehearsal is not evidenced. |
| G-37 | No production/source side effects from this audit | **PASS** | No source, deployment, migration, merge, or content-approval files were changed; the only intended artifact is this report under `docs/completion-sprint-review/`. |

## Explicit state separation

| State | Result | Meaning in this audit |
|---|---|---|
| Code merged | **PASS** | #398 and #402 merge commits are in the current main ancestry. |
| Code deployed | **PASS for raw site / BLOCKED for packaged deployment** | Raw files are live; the required packager is not evidenced as the active Cloudflare build. |
| Feature enabled | **PASS in registry and local release gates / NOT VERIFIED in a live student walkthrough** | The registry says released and tests expose the mode; no live interactive student run was used as proof. |
| Content approved | **PASS as recorded owner decision** | Owner approval and owner CFI/CFII attestations are recorded. This is not independent instructor evidence. |
| Content published | **PASS** | The release content is in `main` and the released Diagnose file returned HTTP 200. Draft/superseded files are also exposed by the raw site. |
| Student experience verified | **BLOCKED** | No complete physical-device, Safari, Android, VoiceOver, TalkBack, or real offline student acceptance record exists. |

## Required closure evidence

1. Wire Cloudflare Pages `apexaviation` to the documented production packager and verify the three excluded URLs return 404 plus a filtered registry.
2. Record a completed physical acceptance matrix for a current iPhone/Safari, SE-class iPhone, mid-range Android/Chrome, tablet, and desktop browsers.
3. Record D1–D6 per-item results, including VoiceOver and TalkBack, with device/OS/browser versions; do not replace them with owner attestations or emulation.
4. Perform a real signed-in offline attempt and reconnect/readback test, or explicitly leave it blocked.
5. Close or waive the R7 edition/section and TCDS Rev 21/authentication gates with an explicit owner decision; do not treat the current manifest's open flags as verified.
6. If native parity is in scope, implement and validate the O-360 package in the native bundle; otherwise keep the scope explicitly web-only.

**Audit conclusion:** local implementation, content invariants, grading, package construction, hashes, and rollback mechanics are green. The release is not completion-verified because packaging is not live, physical/accessibility evidence is incomplete, real offline persistence is not evidenced, and technical-reference gates remain open.
