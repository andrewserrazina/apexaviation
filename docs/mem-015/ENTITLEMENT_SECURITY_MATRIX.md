# APEX-MEM-015 Entitlement Security Matrix

Scope: disabled-code review of digital premium access. All checks are server-side; client flags, route visibility, and UI labels are not authorization.

## Central decision model

`_shared/entitlements.ts` is the pure resolver. `entitlementsLoader.ts` loads facts for the verified `auth.getUser()` identity. Membership access is the union of active sources, with membership disabled unless the exact server environment gate is `true`.

For Study Packs, membership eligibility is **only** the server-side `capability_catalog` row whose key is `study_pack:<pack_id>:version:<published_version>`, with `released_at <= now()` and `member_eligible = true`. The content gate first resolves `study_packs.published_version` and requires the exact `study_pack_versions(pack_id, version)` row to have `status = 'published'`; it then uses the version-scoped catalog key. Missing catalog rows, unreleased/excluded rows, missing published versions, and database errors fail closed. The mapping is additive and schema-safe: it uses the existing catalog table and a namespaced key; no production catalog row is created by this PR. A newly published version has no access until its own approval row exists, and each version requires reapproval.

Eligibility approval process: an owner-approved catalog fixture/release decision must identify the exact Study Pack id, exact content version, publication evidence (`study_pack_versions.status = 'published'` and the pack's `published_version`), and `member_eligible` decision before a version-scoped catalog row is added through the normal migration/release process. A pack is never eligible merely because it is active, listed, or published. MEM-015-R2 adds only the lookup and tests; it does not add the row, publish content, or apply a migration.

| Source / state | Checkride Prep | Ask Andrew | Study Pack | ACS draft | Systems Lab |
|---|---:|---:|---:|---:|---:|
| Anonymous / missing bearer | Deny (401) | Deny (401) | Deny (401) | Deny | Public/static policy only; authenticated progress writes required |
| Authenticated free account | Deny | Deny | Deny content | Deny | Allow free lab surface; own-row RLS only |
| Active membership | Allow released member-eligible content | Allow | Allow published content | Deny unless released and eligible | Free policy unchanged |
| Canceling membership, before paid-through end | Allow | Allow | Allow | Deny | Free policy unchanged |
| Past-due membership inside grace | Allow | Allow | Allow | Deny | Free policy unchanged |
| Expired/canceled membership | Deny membership source | Deny | Deny unless historical entitlement | Deny | Free policy unchanged |
| Refunded/revoked membership | Deny membership source | Deny | Deny unless separate historical entitlement | Deny | Free policy unchanged |
| Historical Checkride Prep purchase/flag | Allow | Deny unless member | N/A | Deny | Free policy unchanged |
| Historical Study Pack entitlement | N/A | N/A | Allow that pack only while non-revoked | N/A | N/A |
| Admin role | Explicit preview/admin paths only | Not a commercial grant | Not a commercial grant | May preview unreleased catalog rows | Existing admin RLS |
| Cross-account id/profile spoof | Deny | Deny | Deny | Deny | RLS denies |
| Resolver/database membership read error | Membership deny; retain independent historical source only where its own authoritative read succeeds | Deny | Historical RPC error is an error; no fail-open or conversion to ownership | Deny | Existing RLS behavior |
| Emergency release gate off | Membership contribution disabled | Deny membership source | Historical ownership remains governed by existing authority; no new membership grant | Deny | Free policy unchanged |

## Endpoint controls

| Endpoint / path | Required control | Negative regression |
|---|---|---|
| `get-premium-content`, `dpe-chat`, `mobile-dpe`, `mobile-dpe-library`, `mobile-practice`, `mobile-readiness`, `mobile-review-queue`, `mobile-training-report`, `mobile-daily-drill` | `requirePremiumAccess()` backed by central resolver | No payload, generation, history, reveal, download, or write for free/expired/revoked/cross-account callers |
| `ai-cfi-chat` | `requireCapability('ask_andrew')` backed by central resolver; admin source alone rejected | No generation/history persistence for free, expired, revoked, gate-off, or database-error membership facts |
| `get-study-pack-content`, `mobile-library` content | `requireStudyPackAccess()`; existing `has_study_pack_entitlement()` for historical pack scope, otherwise `capability_catalog` key `study_pack:<pack_id>:version:<published_version>` plus central membership state; both require the exact matching published version | No content for another profile, revoked pack, expired membership, excluded/missing/unreleased/malformed approval, unpublished content, or resolver/RPC failure |
| `get-checkride-binder-content`, `checkride-prep` | Existing resolver plus certificate/session ownership checks | No binder/session data or write across profile ids |
| `mobile-bootstrap` | Central resolver; premium detail is response-gated | Free bootstrap cannot leak readiness snapshot, weak areas, or daily drill detail |
| Systems Lab direct tables | MEM-036 server entitlement gate plus restrictive RLS | Free/expired/revoked callers cannot read or write lab data; historical grants, admin preview, and saved records remain scoped correctly |
| Webhook/reconciliation | Signed provider event, subscription match, idempotency ledger, stale-event ordering, reducer/store | Valid event for another identity/subscription cannot grant; duplicate/stale/refund/dispute behavior remains idempotent |

## Test obligations

- Anonymous, free, active member, paid-through cancellation, grace, expired, revoked/refunded, historical purchase, admin preview, database-error/fail-closed, cross-account, direct endpoint bypass, and download/content paths.
- MEM-015-R2 approval matrix: exact pack A, pack B isolation, v1 approval, v2 without inherited v1 approval, missing approval, unreleased approval, excluded approval, malformed key, missing/unpublished version, historical-RPC failure, membership/catalog failure with historical ownership, client identity/version/status spoofing, and web/mobile parity.
- Mobile endpoint gates where the existing harness supports them.
- Webhook/reconciliation negative cases for mismatched identity, duplicate event id, stale event, refund, dispute, and emergency gate off.
- Do not treat a passing UI lock as authorization evidence; assert that the protected request was not generated or returned.
