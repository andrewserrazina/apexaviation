# LAB002-R3: Engine model refinement and final instructional polish

Branch `claude/lab002-r2-polish` (PR #374), stacked on `claude/systems-lab-v0.2` (#362).
Draft. Not merged, not deployed, not promoted. The lab stays CANDIDATE.

## What changed

| Area | Change |
|---|---|
| 3-D engine (`lib/engine3d.js`) | New procedural technical-illustration model, a clean section cutaway, part highlighting, eased camera presets, rendering only when something changes |
| Opening state (`o360-app.js`) | Explore opens at 90° of cylinder 1's cycle instead of 0° |
| Callouts | Owner-supplied "Why it matters" text in a separate draft file (`content/o360-four-stroke-callouts.json`), shown on preview hosts only, pending instructor acceptance (see `LAB002_R3_CALLOUTS_ACCEPTANCE.md`) |
| Accessibility | Valve rows on the timeline are named IN / EX. The followed cylinder's valves carry IN / EX tags in the cutaway |
| Tests | New `test/systems-lab/o360-r3.test.mjs`. New R3 checks in `o360.e2e.mjs`. The draft callouts file is added to the release-package exclusion list |

**Untouched:**
- Mechanics: `lib/o360-cycle.js` and its APOS parity fixtures.
- Content: lesson, quiz, diagnose and component content, the package manifest, and the instructor-approval digests (still match).
- Data: progress saving, analytics, entitlements and databases.
- The pitot-static lab.
- No new dependencies or assets: only the already-vendored three.js r170 and its `OrbitControls` and `BufferGeometryUtils` add-ons are used.

## Model geometry

The model has two kinds of geometry, and the source states which is which (`REPRESENTATIVE` constant in `engine3d.js`).

### Taken from the package manifest

These are the same values the R2 model used. They are unchanged.

- bore 5.125 in and stroke 4.375 in (TCDS E-286)
- crank radius
- educational rod length (rod-to-crank ratio 3.6, labelled an approximation in the manifest)
- deck height and clearance
- cylinder pitch and stagger
- cylinder numbering and sides (confirmed in the manifest)
- rotation sense

Piston, rod, crank and valve **motion** come only from `lib/o360-cycle.js`, which is parity-tested against APOS.

### Representative illustration geometry

None of this is a Lycoming dimension. It is sized from the bore so proportions read correctly.

| Part | R2 | R3 |
|---|---|---|
| Crankcase | box | Rounded hollow shell with front and rear walls, vertical parting line, nose section, rear accessory housing, oil sump |
| Cylinder barrel | open tube with 7 discs | Steel sleeve with a mounting flange at the case pad and about 12 thin cooling fins (one lathe solid) |
| Cylinder head | box | Finned head with deeper fins and a shallow combustion-chamber roof (lathe solid) |
| Rocker box | none | Rounded cover over the rockers at the outer end of the head, merged with the two pushrod tubes |
| Valves | stick plus disc | Tulip-head poppet valves with stems and spring-retainer collars, fore and aft of the cylinder axis. Intake blue, exhaust red, IN/EX tags |
| Valve train | none | Coil springs that compress with lift, rockers that rock on a pivot, pushrods that move with the rocker |
| Spark plugs | none | Two per head (dual ignition, as in the approved component text): electrode, thread, hex, ceramic insulator, terminal |
| Piston | plain cylinder | Crown, three ring grooves, hollow skirt, wrist pin |
| Connecting rod | box | Tapered rod profile with big-end and small-end eyes. Fixed length, as a real rod has |
| Crankshaft | plain cylinder | Main journal, one throw per cylinder (two cheeks with representative fixed balance webs and a crankpin; the webs stand for the integral counterbalance shown in Lycoming IPC PC-306-A4M Fig. 6, and no pendulum dampers are drawn, since TCDS E-286 Note 12 gives those only to "6" models), and a propeller flange with six bolt heads, so rotation shows from outside |

### Accuracy notes

- The valve, rocker, pushrod and spark-plug **layout** is schematic. The approved component text already says "Valve and plug positions in this model are schematic." Moving the valves fore and aft (they were above and below) lets the section plane pass through both valve stems, so both show in the cutaway.
- Visual valve travel is exaggerated so it is visible (0.10 scene units at full normalised lift). The manifest already notes that "valve lift is drawn as a smooth curve of normalised height."
- No dimension, part shape or arrangement was taken from Lycoming drawings or parts catalogues.

## Visual improvements

- **Cutaway is now a clean section.** The model is cut by the plane through the cylinder axes:
  - Static shells (case, barrels, heads, plugs) lose their upper half, and the cut faces show in matte gold.
  - Moving parts stay whole, as in a technical cutaway illustration.
  - The rocker boxes and pushrod tubes turn faint so the rockers show.
  - The gas column is drawn as a half-section in the stroke colour.
  - This replaces R2's 14 %-opacity ghost.
- **Materials and lighting:**
  - consistent PBR palette: grey painted case, steel barrel, aluminium head and piston, polished crank and rod, ceramic plug insulators
  - three-light rig plus a soft contact shadow
  - combustion glow from one moving light, which follows the cylinder in its spark window
- **Camera:**
  - The view auto-fits the model at every aspect ratio.
  - Presets ease over 0.65 s, and jump instantly under reduced motion.
  - Damping is on, except under reduced motion.
  - Pan is off, so the engine can't be lost off-screen.
- **Selection:** tapping a part, or choosing it from the list, tints every matching mesh gold, in addition to the text panel.
- **Labels:** smaller cylinder-number badges. IN/EX tags on the followed cylinder's valves in the cutaway.

## Opening state

| | R2 | R3 |
|---|---|---|
| Crank angle at load | 0° (TDC, valve overlap: intake and exhaust both open) | 90° (`EXPLORE_START_CRANK`) |
| Simplified strokes view | Intake | Intake, piston half-way down |
| Valve-events view | intake lift 0.25, exhaust lift 0.25 (overlap) | intake lift 0.98, exhaust lift 0 (closed). The exhaust closes 20° ATDC in the model |

The test checks this against the cycle model (`o360-r3.test.mjs`) and in the browser (`o360.e2e.mjs`, reduced-motion context).

The whole 720° cycle, overlap included, is still reachable with the slider and transport. The guided lesson's own steps still set their own angles (step 2 still starts at TDC).

## Performance (R2 → R3)

Measured with headless Chrome using SwiftShader, a software GPU. This is slower than any real device, but it compares the two builds fairly. Same machine, same viewport, reduced-motion context, cutaway view.

| Metric | R2 desktop 1440×900 | R3 desktop | R2 phone 390×844 @2x | R3 phone |
|---|---|---|---|---|
| Draw calls per rendered frame | 74 | 81 | 74 | 81 |
| Triangles per rendered frame | about 7,000 | about 41,000 | about 7,000 | about 41,000 |
| Frames rendered while paused | continuous (about 6/s in software, 60/s on hardware) | **0** | continuous | **0** |
| Median frame time while playing | 100 ms | 117 ms | 67 ms | 83 ms |
| Page ready | 1.7 s | 2.1 s | 0.8 s | 0.8 s |
| JS heap | 10.3 MB | 18.6 MB | 11.6 MB | 10.1 MB |

Raw numbers: `screenshots/r3/perf_before_r2.json` and `perf_after_r3.json`.

How the cost was kept down:
- Each finned barrel and head is one lathe mesh.
- Plugs, rocker boxes and tubes are merged per cylinder.
- One shared spark light replaces four.
- An image-based environment map was tried and removed. It cost about 2.4× the frame time in software rendering for a barely visible difference.

Net effect: the model is richer, it renders nothing while the student reads or the engine is paused, and the cost while playing is modestly higher. Real-GPU numbers (frame rate on a mid-range phone) belong to the physical-device checklist.

## Regression results (2026-12-10, final code)

| Suite | Result |
|---|---|
| `node --test test/systems-lab/` | 84 / 84 (78 existing + 6 new R3) |
| `test/systems-lab/e2e/o360.e2e.mjs` | 76 / 76: desktop, iPhone, small Android, plus a reduced-motion context. Includes render budget, idle rendering, opening state, callouts, IN/EX rows, part list |
| `test/systems-lab/e2e/v02.e2e.mjs` | 146 / 146: hub, both labs, 6 device profiles, 200 % zoom, **no-WebGL fallback** |
| `test/systems-lab/e2e/package.e2e.mjs` | 83 / 83: production packaging excludes the draft callouts |
| `test/systems-lab/e2e/lab.e2e.mjs` (pitot-static, unchanged) | 67 / 67 |
| `node --check` on changed modules | clean |

Test changes:
- **New** `o360-r3.test.mjs`.
- **New** R3 checks in `o360.e2e.mjs`.
- `release-package.test.mjs` lists the new draft file as excluded from production.
- `o360.e2e.mjs` now waits for the R2 tab-change smooth scroll to finish before measuring the pinned engine on phones. It intermittently measured mid-scroll.

## Screenshots (`screenshots/r3/`)

- `compare_<desktop|phone>_<angle>.png` puts R2 (left) beside R3 (right). The camera preset and engine state match (crank 90°, cylinder 1 followed). Angles: exterior 3/4, exterior rear, cutaway 3/4, cutaway rear, cutaway top.
- `after_desktop_page_explore.png`, `after_desktop_page_learn.png`, `after_phone_page_explore.png` and `after_phone_page_learn.png` show full-page previews.
- `after_desktop_highlight_rod_zoom.png` shows the connecting rods highlighted after choosing "Connecting rod" in the list.

## Remaining limitations

1. **Representative, not authentic, valve train.** The layout is schematic, not the O-360's actual arrangement: valve angle, rocker geometry, pushrod routing, and intake and exhaust port positions. Making it authentic needs verified source drawings and instructor review.
2. **New parts have no descriptions.** Springs, rockers, pushrods, plugs, the sump and the flange are not tappable. Adding them needs new component text, which needs instructor review.
3. **The section cut is fixed.** The plane always runs through the cylinder axes. There is no adjustable section or per-part cutaway.
4. **Dense fin section.** Seen from some angles, the cut fins form a dense gold comb. That is accurate to a finned section, but a little busy.
5. **Exaggerated valve travel.** Valve travel stays visually exaggerated, as in R2.
6. **Real-hardware performance is unmeasured.** It needs the physical-device checklist (`LAB002_R3_DEVICE_ACCEPTANCE_CHECKLIST.md`).
7. **Callouts await acceptance.** Until instructor acceptance, the callouts appear only on preview hosts and are not in the production package.
8. **Existing release gates still apply.** The TCDS E-286 current-revision comparison and the instructor technical review are still open (manifest `review.open_gates`).
