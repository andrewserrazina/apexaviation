# APEX-ACS-030 Blocked / Confirmation Packet

## Why blocked
The owner approval identifies the product scope and FAA publication, but not the exact reviewed content identity. PR #471 contains 286 original version-1 draft hashes. PR #472 contains nine proposed corrected hashes and explicitly leaves `final_cfi_approval` and `final_approved_hash` blank. Selecting corrected records would silently approve revisions not identified by the owner statement; selecting originals would silently ignore proposed corrections.

## Confirmation to obtain
Please provide one literal response naming the selected set:

- `ORIGINAL_286`: all 286 original PR #471 hashes; or
- `CORRECTED_9_PLUS_ORIGINAL_277`: the nine PR #472 proposed hashes plus the other 277 PR #471 original hashes; or
- `MANIFEST_SHA256=<sha256>` plus an attached complete 286-row manifest with item key, UUID, version, hash, and disposition.

Also confirm that the approval covers the six PR #471 collections and that Instrument and Commercial remain unpublished. This confirmation does not authorize production writes, merge, deployment, billing, or entitlement activation; those remain separate gates.
