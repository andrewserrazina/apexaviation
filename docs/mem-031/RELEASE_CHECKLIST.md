# APEX-ACS-031 Release Checklist

Status: **NO-GO / production execution blocker**. Phase 1 owner/CFI approval is recorded in `docs/mem-034/APEX_ACS_034_PHASE1_RELEASE_PACKET.md`. Non-production only. No merge, deployment, publication, billing, or production writes are authorized by this work.

## Candidate and approval gates

- [x] Immutable manifest `CORRECTED_9_PLUS_ORIGINAL_277`, version 1, contains exactly 286 Private Pilot / FAA-S-ACS-6C rows.
- [x] Nine proposed correction hashes selected; 277 original hashes retained; original and proposed hashes preserved.
- [x] Instrument and Commercial are explicitly excluded and remain unreleased.
- [x] Qualified human CFI approval is recorded for the exact nine corrected records in the Phase 1 approval packet.
- [x] Explicit final owner/CFI approval exists for the complete selected 286-item set, linked to the locked manifest SHA.
- [ ] Manifest is re-read from the authoritative approved source and its SHA-256 is recorded in the release authorization.

## Content and authorization gates

- [x] Student content path requires authenticated server-side entitlement resolution.
- [x] Student rows are filtered by exact certificate, `status = approved`, item key, version, and selected content hash when the approved manifest is configured.
- [x] Missing, malformed, or pending manifest fails closed for Private Pilot student content.
- [x] Instrument and Commercial remain denied while `is_public = false`.
- [x] Existing standalone Private Pilot purchase paths remain separate from membership.
- [ ] Read-only preflight proves all 286 authoritative rows match the manifest.
- [ ] Separate publication authorization is recorded.

## Migration / deployment / smoke / rollback

- [x] No new database migration is required for this implementation; existing schema is reused.
- [ ] Configure the exact approved manifest JSON as `CHECKRIDE_PRIVATE_MANIFEST_JSON` only after CFI and publication authorization.
- [ ] Deploy only the reviewed `checkride-prep` function and its transitive shared module `checkrideManifest.ts`; do not deploy unrelated functions.
- [ ] Smoke test approved standalone Private Pilot access, membership access, free/unauthorized denial, cross-account denial, historical purchase access, and draft/hash/version mismatch denial using synthetic fixtures only.
- [ ] Read back exact item count/hash/version/status and confirm Instrument/Commercial remain unpublished.
- [ ] Roll back by removing the manifest gate or restoring the prior reviewed function revision; verify Private Pilot content denial or prior approved behavior, with no billing or entitlement mutation.

## Abort criteria

Abort before publication on any missing CFI approval, manifest SHA mismatch, row count mismatch, duplicate UUID/key, status mismatch, cross-certificate row, unexpected Instrument/Commercial change, entitlement drift, or failed negative authorization test.
