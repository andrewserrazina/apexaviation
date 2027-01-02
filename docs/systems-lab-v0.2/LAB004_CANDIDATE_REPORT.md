# LAB004 Ignition and Magnetos: candidate report

**Status: unreleased candidate. Not CFI/CFII approved. No release, registry, entitlement, migration or deployment change.**

## What is in the candidate

Preview-only page: `/systems-lab/ignition.html` (branch preview or localhost, sign-in and Systems Lab entitlement required).

| Area | Content |
|---|---|
| Explore | SVG system, cutaway and exterior schematics; OFF/R/L/BOTH; teaching faults; event sequence; part details; reset |
| Learn | 10 guided steps |
| Check | 14 questions (self-check, nothing saved) |
| Diagnose | 6 qualitative scenarios |
| Model | `premium/systems-lab/lib/ignition-sim.js`, a pure reducer with no numeric indications |
| Claims | `premium/systems-lab/content/ignition-claims.json`; each component, step, question and scenario cites claim IDs |

No 3D/WebGL model was built; the SVG schematics are the only visual, with a text state table beside them.

## Isolation

- All LAB004 files are under `premium/systems-lab/` and are not in `labs.json`, so the existing packager excludes them from production and from the entitled asset bundle. The packager, `site/`, released labs and LAB003 are not modified.
- `test/systems-lab/release-package.test.mjs` is changed only to add the LAB004 files to the expected excluded list.
- A branch preview build does include the candidate files. The page requires sign-in there (or `?review`), but the files themselves are static, as for other draft Systems Lab content.
- The page's Systems Lab hub link does not list LAB004; open the URL directly.

## Differences from the specification

- The spec invariant "a fault never increases spark count" cannot hold for an open P-lead, because keeping sparks the switch should remove is the hazard. Tests apply it to output and path faults.
- A lost single plug path shows the reference indication on BOTH (model choice M02). A CFI should decide whether this over-states masking.
- The shorted P-lead fixture and the timing scenario are omitted as blocked.
- The open P-lead scenario and question 12 are included because the source register now verifies the hot-magneto concept (FAA-H-8083-32B pp. 4-30 to 4-31).
- The page keeps the existing Systems Lab fonts (Montserrat and Playfair Display); AGENTS.md names Inter for body text.

## Unresolved CFI and release gates

1. Claims marked `pending-reread` (PHAK ch. 7 pp. 7-15 to 7-16 and POH/AFM deference) have not been checked against the source for this lab. That covers most general ignition statements, including the condenser role, and the "small smooth drop" interpretation.
2. P-lead claims rely on the source register's verification; the PDF was not re-read during implementation.
3. No aircraft or engine is selected. No POH/AFM source, limits, timing, firing order or starting devices.
4. ACS mappings need verification against the FAA-S-ACS-6C PDF.
5. Qualified CFI/CFII review (name, certificate, date, scope, reviewed hash) is not recorded.
6. Owner visual acceptance.
7. Physical iPhone Safari, Android Chrome and screen-reader testing. Automated runs are Chrome emulation only.
8. Plug symbols in the schematic are small touch targets; the part list is the alternative.

## Evidence

Screenshots, `interaction.webm` and `results.json` are written to `docs/systems-lab-v0.2/screenshots/lab004/` by `test/systems-lab/e2e/ignition.e2e.mjs`.

## Provider

Implemented with Claude Code, model `claude-sonnet-5-6`. No other model provider was used.
