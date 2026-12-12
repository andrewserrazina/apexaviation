# LAB002-R3: Physical-device acceptance checklist

**Preview:** `https://claude-lab002-r2-polish.apexaviation.pages.dev/systems-lab/o360-engine?review`

`?review` means: no sign-in, nothing saved to any account, no analytics.

Record one column per device. Suggested minimum set:
- a recent iPhone (Safari)
- an older or smaller iPhone (SE class)
- a mid-range Android (Chrome)
- an iPad or tablet
- a desktop or laptop (Chrome and Safari or Edge)

Mark each check ✓ pass, ✗ fail (with a note), or n/a.

Device / OS / browser: ____________________   Tester: ________   Date: ________

## 1. Load and first impression
- [ ] The page loads in under about 5 s on a normal connection. The engine appears with no error banner.
- [ ] It opens on **Explore**, following cylinder 1, at **90°**. The stroke card reads **Intake**, with intake valve **open** and exhaust valve **closed**.
- [ ] The engine is centred and fully visible in the 3-D view, with no part cut off at the edges.
- [ ] Hero: one clear "Start the guided lesson" button. The disclaimer is visible.

## 2. 3-D model and interaction
- [ ] **Exterior:** finned cylinders, heads with rocker covers, two spark plugs per cylinder, crankcase and propeller flange are all recognisable.
- [ ] **Cutaway:** clean section with gold cut faces. Pistons with ring grooves, rods, crank throws and both valves of each cylinder are visible.
- [ ] Cutaway: **IN** and **EX** tags show on the followed cylinder's valves.
- [ ] Drag or one-finger orbit is smooth, with no stutter or jumps.
- [ ] Pinch or scroll zoom works and stops at sensible limits. The page itself doesn't zoom or scroll while gesturing on the engine.
- [ ] The **3/4, Rear and Top** buttons glide to the view, or jump with Reduce Motion on.
- [ ] **Tap a part:** a piston, rod, valve, barrel, head, crankshaft or crankcase is named in the panel and turns gold in the model.
- [ ] Choosing a part from the list does the same.
- [ ] **Play:** pistons, rods, crankshaft, propeller flange bolts, valves, springs, rockers and pushrods all move smoothly together.
- [ ] Play: a combustion glow appears in the cylinder that just fired.
- [ ] **Pause** freezes everything. Steps of −5° and +5° and the slider reach every angle 0–719°, including valve overlap near the end of exhaust.

## 3. Instruction
- [ ] Stroke card: colour stripe, stroke name, valve tiles (filled dot = open, hollow = closed) and explanation are readable.
- [ ] **"Why it matters"** callout under each stroke (Intake, Compression, Power, Exhaust) and under the timeline. Each carries the "Draft · pending instructor review" chip.
- [ ] Timeline: stroke names readable. The **IN** and **EX** row labels are legible over the bars.
- [ ] Learn: "Step 1 of 8" visible. On phones the step card is visible under the pinned engine without scrolling, and the engine stays pinned while reading.
- [ ] Complete the guided lesson, then the knowledge check. Scoring shows correctly.
- [ ] Diagnose (draft tab): a scenario opens, scores and gives feedback.

## 4. Performance and device health
- [ ] Animation looks smooth (about 30 fps or better) on the **mid-range Android** and the **older iPhone**.
- [ ] After 2 minutes of Play, the device is not noticeably hot and the browser shows no "this page is slowing down" warning.
- [ ] **Paused for 1 minute:** no ongoing heat or battery drain. The page renders nothing while idle.
- [ ] Switch away and back to the tab: the animation resumes correctly.

## 5. Accessibility
- [ ] **Reduce Motion** on (iOS: Settings → Accessibility → Motion; Android: Remove animations). No autoplay, camera presets jump, no combustion flash, no fades.
- [ ] Larger text (iOS Dynamic Type or browser zoom 200 %): no overlapping or clipped text, and no sideways scrolling.
- [ ] Desktop keyboard: Tab reaches tabs, view buttons, transport, slider, selects and lesson buttons with a visible focus ring. Arrow keys switch tabs.
- [ ] Screen reader spot check (VoiceOver or TalkBack): stroke changes are announced, and buttons have names.
- [ ] Strokes and valves can be told apart without colour: names on the stroke card, the timeline and the IN/EX tags.

## 6. Fallback
- [ ] With WebGL off (desktop Safari: Develop → Experimental Features; or Chrome `--disable-webgl`), a text note replaces the 3-D view.
- [ ] Without WebGL, the transport, stroke card, timeline, lesson and check still work, and the note does not stay pinned over the content.

## 7. Orientation
- [ ] Phone landscape: the engine fills most of the screen, nothing overlaps, and controls are reachable by scrolling.
- [ ] Rotating the device mid-lesson keeps the place, and the engine stays in view. Note whether a camera preset is needed to re-centre it.

**Result:** ☐ Accepted ☐ Accepted with notes ☐ Not accepted

Notes:
