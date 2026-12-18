# LAB002-R2: Engine lab visual polish and instructional clarity

Branch `claude/lab002-r2-polish`, stacked on `claude/systems-lab-v0.2` (#362). Draft. Not merged, not deployed.

## Scope

This pass changes presentation only: `o360-engine.html`, `o360.css` and the UI wiring in `o360-app.js`.

**Unchanged:**
- engine mechanics (`lib/o360-cycle.js`, `lib/engine3d.js`)
- lesson, quiz, component and diagnose content JSON
- progress saving and analytics events
- the shared modules (`lib/lesson.js`, `systems-lab.css`), so the pitot-static lab looks exactly as it did

The instructor-approval digest still matches (`node --test test/systems-lab/` passes, 78/78). No approved content was edited, so this pass needs no instructor re-review of content.

All element IDs and test hooks are kept.

## What changed, and why

| Area | Before | After | Why |
|---|---|---|---|
| Hero | The title, a loud prototype chip, the candidate status and a boxed disclaimer all competed for attention. There was no clear first action. | Added a primary "Start the guided lesson" button with "8 short steps, then a 7-question check". The status sits on one quiet line. The disclaimer is still shown on every load, styled as a note instead of a warning box. | First impression: one obvious next step, and less alarm before learning starts. |
| Tabs | Explore, Learn, Check, Diagnose and Sources looked like equal peers. | Explore, Learn and Check are numbered 1, 2, 3. Sources & limits moves to the right as a secondary item. On phones the right edge fades to show that more tabs are available. | Makes the lesson path a guided sequence. |
| Layout (desktop) | The control column scrolled inside a fixed 640 px box, a scroll area within the page. In Learn, the lesson sat below the engine and the whole control column, out of sight on a 900 px screen. | The engine viewport stays pinned to the left and fills the screen height. The right rail scrolls with the page. In Learn, the rail shows a compact stroke strip followed by the lesson, so step 1 is visible next to the engine. | Removes the scroll-inside-a-scroll and puts the lesson where the eye already is. |
| Stroke card ("Now") | Plain bullet facts with a static gold border. | The left stripe takes the stroke's colour (intake blue, compression indigo, power orange, exhaust grey). Facts are labelled tiles, and open valves show a lit dot. A short fade marks each stroke change (off with reduced motion). | Students notice stroke changes without reading every line. |
| Controls | About ten unrelated controls in one undifferentiated stack. | Three labelled cards. **Crankshaft:** play/step, speed, angle, follow. **Cycle timeline:** timing toggle, timeline, legend, all-cylinder row. **Parts:** part details and list. | Less cognitive load: each card answers one question. |
| View buttons | Five equal buttons, wrapping onto the engine. | Two segmented groups: what you see (Exterior/Cutaway) and where you look from (3/4, Rear, Top). | Separates mode from camera, so it is clearer which setting is active. |
| Timeline | SVG stroke labels were stretched by `preserveAspectRatio="none"`, and "Compression" overflowed on phones. | The labels are an HTML row above the bars. The legend no longer orphans "spark". | Legible at every width. |
| All cylinders | A bare table. | Four small tiles coloured by stroke, under the caption "All four cylinders right now". | Shows the 180° spacing of power strokes at a glance. |
| Learn | The progress bar had no text, and the objectives were always expanded. | Shows "Step 1 of 8" under the progress bar. Objectives are open on the first desktop visit and collapsed on phones or when resuming. The disabled Back button is hidden on step 1. | Gives students orientation and gets them into the step faster. |
| Tab switching | Choosing a tab could leave its content off-screen. | A tab chosen by the student scrolls its workspace up to just under the pinned tab bar. | Smoother flow, with no hunting for the content. |
| Check / Sources | Check showed the engine and controls above the quiz. Sources was three plain lists. | Check shows only the quiz, with a one-line self-check note. Sources shows two cards side by side on desktop. | Less clutter where the engine isn't needed. |
| Phones | The phone layout pinned the whole stage. With WebGL unavailable, the fallback note stayed pinned over the controls. | Only the viewer is pinned. Learn and Diagnose show only the lesson or scenario under it, as before. The no-WebGL note no longer pins. | The pinned engine works for every tab, and the fallback is readable. |
| Polish | Default range input, no button feedback. | Gold range thumb, play/pause glyph, press feedback, gentle panel fade-in. All motion is disabled under `prefers-reduced-motion`. | Feels intentional and premium without extra features. |

Screenshots: `screenshots/r2/before_*.png` and `after_*.png`. They cover desktop 1440×900 (Explore, Learn) and phone 390×844 (Explore full page, Learn).

## Verification (2026-12-10, local Chrome via Playwright)

- `node --test test/systems-lab/`: 78/78
- `o360.e2e.mjs`: 54/54 (desktop, iPhone, small Android)
- `v02.e2e.mjs`: 146/146 (hub, both labs, 6 device profiles, 200 % zoom, no-WebGL)
- `package.e2e.mjs`: 83/83

Two e2e checks were updated because the pinned element changed: they now assert that `.o360-viewer` is sticky instead of `.o360-stage`.

## Still to refine before release

1. **Start position.** At crank 0° the stroke card reads "Intake" while the exhaust valve is also open (overlap). This is correct, but a novice may be puzzled by it on the first screen. Starting Explore a little later in intake would avoid it. That changes the initial state, so it needs an owner or instructor decision.
2. **"Why it matters" callouts.** The brief asks for these. Adding new instructional text would need instructor re-review, so none was written. Suggested places: one line per stroke on the stroke card (for example, power: "the only stroke that turns the propeller") and one on the timeline (for example, overlap: "why a rough idle can follow a sticking valve"). This needs a CFI-reviewed copy.
3. **Pitot-static lab.** The pitot-static lab has not had this pass. The shared modules were left alone on purpose. Bringing the same card, segmented-control and numbered-tab patterns into `systems-lab.css` would make the two labs consistent.
4. **Placeholder model.** The 3-D engine is still the representative block model. A higher-fidelity model would do more for perceived quality than any further CSS work.
5. **Real-device check.** The emulated phones look right. Physical iPhone and Android checks are still open, as for v0.2.
