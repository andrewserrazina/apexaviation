# APEX-ACS-003: ACS content coverage and integration

Status: **draft content, admin preview only.** Stacked on APEX-ACS-002 (PR #434). Nothing here is approved,
published, seeded to a database or released to students. Coverage means mapped, never approved.

## Coverage deltas from the ACS-002 baseline (Private Pilot, FAA-S-ACS-6C)

| Measure | ACS-002 | ACS-003 |
|---|---:|---:|
| K/R elements with no practice item | 87 | **0 actionable**; 11 classified (below) |
| K elements with practice | 201/264 | 253/264 |
| R elements with practice | 240/264 | 264/264 |
| Low-diversity elements | 392 | **331** |
| Items / practice items | 290 / 256 | 339 / 305 |

The 87 gaps resolved as: **24** closed by mapping existing items (ledger `reuse`), **52** closed by new draft
items, **8** FAA text `[Archived]`, **1** seaplane-only (`PA.I.G.K1k`, "ASES, AMES"), **2** blocked on a source
(`PA.I.B.K2` needs 14 CFR Part 43, absent from the source index; `PA.I.H.K1j` hypothermia has no indexed
source). The 8 archived and 1 non-ASEL elements are identified from the official wording by
`elementApplicability()`, not by a list. Low diversity rose to 442 when about 55 elements gained a first item,
then fell to 331 with 9 scenarios and 1 oral flow whose decision points genuinely exercise those elements.

Commercial (FAA-S-ACS-7B): 7 unpracticed K/R elements, all classified (5 archived, 1 non-ASEL, 1 blocked).
Instrument (FAA-S-ACS-8C): 0 gaps, 70 low-diversity, unchanged. Reports: `coverage/`.

## What was added

- **39 draft questions** (`PPL-Q-A3-*`), 24 adapted from existing Commercial/Instrument drafts (listed in the
  ledger `adaptedFrom`), written at Private Pilot level; **9 scenarios** (`PPL-S-A3-01..09`); **1 oral flow**.
  All carry validator-verified sources and the ids are new.
- **Mapping ledger** `content/acs-mappings/<program>.json`. 20 `reuse` rows (27 codes added to existing items
  by `scripts/acs/apply_mapping_ledger.mjs`, minimal diff), 19 `ambiguous` rows that are **not applied** and do
  not count, 2 `blocked`.
- **Admin tooling:** coverage page now lists non-gap elements and candidate mappings; `source_audit.mjs`
  (text relies on a rule its sources do not cite, or on a Part the index lacks: 53 findings across all banks,
  e.g. `CAS-Q-I-B-006` states Part 43 facts with no Part 43 source); `review_packet.mjs` (offline instructor
  packet beside official FAA wording); `crosswalk_report.mjs` (identical-wording leads across programs);
  `verify_links.mjs` (Ground School mappings traced to the curated migration rows and Systems Lab to
  `labs.json`: 15 resources, 0 findings).
- Validator now also reads a `<collection>/` directory for scenarios and oral flows.

## Not done / limits

- The new items are in files only. They reach the admin preview only after the seed SQL
  (`generate_seed.mjs`) is applied, an owner action not taken.
- No Instrument/Commercial resource registry (no curated mapping source exists) and no Apex Explains or
  Readiness Assessment links (no library; readiness scope is DB flags). No student-facing page was edited.
- Hypothermia, Part 43 preventive maintenance and the Part 47 registration period need sources added to the
  index before accurate items can be written. `PPL-Q-A3-CERT-01` flags the Part 47 caveat.
- 331 low-diversity elements remain (mostly K elements and the maneuver families not yet given a scenario);
  Instrument and Commercial diversity is untouched. Every new item needs qualified instructor review
  (`review-packet-private_airplane.md`); several are adaptations that must be re-checked at Private level.
- Some statements rest on the author's aviation knowledge cross-checked only against the index's titles
  (e.g. AIM section contents were not re-read). Treat sources as leads for the reviewer.

## Coordination

No migration (V196 and V197 untouched), no entitlement, pricing or Stripe file. No file touched by PR #433
(`CheckrideContentReview.jsx`, `checkridePrep.ts`, `checkride-prep/index.ts`, study screens) or PR #432
(membership, `App.jsx`, `Layout.jsx`). #433 adds `scripts/checkride/*` files with different names; the only
shared file is `scripts/checkride/validate.mjs`, which #433 does not modify.
