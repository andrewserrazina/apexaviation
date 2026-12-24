# APEX-ACS-004: source resolution, instructional depth, review desk, study suggestions

Status: **draft content, admin preview only.** Stacked on APEX-ACS-003 (PR #435). Nothing is approved, seeded,
published or released. No migration, entitlement, pricing or Stripe file was touched (V196/V197 untouched; V195 state preserved).

## 1. Source-audit findings (the 53 from ACS-003)

- Index extended additively from the official eCFR at the same issue date the index already used (2026-12-11):
  14 CFR parts 39, 43, 47, 67, 93, 119, 121, 135, 136, 141, 142 (869 sections), provenance under `supplements` in
  `content/checkride-prep/sources/index.json`. Reproduce or verify with `node scripts/acs/extend_source_index.mjs [--check]`.
- **53 of 53 audit findings now clear** (20 unindexed-part, 28 rule-not-cited, 5 AIM-not-cited). 50 ledger rows
  (`content/acs-sources/resolutions.json`, applied by `scripts/acs/apply_source_resolutions.mjs`) added 69 citations (65 for the 53 findings, 4 for the follow-up).
  Regulation sections were read in the eCFR text; AIM 1-1-9, 5-1-14, 5-4-21 were read on faa.gov. Other AIM refs
  were matched by index title only and are marked *index only* in the review desk.
- The audit also got stricter: an indexed supplement part must now be cited, not just mentioned (`part_not_cited`).
- "Cleared" is not "correct". Reading the text surfaced **8 text conflicts**, left unedited with a proposed fix
  for the instructor: `PPL-Q-I-A-001` (61.51(i) misattributed); subpart F described as "turbine multiengine" where
  91.501(a) says turbojet-powered multiengine (`PPL-Q-GAP2-IX-20`, `IRA-Q-I-B-024`, `CAS-Q-IX-D-004`); stale
  "not in the verified source set" caveats now answerable (`PPL-Q-A3-CERT-01`, `CAS-Q-I-B-001`, `CAS-Q-I-B-006`,
  `CAS-Q-I-A-003`).
- **Follow-up pass (authorized narrow correction): the four remaining gaps.** Each source was retrieved with curl and
  read before any citation was added. `extend_source_index.mjs` now also fetches the two non-CFR sources, fails if
  expected phrases are missing, and records URL, retrieval date and a SHA-256 of the retrieved text under
  `faa_publications` / `additional_advisory_circulars` / `faa_legal_interpretations`; parts 5 and 110 were added to the eCFR supplement (27 sections).
  Gaps were not forced: 3 resolved, 1 partly resolved (Part 110 definitions sourced; scenario conclusions not).

  | Gap | Result | Source retrieved | What it does and does not support |
  |---|---|---|---|
  | `PA.I.H.K1j` hypothermia | **Resolved.** New draft `PPL-Q-A4-HT-01`; block removed from the mapping ledger | https://www.faa.gov/blog/clearedfortakeoff/aeromedical-advisory-pilots-guide-hypothermia-and-hyperthermia (FAA Federal Air Surgeon advisory, last updated 2026-07-01) | Shivering, impairment while feeling alert, act early and land if it persists, cabin heat and CO, pulse-oximeter caveats, medications, survival equipment. No temperature thresholds or stages, so the item gives none. It is a single advisory page, not one of the references the ACS lists for Task I.H. |
  | EFB authorization (`IRA-Q-II-B-009`) | **Resolved**, cites `AC 120-76E` | https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC_120-76E_FAA_Web.pdf (dated 6/12/24) | Sections 1, 12, 13: part 91K, 121, 125 and 135 operators seeking EFB authorization obtain or apply for OpSpec/MSpec/LOA A061. This is guidance, not a regulation. FAA Order 8900.1 was not retrieved or needed. |
  | Part 5 (`CAS-R-01`) | **Resolved**, cites `14 CFR 5.1` | https://www.ecfr.gov/current/title-14/chapter-I/subchapter-A/part-5 (retrieved through the eCFR API, issue 2026-12-11) | 5.1(c): part 5 applies to holders or applicants of a 91.147 Letter of Authorization. Says nothing further about part 5 content. |
  | Part 110 / common carriage (`CAS-Q-I-A-004`, `-005`) | **Definitions resolved; scenario conclusions still unresolved (partly resolved).** Cites `14 CFR 110.2`, `AC 120-12A`, `14 CFR 1.1`, and (004 only) the FAA legal interpretation of 2011-01-20 | https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC%20120-12A.pdf ; https://www.ecfr.gov/current/title-14/section-1.1 ; https://www.faa.gov/media/13926 ; 110.2 as above | **AC 120-12A** (4/24/86, scanned/OCR): paras 3-4 give the holding-out test, the four elements of common carriage, and private carriage as carriage for hire without holding out for one or several selected customers. **14 CFR 1.1** (eCFR 2026-12-11): operational control = "the exercise of authority over initiating, conducting or terminating a flight". **Legal interpretation** (Walden / Aerial Banners): operational control is fact-specific; it is about banner towing and does not address common carriage, so it is cited only for that point. The URL supplied for the AC (`AC+120-12A.pdf`) returns HTTP 404; the percent-encoded form was retrieved instead. |

  The audit now also checks one-digit supplement parts (part 5). A real bug found on the way: the review desk kept only
  the last ledger row per item, which would have shown earlier text-checked sources as unchecked; rows are now merged.
- **Unresolved (1 target, 2 items), narrowed:** the definitions are now sourced, but these are not supported by anything retrieved and stay flagged for a qualified instructor: (1) that the item 004 fact pattern is common carriage or needs a Part 119/135 certificate (AC 120-12A ties Part 121/135 to holding out, which the item does not establish); (2) item 005's statement that private carriage can still require certification; (3) the "FSDO or aviation attorney" advice (AC para 4j says consult FAA Regional Counsel); (4) whether AC 120-12A, a 1986 scan written against older FAR parts, is current or superseded (not verified); (5) who holds operational control in the item 004 facts. Both item caveats were rewritten to say exactly this; content stays `ai_draft`.
- **Text conflicts unchanged: 8**, still unedited and listed in the ledger. Nothing in the new sources changed them.
- `PA.I.B.K2` (preventive maintenance) was blocked on Part 43; now covered by one question and one guide. `PA.I.H.K1j` is now covered by one question.

### Instructor decisions on the eight text conflicts (2026-12-24)

The owner, acting as CFI/CFII reviewer, decided all eight (PR #439, comment 8019377766): `PPL-Q-I-A-001` rejected
(the proposal was wrong; 61.51(i)(2) does set out what a student pilot carries), the other seven accepted and applied,
including a rewritten model answer for `CAS-Q-I-B-006`. None is open. Outcomes are recorded under `reviewedConflicts`
in `content/acs-sources/resolutions.json`. These decisions are not approval of the items.

91 FR 72397 (effective 2027-01-11) revises 91.501(a) and keeps the applicability wording used here.

## 2. New draft content (all `ai_draft`, unreviewed)

| | Private | Instrument | Commercial |
|---|---:|---:|---:|
| Element guides (original explanation, misconceptions, evaluation questions with follow-ups, risk management) | 4 | 3 | 3 |
| Applied scenarios | 0 | 2 | 2 |
| Oral questions | 2 | 0 | 0 |

Total 17 items. Guides carry an extra optional `risk_management` array. Low-diversity elements barely moved
(Private 331 to 333 because `PA.I.B.K2` and `PA.I.H.K1j` each gained a first item, Instrument 70 to 69, Commercial 443 to 440): guides are
not practice items and the goal was depth on commonly misunderstood elements, not the metric.
Private K elements with practice 253 to 255/264.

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
- Decide: accept or reject the 8 proposed text fixes; supply a primary source for common carriage, holding out and operational control.
- Instrument and Commercial resource registries need a curated mapping source first.
