# APEX-MEM-015 Premium Feature Inventory

Status: implementation inventory for disabled-code review. This document does not enable a flag, create a product, or publish a feature.

## Entitlement vocabulary

- **Free**: available without a paid entitlement, subject to authentication/RLS where applicable.
- **Membership-included**: released digital content granted by an active, canceling/paid-through, or in-grace Apex Advantage membership through `_shared/entitlements.ts`.
- **Historical purchase**: an existing standalone entitlement remains valid through its existing authoritative flag/table/RPC. No new standalone digital purchase is introduced by MEM-015.
- **Admin-only**: administrative preview or operations access. Admin preview is not treated as a member entitlement by commercial gates.
- **Instructor service**: human-delivered or operational service; excluded from digital membership entitlement.

### Study Pack membership eligibility authority

Study Pack membership access does not infer eligibility from `study_packs.active`, product metadata, or publication alone. The exact server-side authority is the existing `capability_catalog` row keyed as `study_pack:<pack_id>:version:<published_version>` with both `released_at <= now()` and `member_eligible = true`. The shared gate first requires `study_packs.published_version` to match the exact `study_pack_versions(pack_id, version)` row with `status = 'published'`. Unknown, missing, excluded, unreleased, unpublished, malformed, or database-error states deny membership-derived access; approval is per exact pack version, so approval for v1 does not authorize v2 and every newly published version requires a new approval row.

Approval process: content owners approve a specific pack and version for membership; engineering records the exact pack id, exact version, `published_version`/published-status evidence, and eligibility decision in the catalog fixture/release review, then adds the version-scoped row through the separately reviewed migration/release process. The existing `has_study_pack_entitlement()` result remains an independent, pack-specific historical authority and is not made dependent on membership tables or catalog configuration. This PR adds only the default-deny namespaced lookup and does not seed or publish a Study Pack catalog row.

## Entry-point inventory

| Feature / path | Classification | Server entry points / authority | MEM-015 decision |
|---|---|---|---|
| Systems Lab lessons and native 3D assets | **Membership-included + Historical purchase** | Static/mobile assets are preview-gated; `systems_lab_attempts` RLS and server entitlement gate scope reads/inserts to authorized profiles | All-Access at $19.99/month for active, canceling, and grace members; preserve standalone/admin grants and saved records. |
| Checkride Prep content, DPE bank, practice scenarios | **Membership-included + Historical purchase** | `get-premium-content`, `dpe-chat`, `mobile-dpe`, `mobile-dpe-library`, `mobile-practice`, `mobile-readiness`, `mobile-review-queue`, `mobile-training-report`, `mobile-daily-drill`; `requirePremiumAccess()` -> `loadResolvedAccess()` | Membership resolver is authoritative for new membership access. `checkride_prep_unlocked`, `portal_access_purchases`, and existing pack/entitlement scope remain historical sources. |
| Checkride Prep certificate/binder retrieval and writes | **Membership-included + Historical purchase** | `checkride-prep`, `get-checkride-binder-content`; server-side resolver plus existing certificate/binder ownership checks | Preserve certificate scope, per-user writes, cross-account denial, and historical access. |
| Checkride Prep download/print/export surfaces | **Membership-included + Historical purchase** | Web/mobile callers must first pass the same protected retrieval path; no raw premium payload is authorized client-side | No new download bypass. Review any future export as a separate protected endpoint. |
| Ask Andrew chat generation, history, and persistence | **Membership-included** | `ai-cfi-chat`; `requireCapability('ask_andrew')` now loads the central resolver and rejects admin-only source grants for commercial access | No live CFI escalation or 24-hour response promise. Product is an AI assistant; safety limitations remain in the prompt. |
| AI DPE chat/history | **Membership-included + Historical purchase** | `dpe-chat`, `mobile-dpe`; `requirePremiumAccess()` | Preserve Checkride Prep historical scope and session ownership. |
| ACS Explorer released task breakdown/readiness | **Membership-included** only when the catalog/resource is released and member-eligible | `mobile-readiness` and existing auth.uid-bound RPCs; catalog resolver closes unknown/unreleased resources | No ACS release claim is made by MEM-015. Instrument/commercial/draft ACS remains closed unless separately released. |
| ACS Explorer draft/admin preview | **Admin-only** | Catalog rows with `released_at IS NULL` are closed to members and opened only for explicit admin preview | No public publication. Admin preview is never a commercial entitlement. |
| Study Pack catalog | Authenticated catalog metadata | `mobile-library` catalog action | Catalog metadata may be listed; content is never included in the catalog payload. |
| Study Pack content retrieval | **Membership-included + Historical purchase** | `get-study-pack-content`, `mobile-library` `content`; shared `requireStudyPackAccess()` | Existing `has_study_pack_entitlement()` remains the independent historical per-pack authority. Membership-derived access additionally requires the exact `capability_catalog` key `study_pack:<pack_id>:version:<published_version>`, explicit release and eligibility, and a matching published content version. Revoked historical rows remain denied; missing/unapproved entries fail closed and each new version requires reapproval. |
| Study Pack attempts/progress | **Membership-included + Historical purchase** | Existing RLS/RPC ownership contracts; content gate is prerequisite | No client-supplied ownership or profile id is trusted. |
| Readiness/practice tools | **Membership-included + Historical purchase** | `mobile-readiness`, `mobile-practice`, `mobile-daily-drill`, review queue/training report; shared premium gate and auth.uid-bound RPCs | Free bootstrap no longer returns premium readiness/drill detail. No pass-probability claim. |
| Mobile bootstrap | Mixed: free identity/training shell; premium progress detail | `mobile-bootstrap` uses `loadResolvedAccess` | Free users receive non-premium shell only; readiness/weak-area/drill details are suppressed unless resolved access is present. |
| Ground School module companion content | **Historical purchase / Instructor service boundary** | `get-module-companion-content` uses existing module entitlement model | Do not widen to generic membership without an explicit catalog release. |
| Mock Oral v2 / Private Instruction | **Instructor service** | Existing booking/invoice/payment paths | Excluded from digital membership entitlement and preserved as services. |
| Billing portal, invoices, operational payments | **Operational / Instructor service** | Existing billing/invoice functions | Not a premium content gate; no Stripe transaction or product change. |
| Webhooks/reconciliation | Authority only; not a feature surface | `membership-stripe-webhook`, membership reducer/store, idempotency ledger | Preserve signed-event authority, stale/duplicate handling, reconciliation, revoke/dispute, and emergency disable behavior. |

## Explicit non-claims

- Membership price remains **$19.99/month**; no new price or provider id is added.
- No standalone digital purchase is newly advertised or created.
- ACS content is not published by this work; unreleased/draft/admin-preview behavior remains closed to members.
- Ask Andrew is an AI feature, not a promise of live Andrew/CFI escalation or a 24-hour response.
- Frontend state is presentation only. Server resolver/RLS/RPC ownership remains the security boundary.
