# SL-001: Engine Diagnose v1 (GitHub issue #397)

**Status:** Draft on branch `claude/sl001-engine-diagnose` (content 0.3.1 after release hardening, section 10). **Not released.** No merge, deploy, content promotion, entitlement change, production write or customer communication has been made. Promotion of any part needs instructor review and explicit owner approval.

**Agents:** Claude Code (analysis, implementation, tests). Codex was not used. No agent has reviewed or approved the instructional accuracy of this content.

## 1. Read-only audit

### 1.1 The four existing scenarios

`content/o360-four-stroke-diagnose.json` 0.2.0 (`package` o360-engine/0.1.1):

| ID | Topic | Simulated | Approval evidence | Gaps |
|---|---|---|---|---|
| o3-dx-01 | Stroke from valves and piston direction | Yes (crank 330°) | Owner approval record 2026-12-06 (`instructor-approval-record.json`, content hash pinned) | — |
| o3-dx-02 | Firing order 1-3-2-4 | Yes (crank 370°) | Same | — |
| o3-dx-03 | Valve open at the wrong time | Described | Same | Source R7 edition and section unconfirmed |
| o3-dx-04 | Compression loss | Described | Same | Source R7 edition and section unconfirmed |

Two caveats on the approval evidence:

- **No independent review:** the approval record itself states that it is the owner's (CFI/CFII) approval as recorded by Claude, not an independent technical review.
- **Inconsistent review text:** the file's own `review.status` still says "Not yet reviewed". The two records disagree about wording; the hash pin in the approval record is what the test suite enforces.

Test coverage before SL-001:

- **Unit tests:** schema validation, and every machine-checked observation compared against the cycle model.
- **Browser (e2e):** only o3-dx-02 was exercised in a browser.

### 1.2 Renderer and persistence paths

| Surface | Diagnose for O-360 | Persistence |
|---|---|---|
| Web, preview hosts (localhost, branch `*.pages.dev`) | Rendered by `o360-app.js` → `lib/diagnose.js` when the registry mode is `draft` | `systems_lab_attempts` row (`attempt_type` `diagnostic_scenario`, `item_id`, `client_attempt_id`; v172) through `recordScenarioAttempt`, with 3 tries |
| Web, branch preview `?review` | Rendered | No sign-in, no writes |
| Web, production | Not shown: draft modes are hidden (`release.js`); the production registry drops them | — |
| Production package (`scripts/systems-lab/package-site.mjs`) | Draft content files are excluded from the artifact | — |
| Native (`mobile-expo/systems-lab`) | **Not implemented:** only Pitot-Static is bundled (`release.json`) | — |

**Persistence gap (found in the audit; fixed in hardening, section 10):** scenario attempts made while offline were not queued; after 3 tries the result was lost. They are now queued on the device under the member's own key and resent on reconnect or the next submit, idempotently.

### 1.3 Registry, allowlist and review gates

- **Registry:** the O-360 lab is `released`, with Explore, Learn and Check `released` and Diagnose `draft`.
- **Production packaging:** the allowlist ships only framework files and released assets. `lib/diagnose.js` and `systems-lab.css` are framework files, so they *are* in production. They are inert there, because no released mode uses Diagnose.

Release blockers for Diagnose v1:

1. Instructor (CFI/CFII) technical review of o3-dx-05 to 07 (section 7), plus owner sign-off for each scenario and for the conceptual illustrations.
2. ~~Source decision~~: owner approved the content as cited on 2026-12-18 (FAA sources for o3-dx-05/06; L192B plus FAA for o3-dx-07).
3. R7 edition and section, for the carried-over o3-dx-03 and 04.
4. Owner decision on carrying the four approved scenarios into the 0.3.0 file (section 2, conflict C-1).
5. Physical-device checks and a real screen reader (only emulated Chrome was tested).
6. ~~Offline queueing for scenario attempts (R-6)~~: done in hardening.
7. Owner sign-off in `SL001_APPROVAL_RECORD.json` (prepared, pins the 0.3.1 content hash, all human decisions pending) and the separate promotion PR. **Owner only.**

## 2. Conflicts with the issue and how they were handled

| # | Conflict | Handling |
|---|---|---|
| C-1 | The issue says to add scenarios to `o360-four-stroke-diagnose.json` and reconcile its `package` 0.1.1 → 0.1.2. That file's content is hash-pinned by the 2026-12-06 owner approval record, and a test fails on any change ("re-review required"). Updating the pin would falsify an approval. | The approved file is **unchanged**. A new draft file, `content/o360-engine-diagnose.json` 0.3.0 (package 0.1.2), carries the four scenarios byte-identical (enforced by a test), plus the three new ones. The registry's draft Diagnose `content` field points to it. That field is not student-facing text, so the registry's approval digest is unchanged (tested). |
| C-2 | The issue's visualization MVP wants overlays on the engine cutaway. `o360-app.js`, `o360-engine.html` and `o360.css` are hash-pinned by the LAB002-R5 release record for the released Explore, Learn and Check modes. | No released or pinned file was changed. The illustrations are rendered by the shared Diagnose runner (`lib/diagnose.js`), from content, in the debrief only. The engine cutaway still shows the normal state for reference. Overlays on the 3-D engine would need a new R5-style release record. |
| C-3 | The issue asks for Lycoming references with revision dates. No Lycoming document is available locally, and none was read for these topics. | Only FAA documents that were read are cited (section 4). Lycoming sources are recorded as **not obtained**, and as a release blocker. Nothing was cited from memory. |
| C-4 | The issue names the new scenarios DX-05 to DX-07. Existing IDs use the `o3-dx-NN` form, which is the form stored in `systems_lab_attempts.item_id`. | IDs are `o3-dx-05`, `o3-dx-06` and `o3-dx-07`. |
| C-5 | The issue asks for keyboard, screen reader, mobile, no-WebGL and reduced-motion checks. | All are covered by emulated Chrome checks (section 6). A real screen reader and physical devices were **not** tested. |

## 3. What was implemented

| File | Change |
|---|---|
| `site/systems-lab/content/o360-engine-diagnose.json` (new) | v0.3.0 draft: o3-dx-01 to 04 carried over unchanged; o3-dx-05 Preignition, o3-dx-06 Detonation and o3-dx-07 Spark plug fouling. All three are described, not simulated, with 3 reasoning steps each and a conceptual illustration in the debrief. |
| `site/systems-lab/content/labs.json` | Draft Diagnose `content` path only. Status stays `draft`; no text changed. |
| `site/systems-lab/lib/diagnose.js` | Optional `debrief.illustration`, either a crank strip or a table: static HTML, a text equivalent always shown, the visual part `aria-hidden`, rendered only after the answers are submitted. Validator: `validateIllustration`, which requires a "conceptual … not simulated" label. Fully backward compatible. |
| `site/systems-lab/systems-lab.css` | Styles for the illustration, using existing tokens, with a phone layout and no animation. |
| `test/systems-lab/sl001-engine-diagnose.test.mjs` (new) | 15 unit tests. |
| `test/systems-lab/e2e/sl001.e2e.mjs` (new) | 223 browser checks (emulated). |
| `test/systems-lab/release-package.test.mjs` | Adds the new draft to the expected production exclusions. |
| Docs | This file, plus updates to the scenario register, reference register and review checklist. |

Every scenario requires an answer to every step before any feedback appears; this is the existing runner behaviour, now covered by tests.

## 4. Sources (read for this work)

| ID | Document | Edition | Pages and sections used | Status |
|---|---|---|---|---|
| R4 | FAA-H-8083-25C PHAK | 2023 | ch. 7: p. 7-9 (Mixture Control, plug fouling from a rich mixture); pp. 7-15 to 7-16 (Ignition System, magneto check, "no drop is not normal"); pp. 7-19 to 7-20 (Detonation, Preignition, "often occur simultaneously"); Glossary (Detonation, Preignition) | **Verified 2026-12-18** against the local copy `APOS/references/faa/PHAK/faa-h-8083-25c.pdf` |
| R3a | FAA-H-8083-3C AFH | 2021 | ch. 2, p. 2-21 (Before-Takeoff Check: magneto operation within limits, per the AFM/POH) | **Verified 2026-12-18**, local copy |
| R5 | FAA TCDS E-286 | Rev 20 (2009-08-10) | Ignition timing 25° BTC (already used by o3-dx-01) | Verified (Lab 002) |
| R8 | FAA-S-ACS-6C | November 2023 | Task titles PA.I.G, PA.II.F and PA.IX.C confirmed from the local copy `APOS/references/faa/ACS/private_airplane_acs_6.pdf` | Task level **verified**; element codes are not shown to students (see 7.4) |
| R9 | Aircraft POH/AFM | Per aircraft | Referenced generically; no values shown | — |
| R11 | Lycoming Service Letter L192B, Spark Plug Fouling | 1988-01-19 | Whole letter (2 pages): lead fouling from low operating temperature with a rich mixture, causing misfiring; operator recommendations | **Verified 2026-12-18** from lycoming.com; listed current and applicable to O-360 series engines in Lycoming index SSP-112-15 (July 2025). Cited in o3-dx-07 |
| R6 | Lycoming Operator's Manual 60297-12 (O-360 series) | 8th Ed. 2007 (rev. 2009) | Already verified 2026-11-30 for rotation, numbering and firing order (Lab 002). Its detonation/preignition sections were **not read** for SL-001 and are not cited | Owner accepted the content as cited (2026-12-18) |

## 5. Technical limitations

1. **No fault physics.** The engine model has none: no combustion pressure, temperature, rpm, power, mixture, ignition system or spark plugs. All three new scenarios are **described, not simulated**. The runner, the configuration, every fault observation and every limitation say so.
2. **The illustrations are conceptual.** Positions on the crank strip show only the order of events (and the spark before top centre); they are not to scale and are not O-360 data. The table explains which plugs fire on each magneto position; no instrument response is generated from the cycle engine.
3. **No values.** No rpm, temperature, pressure or POH limit values appear anywhere (tested). Magneto-drop limits and every procedure are deferred to the POH/AFM.
4. **No unique diagnosis.** No cockpit indication is presented as identifying a fault. The over-claiming choices ("is confirmed", "the only likely cause", "A spark plug is fouled") are never `best` (tested).
5. **No repair.** Maintenance troubleshooting and repair are not taught. The fouling scenario ends in a no-go decision, with diagnosis and repair left to maintenance.
6. **Phones:** while scrolling the debrief on a phone, the released lab's pinned engine viewer covers the top of the screen. That is existing R2 behaviour in pinned files.
7. **Preview hub:** on preview hosts, the hub fetches the 47 KB 0.3.0 file to count scenarios. Production does not fetch it.
8. **Cache-busting:** resolved in hardening. The illustration styles moved from `systems-lab.css` (now byte-identical to `main`) to `lib/diagnose-illustration.css?v=0.3.0`, loaded on demand by the runner, so no pinned file or cache key changes.

## 6. Tests (run 2026-12-18, Node v26.13.1, Chrome with Playwright device emulation)

| Suite | Result |
|---|---|
| `node --test "test/systems-lab/*.test.mjs"` | 108 / 108 (93 existing + 15 new) |
| `e2e/sl001.e2e.mjs`: 5 emulated devices, plus no-WebGL with reduced motion, plus production host | 223 / 223 |
| `e2e/v02.e2e.mjs` (regression) | 145 / 145 |
| `e2e/o360.e2e.mjs` (regression) | 76 / 76 |
| `e2e/package.e2e.mjs` (regression) | 96 / 96 |
| `e2e/lab.e2e.mjs` (regression) | 67 / 67 |

Also checked: a mutation check of the new unit tests. Five deliberate content faults all produced failures, and the content was restored afterwards.

**Not tested:** physical iPhone or Android devices, Safari/WebKit, a real screen reader (VoiceOver or TalkBack), real Supabase writes (a stub was used), and offline/reconnect for scenario attempts (not implemented, R-6).

## 7. Instructor review checklist (CFI/CFII; reviewer completes)

Open a branch preview with `?review` (no sign-in, no writes), then Inside the Engine → Diagnose → scenarios 5 to 7.

### 7.1 o3-dx-05 Preignition

- [ ] The definition matches PHAK p. 7-19: ignition before the normal ignition event, from a residual hot spot (carbon deposit, cracked insulator, other damage).
- [ ] The risk statement (excessive pressure on the piston during compression, high temperature, possible severe damage) is accurate and not overstated.
- [ ] Step 3 correctly treats rising temperature and power loss as non-specific (PHAK p. 7-20).
- [ ] The plausible/incorrect verdicts and all 10 feedback texts are fair.

### 7.2 o3-dx-06 Detonation

- [ ] The description ("ignition starts normally, then part of the mixture explodes instead of burning smoothly") is acceptable. **Decide whether to introduce the term "end gas"** (used in the issue, not in the PHAK); it was deliberately not used without a source.
- [ ] The contributing factors match the PHAK p. 7-19 list. The scenario's lean, high-power long climb is a reasonable example.
- [ ] The response wording defers to the POH/AFM and claims no reliable in-flight diagnosis.
- [ ] The PHAK prevention advice (enriched mixture and shallow climb in takeoff and initial climb) is summarized correctly.

### 7.3 o3-dx-07 Spark plug fouling

- [ ] The magneto-check reasoning matches PHAK pp. 7-15 to 7-16: exceeding the limit, or stopping on one magneto, means do not fly; no drop at all is not normal; the causes include fouled plugs, wires and timing.
- [ ] The high-elevation rich-mixture context matches PHAK p. 7-9.
- [ ] "Do only what this airplane's POH/AFM provides, then repeat the check" is the right framing, and no clearing procedure is implied as universal.
- [ ] The 0.3.1 decision step (owner correction): returning for maintenance is always graded safe, and a POH/AFM procedure plus recheck is also acceptable; only take-off choices are incorrect. Confirm wording.
- [ ] Lycoming L192B citation is appropriate as background for fouling (it is an owner/operator letter; no procedure from it is taught).
- [ ] The table illustration is accurate as a concept. It does not say which magneto feeds which (upper or lower) plug, because that varies.

### 7.4 Cross-cutting

- [ ] ACS task mapping: o3-dx-05 and 06 → PA.I.G and PA.IX.C; o3-dx-07 → PA.II.F and PA.I.G. Candidate element codes for the reviewer to confirm, not shown to students:
  - PA.I.G.K1c, K2, R1, R2
  - PA.II.F.K1b, K1c, R4
  - PA.IX.C.K1
- [ ] The conceptual illustrations (combustion crank strip, magneto table) are acceptable as labelled. Animated combustion illustrations remain a separate owner gate and were **not** built.
- [ ] Lycoming references: supply them, or accept FAA-only sourcing.
- [ ] Carried-over o3-dx-01 to 04: unchanged text, and the R7 edition still to be confirmed.
- [ ] Reading on your own phone.

### Sign-off

| Item | Reviewer | Date | Result / notes |
|---|---|---|---|
| o3-dx-05 Preignition | | | |
| o3-dx-06 Detonation | | | |
| o3-dx-07 Spark plug fouling | | | |
| Conceptual illustrations | | | |
| Use the 0.3.0 file in place of the approved 0.2.0 file (owner) | | | |
| Promote Diagnose to `released` (owner, separate approval) | | | |

## 8. Risk register

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| R-1 | Students read the conceptual illustrations as O-360 data | Low | Medium | Conceptual label, "not to scale", text equivalent, limitations; debrief only |
| R-2 | Cockpit symptoms taken as diagnostic | Medium | High | Every final step makes the indications non-specific; over-claiming answers are never best (tested) |
| R-3 | Content taught as a procedure, or as pilot-performed repair | Low | High | POH/AFM deferral, no values, no repair wording (tested) |
| R-4 | Draft shown in production | Low | High | Mode `draft`; file excluded from the production artifact and registry (unit and e2e tests) |
| R-5 | Approved content drift | Low | Medium | Approved 0.2.0 file untouched; 0.3.0 carries scenarios 1 to 4 byte-identical (tested) |
| R-6 | Scenario attempt lost offline | Low | Low | Fixed: per-member local queue, idempotent by `client_attempt_id` (unit + e2e) |
| R-7 | Lycoming sources incomplete for preignition/detonation | Certain | Medium | L192B verified for fouling; FAA-only for 05/06 pending owner/reviewer source decision |

## 9. Go / no-go

- **Go** for instructor review on a branch preview.
- **No-go** for release, pending blockers 1 to 7 in section 1.3.

## 10. Release hardening (PR #398 owner brief, 2026-12-18)

| Brief item | Result | Evidence |
|---|---|---|
| 1. Fouling grading | **Done.** o3-dx-07 `decide` step reframed: "Returning for maintenance is always an acceptable choice"; POH/AFM procedure + recheck also acceptable; only take-off choices incorrect. Content 0.3.1. | Unit test `o3-dx-07 grading: a safe return for maintenance is never penalized` |
| 2. Sources | FAA citations re-checked. **Lycoming L192B verified and cited** (fouling). 60297-12 identified, not read. Source-sufficiency proposal for 05/06 recorded for owner/reviewer decision. | Section 4; `SL001_APPROVAL_RECORD.json` `source_decision` |
| 3. Approval record | **Approved with one owner exception (2026-12-19).** Owner CFI/CFII technical review of o3-dx-05/06/07 and illustrations recorded from PR #402 comment 7871917922 (owner attestation; Claude did not review). Owner sign-off names the device exception. Gate test validates both (`tools/approval-record.mjs`). | `SL001_APPROVAL_RECORD.json`; test `release gate: ...` |
| 4. Devices / screen readers | **Owner exception, not a pass.** Owner-reported (PR #402): physical iPhone Safari tested and approved; VoiceOver testing performed. **Unverified:** Android Chrome, TalkBack, D1–D6 per-item results, iPhone model/iOS. Claude performed no device test. Post-release plan in `SL001_APPROVAL_RECORD.json`. | `gates.physical_device_accessibility.exception` |
| 5. Offline attempts | **Done.** Per-member queue (max 50, 30 days), resend on `online` and next submit, oldest first, duplicate = saved, foreign/expired rows never sent, permanent errors dropped. Production verified read-only: RLS on; insert/select own only; unique `(profile_id, client_attempt_id)`; no function or view reads the table. Portal readiness excludes lab data (`portal/test/labEvidenceIsolation.test.js`, CI). | 4 unit tests; e2e `android_small_offline` |
| 6. Package / cache / CI | No draft leak (unit + e2e). `systems-lab.css` restored byte-identical to `main`: this fixes the **Mobile CI `typecheck-and-test` failure** on 5f131d3, caused by the native Pitot bundle inlining that file (native `lab:verify` re-verified locally: hash 3cc7085e…, unchanged). No Explore/Learn/Check pinned file modified. | CI on new head; section 6 |
| 7. Promotion PR | Prepared separately (`claude/sl001-promote-diagnose`); its CI fails the release gate by design until item 3/4 human evidence is recorded. | Promotion PR body |

## 11. Manual acceptance checklist (owner or delegated tester; record results in `SL001_APPROVAL_RECORD.json`)

Use the branch preview `https://claude-sl001-engine-diagnose.apexaviation.pages.dev/systems-lab/o360-engine?review#diagnose`.

| # | Device / AT | Check | Pass criteria |
|---|---|---|---|
| D1 | iPhone, Safari (note iOS version) | Scenarios 5–7 start to finish | Readable without zoom; no horizontal scroll; choices tappable; feedback only after Submit; illustration and "In words" text visible |
| D2 | Android phone, Chrome (note version) | Same as D1 | Same |
| D3 | iPhone + VoiceOver | Navigate a scenario by swipe | Each question read as a group with its choices; result announced/focused after Submit; illustration read via caption and "In words" text, not the visual strip |
| D4 | Android + TalkBack | Same as D3 | Same |
| D5 | Either phone, reduced motion on | Open Diagnose | Nothing animates in the debrief |
| D6 | Either phone, signed in, airplane mode | Submit scenario 6 offline, then reconnect and reload | Feedback shown offline; attempt appears once in progress after reconnect |
| D7 | Production URL after deploy | `apexaviationtx.com/systems-lab/o360-engine#diagnose` | Diagnose visible with 7 scenarios; Explore/Learn/Check unchanged |
