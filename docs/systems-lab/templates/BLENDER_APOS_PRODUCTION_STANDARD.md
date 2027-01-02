# Blender / APOS production standard: LAB___ (template)

Copy into the lab's spec and fill every `TODO`. Part of the
[Systems Lab production standard](../PRODUCTION_STANDARD.md). Items may be marked *not applicable* only with a
written reason and an approver.

| Field | Value |
|---|---|
| Lab number and title | TODO |
| Lab id (package name) | TODO |
| APOS module | TODO (`modules/systems/<id>/`) |
| Package version | TODO |
| Pinned Blender version | TODO (exact version and build hash) |

## 1. Ownership and source

- APOS (`andrewserrazina/APOS`) owns the facts, the behaviour model, the `.blend` source and the export scripts.
  This repository receives only the exported web package. No Blender or Python runs in the browser or on a server.
- This repository is public. `.blend` files, reference scans and licensed material are not committed here.
- [ ] `.blend` source is versioned in APOS and identified by commit and SHA-256.
- [ ] The file opens on a clean machine with the pinned version: no missing links, absolute paths or required
      add-ons. Third-party add-ons that cannot be avoided are listed with version and licence.
- [ ] Units, scale, up axis and origin are stated. Transforms are applied except where a pivot requires otherwise.
- [ ] Objects, materials and animations have stable, descriptive names. The web code selects parts by these
      names, so a rename is a breaking change.

## 2. Deterministic export

- [ ] One documented command exports from a clean checkout, headless (`--background --factory-startup`), with no
      manual steps in the Blender UI.
- [ ] Export and optimizer tool versions and settings are pinned and committed.
- [ ] Two clean exports from the same commit produce identical SHA-256 for every output. Seeds are fixed and no
      timestamps or machine paths are embedded.
- [ ] The manifest records source commit, script hashes, tool versions and output hashes and sizes.
- [ ] Files in this repository match the manifest byte for byte.

## 3. Asset provenance

- [ ] Every model, texture, image and font has an entry in the asset manifest: origin, author, licence,
      permission to redistribute, and any modification.
- [ ] Every modelled part is tagged **sourced** (with document, revision and page), **educational** or
      **representative**.
- [ ] No geometry is traced or copied from a manufacturer drawing or catalog without recorded permission.
- [ ] Generated (including AI-generated) assets are declared, and are never evidence of how a part is built.
- [ ] No branding, colour or font changes; no registration numbers or aircraft-specific markings without owner
      confirmation.

## 4. Moving parts

For each moving part, record in the manifest: node name, parent, motion type, axis, pivot, range, driver (which
APOS state variable moves it), source status and what is exaggerated.

- [ ] Motion is driven by the APOS behaviour model, not by free-running animation, wherever it depends on state.
- [ ] The browser port matches APOS reference fixtures, including end stops and failure states.
- [ ] No unintended intersection or detachment across the full range.
- [ ] Visual speed or travel that is not to scale is labelled for students.
- [ ] Reduced motion disables autoplay; every state can still be reached by stepping.

## 5. Cutaways

- [ ] Each cutaway view is listed with its section plane and the learning objective it serves.
- [ ] Cut faces are closed and visually distinct; moving parts stay readable.
- [ ] Internal passages and flow paths shown are sourced or labelled representative.
- [ ] Each cutaway is checked at desktop and phone sizes.

## 6. Optimized web assets

Budgets below are proposed defaults. The owner confirms or changes them at G0. Premium assets are inlined as
base64 in the `systems-lab-assets` function bundle, so each byte added also grows that function.

| Budget | Proposed default | Lab value |
|---|---|---|
| Total GLB transfer per lab | 1.5 MB | TODO |
| Triangles | 150,000 | TODO |
| Draw calls per view | 100 | TODO |
| Largest texture | 1024 px | TODO |

- [ ] Delivered as GLB under `premium/systems-lab/packages/<id>/<version>/`. Nothing premium is placed in `site/`.
- [ ] Unused nodes, materials, UVs and animations are removed; no cameras or lights unless the lab uses them.
- [ ] Any compression decoder is vendored (no CDN), delivered by the existing rules and covered by the
      determinism check.
- [ ] The model loads lazily; text and controls are usable before it arrives.
- [ ] Optimization preserves part names, pivots and animation behaviour.

## 7. Browser evidence

Store under `docs/systems-lab/lab<NNN>/evidence/`, each item naming the commit, package version and asset hashes.
Public repository: screenshots and reports only, never asset files or member data.

- [ ] Real-browser run at desktop, iPhone-size and small-Android viewports, with no console errors.
- [ ] Screenshots of every camera preset, cutaway, and moving-part end position.
- [ ] Load time on a throttled phone profile, frame rate, transfer size, draw calls and triangles.
- [ ] Context loss, missing-asset and no-WebGL behaviour.
- [ ] At least one physical phone. Emulation is recorded as emulation and does not satisfy this item.

## 8. Accessibility fallback

- [ ] With WebGL unavailable, the asset failing to load, or by user choice, a non-3-D view delivers every
      learning objective, state and scenario: labelled static renders or diagrams (exported from the same
      `.blend`) plus text.
- [ ] Fallback renders have alternative text; flow and state are never shown by colour or motion alone.
- [ ] Every part selectable in 3-D is also selectable by keyboard from a named list.
- [ ] Controls are at least 36 px tall, have accessible names and visible focus.
- [ ] Fallback files are delivered through the same premium boundary and listed in the manifest.

## 9. Sign-off

Gate results and evidence links go in the lab's copy of
[acceptance-checklist.template.json](acceptance-checklist.template.json). Approver fields stay empty until that
person approves.
