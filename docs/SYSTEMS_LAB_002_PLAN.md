# Systems Lab 002: Inside the Engine — Lycoming O-360-A4M

Status: **prototype / CANDIDATE: not instructor-approved.** Instructor technical review pending. Not merged, not
deployed, not in the portal menu. Builds on the unmerged Systems Lab v0.1 (PR #349).

## 1. Architecture

```
APOS (authority)                                  apexaviation site/ (student experience)
modules/systems/o360_engine/                      site/systems-lab/
  system.toml   spec + sources + status   ──┐       packages/o360-engine/0.1.1/manifest.json  (copied, hashed)
  cycle.py      crank-angle → per-cylinder   │       lib/o360-cycle.js   browser port of cycle.py
                stroke, valve lift, piston   │       lib/engine3d.js     three.js scene, procedural geometry
  web_export.py manifest + reference ────────┘       o360-app.js         transport, timeline, lesson, quiz
                fixtures (147 crank angles)          content/o360-four-stroke-lesson.json
tests/test_o360_engine.py (17)                    test/systems-lab/o360-parity.test.mjs  (port == APOS fixtures)
                                                  test/systems-lab/e2e/o360.e2e.mjs       (real Chrome)
```

- APOS owns every engine fact and the cycle model. The browser port must reproduce APOS's fixtures exactly
  (parity test). The manifest records the APOS commit and SHA-256 of `cycle.py` and `system.toml`.
- No Blender or Python runs in the browser or on a server. A future Blender exterior will arrive as a GLB in the
  package, the same way the pitot lab ships `pa28-140.glb`.
- Same sign-in gate as the pitot lab (any signed-in member; localhost skips it). See audit item A7 on entitlement.

## 2. Asset and reference inventory

| Item | Where | Status |
|---|---|---|
| FAA TCDS E-286 Rev 20 (2009) | cited in `system.toml` | Read. Rev 21 exists on FAA DRS: **compare before release** |
| Lycoming Operator's Manual 60297-12 | cited for rotation, firing order, numbering | **Not read** (>10 MB download; owner approval asked) |
| Lycoming illustrated parts catalog (O-360) | — | Not obtained. Needed for a credible exterior |
| FAA-H-8083-25C (PHAK) ch. 7 | lesson phase sources | Used |
| FAA-H-8083-32B (AMT Powerplant) ch. 1 | valve timing explanation | Used |
| Engine model + spec | APOS `systems/o360-four-stroke` @ `2bfbb41` | Committed, not pushed |
| Web package 0.1.0 | `site/systems-lab/packages/o360-engine/0.1.1/` | Manifest only (geometry is procedural) |
| Reference fixtures | `test/systems-lab/fixtures/o360-engine-0.1.1.reference.json` | Test-only, not shipped |

Spec status (from the manifest): **confirmed** — type 4HO-A, bore 5.125 in, stroke 4.375 in, 361 cu in, 8.5:1,
180 hp at 2,700 rpm, spark 25° BTC, Slick 4051/4050 magnetos, MA-4-5 carburetor, 261 lb dry, A4M = A4A except
magnetos. **Pending** (operator's manual) — rotation, firing order 1-3-2-4, cylinder numbering.

## 3. Student UX flow

1. Portal → Systems Lab → *Inside the Engine* (menu entry added only after review).
2. **Engine** tab: cutaway plays slowly on open (paused if reduced motion). Play/pause, speed, ±5°, scrubber,
   follow a cylinder, exterior/cutaway, three camera presets. Tap a part to see what it does.
3. Timeline toggles **Simplified strokes** (180° each) vs **Valve events** (lead, lag, overlap — representative,
   labelled as not O-360 cam data).
4. **Guided lesson**: 8 steps that drive the engine (crank angle, view, focus) as the student reads.
5. **Knowledge check**: 7 questions with sourced feedback; pass mark from the lesson file.
6. **Sources & limits**: confirmed vs pending specs and every approximation.
7. (Planned, A6) result saved to `portal_lesson_progress` and mapped to the ACS powerplant area.

Known UX gaps: on phones the guided lesson text sits below the engine, so the student scrolls between them; the
canvas leaves empty space under the engine in portrait. Both are layout fixes for M2.

## 4. Technical accuracy checklist (instructor review)

- [ ] Rotation direction and viewpoint match 60297-12.
- [ ] Firing order 1-3-2-4 and 180° spacing match 60297-12.
- [ ] Cylinder numbering and left/right placement match 60297-12.
- [ ] Spark at 25° BTC shown on the correct cylinder at the correct angle.
- [ ] Valve-event figures are clearly labelled representative, not O-360 cam timing.
- [ ] Stroke boundaries labelled as a teaching simplification.
- [ ] Rod ratio 3.6 labelled educational (real rod length not in TCDS).
- [ ] No rpm/power/temperature implied by the animation speed.
- [ ] Exterior labelled representative until built from the parts catalog.
- [ ] Every quiz answer is supported by its cited source.
- [ ] TCDS Rev 21 compared with Rev 20; any changes reflected.
- [ ] No statement that the engine is installed in AIR-001 or any Apex aircraft.

## 5. Milestones

| M | Scope | Exit |
|---|---|---|
| M0 ✅ | Smallest demonstrable prototype: APOS model + export, browser port with parity, 3-D cutaway, 720° cycle, transport, lesson, quiz, sources tab | 17 APOS tests, 38 lab unit tests, 46/46 real-Chrome e2e checks (desktop, iPhone, small Android, login gate) |
| M1 | Facts: read 60297-12 and TCDS Rev 21, resolve the three pending items | Checklist items 1–3, 11 ticked |
| M2 | Instructor technical review; mobile layout fixes; save quiz result (A6) | Review signed off, status → APPROVED in APOS |
| M3 | Representative exterior from APOS (Blender → GLB in the package), registered with `apos systems` | Exterior reviewed against parts catalog |
| M4 | Portal menu entry, merge, deploy (owner authorization) | Owner go |
| M5 | Release 2: MA-4-5 carburetor (below) | Its own review |

## 6. Part C — Release 2 plan: MA-4-5 carburetor cutaway

Starts only after the four-stroke prototype passes technical review.

| Feature | Model | Notes |
|---|---|---|
| Airflow and venturi | Qualitative flow lines that speed up through the venturi, pressure drop shown as a gauge-less colour cue | Bernoulli explanation from PHAK ch. 7; no numbers |
| Fuel bowl, float, needle valve | Float rises and closes the needle as the bowl fills | Geometry representative; part names from the MA-4-5 parts list |
| Discharge nozzle | Fuel delivered at the venturi in proportion to airflow | Qualitative |
| Throttle | Butterfly valve angle drives airflow | Linked to the four-stroke engine speed only qualitatively |
| Mixture | Mixture control restricts fuel; lean/rich shown by colour | No EGT/power values unless independently verified |
| Carburetor heat | Air routing switch: filtered ram air vs heated air from the exhaust shroud (unfiltered) | Source: PHAK ch. 7 |
| Carburetor icing | Ice builds at the venturi and throttle valve under a temperature/humidity band | Band taken from the FAA carburetor icing probability chart, shown as qualitative risk, not a prediction |
| Fixed-pitch prop indication | Scenario: rpm drop from icing; applying carb heat gives a further drop, then a rise as the ice melts | Direction of change only, no rpm values |

Required for release 2: source citation per explanation, an explicit "modeling limitations" list in the manifest,
the same CANDIDATE label and instructor review, APOS-owned model + parity fixtures.

## 7. Part D — integration notes

- Reuses APOS export conventions (`apex.web-package/1` manifest, provenance hashes, review block).
- No server-side Blender. Authentication unchanged (same Supabase session as `portal.html`).
- ACS link: map the lab to the powerplant knowledge area and write lab completion to `portal_lesson_progress` (audit A6).
- Existing production and approved assets untouched (pitot package 0.1.0 unchanged).
- No Apex Explains episode is created for this work.

## 8. Open owner decisions

1. Approve downloading Lycoming Operator's Manual 60297-12 (>10 MB) to resolve the three pending facts.
2. Systems Labs: premium All-Access feature; free accounts retain saved records but not interactive access (resolved by MEM-036/v200).
3. Merge order: #349 (pitot lab) must merge before this branch.
