# Proposed Revisions — APEX-ACS-024

No production revisions were made. These are release-preparation recommendations only.

## Content workflow

1. Assign FAA/CFI reviewers by collection and record a decision for every manifest row; do not bulk-approve from structural checks.
2. Preserve item key, version, collection, ACS codes, source references, and content hash in the review record.
3. Create a new version for substantive changes; do not mutate an approved version in place.
4. Re-run the manifest and ACS checks after revisions and before approval.

## Minimum product/endpoint/entitlement/catalog changes

- **Product:** keep `checkride_products.certificate_key=private_airplane` and `acs_document=FAA-S-ACS-6C`; set `is_public=true` only in an owner-authorized release operation after all content is approved. Do not change instrument or commercial.
- **Endpoint:** retain the existing `checkride-prep` server path and its status/public gates. It must serve only approved content for the released Private Pilot product and continue rejecting draft, retired, and unreleased products. No replacement endpoint is needed.
- **Entitlement:** retain the existing `checkride:private_airplane` capability and membership semantics. Verify the server resolver requires the released catalog gate plus membership or existing standalone access; do not create per-user grants.
- **Catalog:** no new key is required if ACS Mastery remains part of Private Pilot Checkride Prep. A separate ACS capability would require an explicitly approved catalog row and endpoint contract; do not infer that need from this audit.
- **UI:** preserve the admin review workflow and student Checkride Prep routes. Keep instrument/commercial hidden and unreleased.
- **Billing:** no billing, Stripe, enrollment, or membership mutation is part of this branch.
