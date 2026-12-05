# Systems Lab v0.2: release notes (draft, not released)

Branches: apexaviation `claude/systems-lab-v0.2`, APOS `systems/v0.2-foundation`. Not merged, not deployed.

## For students (once released)

- **Systems Lab home** at `/systems-lab/`: every lab in one place, a "continue where you left off" card and your
  progress. The portal menu now opens this page.
- **Pick up where you left off** in a guided lesson, on the same device now and across devices once the
  database update is applied.
- **Diagnose** (coming after instructor review): read what the instruments or the engine show, decide what is
  going on and get feedback on every choice.
- **Better on phones:** the engine stays on screen while you read each lesson step or answer a question; the
  airspeed lab no longer covers the screen when the phone is sideways; the selected tab stays visible.
- **Engine parts:** a part list with what each part does, what it connects to and where the information comes from.
- **Works without 3-D:** if your device cannot show 3-D, both labs switch to a text view instead of a blank box.

## For the team

- Shared lab framework in `site/systems-lab/lib/` (shell, release gating, diagnose, progress, tracking, disposal).
- Lab registry `content/labs.json`; DRAFT modes visible on preview hosts only.
- Analytics actually sent from lab pages (they were silently dropped before); 9 deduplicated events.
- Migration v169 prepared and tested locally; **not applied**.
- APOS: pitot-static behaviour matrix test; O-360 source register and review checklist. No model or package change.

## Unchanged

Readiness scoring, entitlements and pricing, approved packages (pitot-static 0.1.0, o360-engine 0.1.1),
Apex Explains episodes, the knowledge-check row shape (v168), URLs of both labs (old hashes still work).

## Known limitations

Alternate static source and combined icing not modelled (ps-dx-06 is described); O-360 faults in Diagnose 03/04
are described; valve timing is educational; tested on emulated devices only.
