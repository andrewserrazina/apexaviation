# Systems Lab v0.2: architecture

v0.2 extends the v0.1 structure; it adds no build step, framework, server code or new table.

## Layers

```
APOS (authoritative)                      apexaviation site/systems-lab (browser)
modules/systems/pitot_static  ──export──▶ packages/pitot-static/0.1.0   (parity-tested ports)
modules/systems/o360_engine   ──export──▶ packages/o360-engine/0.1.1
                                          lib/  shared framework (v0.2)
                                          content/  registry + lesson/diagnose/component JSON
                                          index.html + hub.js, pitot-static.html + app.js, o360-engine.html + o360-app.js
Supabase (existing project)               portal_lesson_progress, systems_lab_attempts (v168; v169 prepared)
```

Generic behaviour (pitot-static physics, four-stroke cycle) lives in APOS and is aircraft-independent.
Aircraft-specific facts (PA-28-140 geometry, O-360-A4M specification) live in package manifests and content
JSON with sources. The website never computes physics on its own; it runs the exported ports, which are
tested against APOS fixtures.

## Shared framework (`site/systems-lab/lib/`)

| Module | Responsibility |
|---|---|
| `shell.js` | `requireSession` (same Supabase session as the portal; localhost skips), `loadRegistry`, `applyModeGates`, `webglAvailable`, `animationLoop` (stops when the page is hidden), `prefersReducedMotion`, `revealTab` |
| `release.js` | Lab status `released/candidate/planned`, mode status `released/candidate/draft`; drafts visible only on preview hosts (localhost, 127.0.0.1, *.pages.dev) |
| `lesson.js` | `createGuide`: guided steps, objectives, `onStep` for resume |
| `diagnose.js` | Scenario renderer and pure scoring (`evaluateScenario`, `checkObservation`, `validateDiagnoseFile`) |
| `progress.js` | Row builders (pure), resume, mastery levels, local fallback, retry, Supabase I/O |
| `track.js` | Event names, per-page-view dedupe, context (`profile_id`) |
| `dispose.js` | Frees geometries, materials, textures, renderer |

## Content contracts

- Registry `apex.systems-lab-registry/1` (`content/labs.json`): one entry per lab with status, modes, steps,
  objectives and ACS task codes.
- Diagnose `apex.systems-lab-diagnose/1`: scenarios with setup actions (reset/mode/target/advance), observations
  (with optional machine checks verified against the simulator in tests), steps with choices graded
  best/plausible/incorrect, debrief, sources, limitations.
- All content files carry `status` (`draft` until instructor review) and `version`.

## Data

Self-checks only; never ACS evidence; never read by readiness (guard test). See PROGRESS_AND_MASTERY_DESIGN.md.

## Decisions that depart from nothing

No new tables, no new edge functions, no entitlement checks, no changes to readiness, no changes to Apex
Explains episodes or approved packages (pitot-static 0.1.0 and o360-engine 0.1.1 are unchanged).
