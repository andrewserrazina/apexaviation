# APEX-ACS-031 Non-Production Migration / Deployment / Smoke / Rollback Plan

## Migration

No new migration is needed. The existing `checkride_content_items`, `checkride_products`, `checkride_entitlements`, `capability_catalog`, progress, binder, and membership resolver architecture is reused. No migration is applied by this PR.

Before any future release authorization, run a read-only preflight against the existing schema. Do not insert, update, approve, publish, or grant entitlements during preflight.

## Deployment

1. Confirm the final CFI-approved manifest is no longer pending and verify the locked release SHA-256.
2. The approved manifest is bundled immutably at build time in `checkride-prep/privatePilotReleaseManifest.ts`; do not configure it as an Edge Function secret.
3. Verify the deployed function loads only the Private Pilot / FAA-S-ACS-6C manifest; Instrument and Commercial are absent and `is_public` remains false.
4. Deploy only `checkride-prep` plus its bundled manifest and `_shared/checkrideManifest.ts` after reviewing the transitive import set.
5. Do not merge, deploy, publish, enable billing, change prices, or mutate production under APEX-ACS-031.

## Synthetic smoke matrix

- Approved Private Pilot standalone entitlement: returns only the 286 exact manifest rows.
- Active membership with catalog eligibility: returns only the same Private Pilot rows.
- Free account and unauthorized account: denied.
- Cross-account request: denied and returns no other account's progress/content.
- Historical standalone purchase: preserved.
- Instrument and Commercial, including entitled-but-unpublished: denied/not found.
- Draft, retired, wrong-version, wrong-hash, duplicate, and unlisted rows: excluded.
- Membership active, canceling, grace, expired, revoked, and recovered states: resolver behavior unchanged.

## Rollback

If any smoke or readback check fails, stop before publication and remove the manifest configuration or restore the previously reviewed function revision. Re-read the endpoint denial/content response and verify no content status, product publication flag, membership row, capability catalog row, billing object, or entitlement row changed. A later rollback of an authorized publication must use the recorded manifest UUID set and restore only the exact pre-change statuses under a separate authorization.
