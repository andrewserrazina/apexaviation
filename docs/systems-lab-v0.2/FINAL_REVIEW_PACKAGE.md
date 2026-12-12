# Systems Lab v0.2: final review package (owner review gate)

**Status: STOPPED AT THE OWNER REVIEW GATE.** Nothing is merged, deployed, migrated or approved.

**Updated 2026-12-06:** see FINAL_INTEGRATION_REVIEW.md for the integration with production (Project Takeoff),
the migration renumbered to v172, the portal-failure reconciliation and the current GO / NO-GO.

## 1. What to review

| Repository | Branch | Base | Tested head | Draft PR |
|---|---|---|---|---|
| apexaviation | `claude/systems-lab-v0.2` | e01a337 | e9f97f7 (code; later commits are docs only) | #362 (draft) |
| APOS | `systems/v0.2-foundation` | 0aa6214 | 1792325 | APOS #12 (draft) |

Read in this order: CURRENT_STATE_AUDIT → RELEASE_NOTES → VALIDATION_REPORT → screenshots/ → the decisions below.

## 2. Outcome by directive phase

| Phase | Outcome |
|---|---|
| 0 Audit | Done: CURRENT_STATE_AUDIT.md, IMPLEMENTATION_BACKLOG.md |
| 1 Technical foundation | Pitot behaviour matrix (4 modes × 5 conditions) passes with no model change; O-360 facts re-checked against the model; source register + unsigned checklist in APOS. TCDS Rev 21 still missing |
| 2 Student experience | Hub; consistent navy/gold styling; engine part panel; phone layouts fixed; WebGL fallback; keyboard, zoom, reduced motion |
| 3 Learning framework | Explore / Learn / Check / Diagnose in both labs on shared, versioned schemas, extending v0.1 |
| 4 Diagnostic scenarios | 6 pitot (5 simulated, 1 described), 4 engine (2 simulated, 2 described); all DRAFT |
| 5 Progress and mastery | Resume, sticky completion, idempotent attempts, four levels; v172 prepared and tested locally, NOT applied; readiness untouched and guarded |
| 6 Unified hub | `/systems-lab/` shows real saved progress only; candidate lab unlinked in production; drafts preview-only |
| 7 Analytics | Existing apexTrack; lab pages now actually send; 9 events, deduplicated, no per-frame events |
| 8 Lab 003 plan | SYSTEMS_LAB_003_CARBURETION_PLAN.md (qualitative, no invented numbers) |
| Roadmap | PRODUCT_ROADMAP.md, Labs 001–012; N3939K conditional |
| Testing | See VALIDATION_REPORT.md; emulated devices only |

## 3. Decisions needed from the owner

1. **Instructor review** of DRAFT Diagnose content (both labs) and engine component text — INSTRUCTOR_REVIEW_CHECKLIST.md.
2. **Apply migration v172** (or not yet). Until applied, lesson position is per-device and scenario attempts are not saved.
3. **TCDS E-286 Rev 21**: supply the PDF so it can be compared with Rev 20 (O-360 release gate).
4. **ACS element codes**: FAA-S-ACS-6C PDF needed (automated download refused); task-level tags are in place.
5. **Physical-device testing** on your phone(s) and a tablet, ideally on the preview deploy.
6. **Merge order**: website PR first (safe before v172), then v172, then content promotion, then APOS PR.
7. Site-wide (outside this scope): an analytics consent policy. (The 2 MB icon was lab-only and is fixed.)
8. Start Lab 003 or not (and any paid MA-4-5 manual).

## 4. Boundaries kept

No production merge, deploy or migration; no production student data read or changed (schema metadata only);
no entitlement, pricing or readiness change; no paid API or asset; no approval recorded; no Apex Explains episode
or approved package changed; no EP numbers used.

## 5. Evidence

Tests: VALIDATION_REPORT.md. Screenshots: `screenshots/01…15`. Migration test: `test/systems-lab/db/v172.pglite.mjs`.
APOS review documents: `docs/reviews/O360_ENGINE_V0_2_SOURCE_REGISTER_AND_REVIEW_CHECKLIST.md`,
`docs/reviews/PITOT_STATIC_V1_1_TECHNICAL_REVIEW.md` (unsigned).
