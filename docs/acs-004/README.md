# APEX-ACS-004: source resolution, instructional depth, review desk, study suggestions

Status: **draft content, admin preview only.** Stacked on APEX-ACS-003 (PR #435). Nothing is approved, seeded,
published or released. No migration, entitlement, pricing or Stripe file was touched (V196/V197 untouched; V195 state preserved).

## 1. Source-audit findings (the 53 from ACS-003)

- Index extended additively from the official eCFR at the same issue date the index already used (2026-12-11):
  14 CFR parts 39, 43, 47, 67, 93, 119, 121, 135, 136, 141, 142 (869 sections), provenance under `supplements` in
  `content/checkride-prep/sources/index.json`. Reproduce or verify with `node scripts/acs/extend_source_index.mjs [--check]`.
- **53 of 53 audit findings now clear** (20 unindexed-part, 28 rule-not-cited, 5 AIM-not-cited). 45 ledger rows
  (`content/acs-sources/resolutions.json`, applied by `scripts/acs/apply_source_resolutions.mjs`) added 65 citations.
  Regulation sections were read in the eCFR text; AIM 1-1-9, 5-1-14, 5-4-21 were read on faa.gov. Other AIM refs
  were matched by index title only and are marked *index only* in the review desk.
- The audit also got stricter: an indexed supplement part must now be cited, not just mentioned (`part_not_cited`).
- "Cleared" is not "correct". Reading the text surfaced **8 text conflicts**, left unedited with a proposed fix
  for the instructor: `PPL-Q-I-A-001` (61.51(i) misattributed); subpart F described as "turbine multiengine" where
  91.501(a) says turbojet-powered multiengine (`PPL-Q-GAP2-IX-20`, `IRA-Q-I-B-024`, `CAS-Q-IX-D-004`); stale
  "not in the verified source set" caveats now answerable (`PPL-Q-A3-CERT-01`, `CAS-Q-I-B-001`, `CAS-Q-I-B-006`,
  `CAS-Q-I-A-003`).
- **Unresolved (4):**
  - `PA.I.H.K1j` hypothermia: not in PHAK, AFH or AIM 8-1-1 (full text searched); FAA-H-8083-2A could not be retrieved.
    No item written.
  - Holding out and common carriage (`CAS-Q-I-A-004/005`): defined in 14 CFR part 110, not indexed.
  - EFB authorization for parts 121/125/135/91K (`IRA-Q-II-B-009`): no indexed section.
  - Part 5 mention in `CAS-R-01`: not indexed.
- `PA.I.B.K2` (preventive maintenance) was blocked on Part 43; now covered by one question and one guide.

## 2. New draft content (all `ai_draft`, unreviewed)

| | Private | Instrument | Commercial |
|---|---:|---:|---:|
| Element guides (original explanation, misconceptions, evaluation questions with follow-ups, risk management) | 4 | 3 | 3 |
| Applied scenarios | 0 | 2 | 2 |
| Oral questions | 1 | 0 | 0 |

Total 16 items. Guides carry an extra optional `risk_management` array. Low-diversity elements barely moved
(Private 331 to 332 because `PA.I.B.K2` gained its first item, Instrument 70 to 69, Commercial 443 to 440): guides are
not practice items and the goal was depth on commonly misunderstood elements, not the metric.
Private K elements with practice 253 to 254/264.

## 3. Resource registry

Private registry 15 to 16: added the Readiness Assessment, mapped through the human-vetted category table in migration
v126 only (ASEL tasks only; no systems or privileges mapping exists there, so none is invented). Instrument and Commercial
have no curated mapping source and **still have no registry**. No Apex Explains library exists in the repo. Checkride Prep
content maps itself through item `acs` arrays. `verify_links.mjs`: 0 findings.

## 4. Admin review desk (Coverage page)

Prioritised queue with visible reasons, filters (status, type, area, flag, search), per-source verification state,
conflict and unresolved notices, changed-field tracking across versions, and a three-part checklist that must be ticked
before **Approve this item** enables. Same single-item `review_checkride_content()` RPC as the existing review page;
no bulk or automatic approval. Added to `AcsCoverage.jsx`, not `CheckrideContentReview.jsx` (PR #433).

## 5. Study suggestions (progress page)

`lib/acs/recommendations.js`: only elements with recorded gaps (instructor "not yet", repeated miss, open report
deficiency, low accuracy, stale practice); ordered steps from the element guide, registry resources and mapped practice;
skills go to an instructor. Carries a "not a score, does not predict a checkride result" notice.

## 6. Verification

validate.mjs 0 errors (3 programs); source audit 0 findings; ACS tests 117 plus 6 new component tests and 10 new unit
tests pass; `oxlint` no new warnings; `vite build` passes. Full portal suite: 2269 pass, 2 fail, both unrelated
(`centralTexasConversionSprint` reads the v194 SQL text; `invoiceLifecycle.pglite` timed out under load and passes alone).
Screenshots `docs/acs-004/screenshots/` (desktop 1440 and mobile 390): no horizontal overflow, no unlabeled inputs or
unnamed buttons. They come from a stubbed-auth harness, not production.

## 7. Sibling PRs

#433 (checkride study/review): no shared file; `CheckrideContentReview.jsx`, `checkridePrep.ts`, `checkride-prep/index.ts`
untouched. #432 (membership): `App.jsx`, `Layout.jsx`, entitlements untouched; default-off gates unaffected. Shared surface:
`validate.mjs` untouched; `source_audit.mjs`, `resources.js` (one type label) changed.

## 8. Limits and owner decisions

- Reviewed only by the author. Every new item and every ledger citation needs a qualified instructor.
- Items reach the preview only after seed SQL is applied (owner action, not taken).
- Decide: accept or reject the 8 proposed text fixes; supply a hypothermia source; add parts 110 and 5 to the index.
- Instrument and Commercial resource registries need a curated mapping source first.
