# APEX-ACS-025 Owner Review Packet

## Decision requested

Assign qualified human CFI/FAA review for all 286 private-airplane draft items. Review preparation only; no production writes, approvals, publication, or billing.

## Readback

- Source: Supabase project `wqzfhcjsfzwrimvsudxy`, read-only export.
- Reviewer: Hermes automated pre-review. Review date: 2026-12-26.
- Counts: PASS-STRUCTURAL 43; REVISE 217; BLOCKED 26.
- All item bodies and source references are preserved in `ITEM_REVIEW_LEDGER.json`.

## Owner/CFI gate checklist

- [ ] Assign reviewer identity and credentials.
- [ ] Resolve all BLOCKED items and attach missing evidence.
- [ ] Review all REVISE items for aircraft applicability, POH/AFM section/page, regulatory accuracy, currentness, and instructional correctness.
- [ ] Review PASS-STRUCTURAL items semantically; structural pass is not approval.
- [ ] Verify FAA ACS, eCFR, AIM, handbook, chart supplement, and aircraft-manual revisions.
- [ ] Record item-level human disposition, date, sources, and rationale.
- [ ] Use a separate owner approval gate before any status transition or publication.

## Key findings

- 112 items contain aircraft-specific or POH/AFM-dependent language.
- 75 items contain regulatory/NTSB references needing exact current-section verification.
- 34 items contain currentness-sensitive wording.
- 83 question items have empty `caveats` fields.
- Two items share a title and require intent confirmation.

## Explicit non-claims

This is not CFI approval, FAA approval, legal opinion, semantic accuracy certification, production readiness approval, or publication authorization.
