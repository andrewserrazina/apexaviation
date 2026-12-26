# APEX-ACS-025 Correction Proposals

Status: preparation only. No production rows were changed. These are proposals for owner/CFI action, not applied corrections.

## Required gates

1. A qualified human CFI must review each item for FAA accuracy, technical correctness, aircraft applicability, and instructional quality.
2. A current FAA/eCFR source must be checked for every regulatory or currentness-sensitive claim.
3. No item may be marked approved, published, or released based on this automated pre-review.

## Evidence-backed correction classes

- **Aircraft/POH-AFM dependency (112 items):** Replace generic `POH/AFM` references with the applicable make/model document, revision/date, and section/page. Items that use aircraft-specific language without a POH/AFM reference are **BLOCKED** until one is attached.
- **Regulatory/NTSB currentness (75 items):** Verify the exact claim against the current eCFR or 49 CFR section and record the retrieval/effective date.
- **Currentness-sensitive wording (34 items):** Add a dated FAA source and explicit refresh trigger for AIM, NOTAM, TFR, effective-date, or “current/latest” statements.
- **Empty fields (83 items):** Populate or intentionally justify empty `caveats` fields.
- **Duplicate title (2 items):** `PPL-F-P2-04` and `PPL-C-P2-XI` share the title “Airport Operations and Communications”. Confirm intent and rename/consolidate as needed.

## Review sequence

1. Resolve BLOCKED items first.
2. Review all REVISE items against exact sources and aircraft context.
3. Have the CFI/FAA reviewer sign off item-by-item with identity, date, source revision, and disposition.
4. Re-run structural checks after corrections and repeat semantic review for every changed item.
