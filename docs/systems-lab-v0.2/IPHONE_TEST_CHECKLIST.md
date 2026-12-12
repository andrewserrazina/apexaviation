# Systems Lab: initial physical iPhone test (owner)

Tester: Andrew. Record actual results only. **Every device gate stays PENDING until this sheet is filled in and committed with results.**

Device: iPhone model ________ iOS ________ Safari / other ________ Date ________

`?review` = review mode: no sign-in, nothing saved to your account, no analytics. Test once in review mode, then once signed in (A4 only).

## Review URLs

| For | URL |
|---|---|
| A. #362 Systems Lab v0.2 (gate G4) | https://claude-systems-lab-v0-2.apexaviation.pages.dev/systems-lab/?review |
| A. Pitot-static lab, #362 | https://claude-systems-lab-v0-2.apexaviation.pages.dev/systems-lab/pitot-static?review |
| B. Engine lab, #374 (gate L4) | https://claude-lab002-r2-polish.apexaviation.pages.dev/systems-lab/o360-engine?review |

## A. Hub and pitot-static (#362 release)

- [ ] A1. The hub loads in under about 3 s. The Pitot-Static card is readable, Lab 002 appears under "In technical review", and nothing is cut off or sideways-scrolls.
- [ ] A2. Pitot lab: Explore (drag the model, controls respond), Learn (step through the lesson), Check (answer and see the score). No layout overlap in portrait.
- [ ] A3. Rotate to landscape and back: you keep your place, and the model stays visible.
- [ ] A4. **Signed in** (open `/systems-lab/` without `?review` and sign in): finish one Check. Reload and confirm the result shows. Then open the Portal and tap "Systems Lab": it lands on the hub.
- [ ] A5. Settings → Accessibility → Display & Text Size → Larger Text (one or two steps up): text stays readable with no overlap.
- [ ] A6. Settings → Accessibility → Motion → Reduce Motion on: no autoplaying animation.

## B. Engine lab (#374; LAB 002 release; preview only)

- [ ] B1. Opens on Explore at 90°: the stroke card says **Intake**, the intake valve shows **open** and the exhaust **closed**.
- [ ] B2. Cutaway: the section shows clearly, with IN and EX tags on cylinder 1's valves. Exterior: finned cylinders, plugs and propeller flange are recognisable.
- [ ] B3. One-finger orbit and pinch zoom are smooth. The page doesn't scroll while you gesture on the engine.
- [ ] B4. Tap a piston, then choose "Connecting rod" from the list: the panel names the part and it turns gold.
- [ ] B5. Play for **2 minutes**: motion looks smooth (no visible stutter) and the phone isn't noticeably warm. Record: smooth / some stutter / poor.
- [ ] B6. Pause for 1 minute: no warmth or battery drain while paused.
- [ ] B7. The "Why it matters" text under each stroke and under the timeline shows the **revised wording**, with the "Draft · pending instructor review" chip.
- [ ] B8. Learn: "Step 1 of 8" visible. The engine stays pinned above the step while reading. Finish the guided lesson and the knowledge check.
- [ ] B9. Reduce Motion on: no autoplay, view buttons jump instead of glide, no combustion flash.

The full engine checklist for other devices is `LAB002_R3_DEVICE_ACCEPTANCE_CHECKLIST.md` on the #374 branch.

## Results

| Part | Pass / Fail / Notes |
|---|---|
| A (G4) | |
| B (L4, iPhone portion) | |

Still needed after this iPhone pass, all PENDING: an SE-class iPhone, a mid-range Android, a tablet, and a desktop with two browsers.
