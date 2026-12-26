# APEX-ACS-030 Exact Publication Change Plan

Status: **BLOCKED / documentation-only**. No SQL is included because the approved hash set is not identified.

## Preconditions
1. Receive the minimum confirmation in `APPROVAL_RECONCILIATION.md`.
2. Freeze the selected 286-row manifest by SHA-256 and record its Git commit.
3. Re-read the selected source rows read-only; require exact item UUID, item key, collection, version, hash, and current status.
4. Recompute each content hash using the repository’s canonical serialization and compare all 286 values.
5. Confirm Private Pilot / FAA-S-ACS-6C scope and explicitly exclude Instrument and Commercial.
6. Obtain a separate authorization for the publication mutation; the current work order does not grant it.

## Change sequence after authorization
- Stage a dry-run diff keyed by UUID; expected action is explicit, allow-listed status transition only.
- Reject any row with a UUID, version, hash, collection, scope, or current-status mismatch.
- Require an immutable audit record containing operator, authorization reference, timestamp, manifest SHA, before/after counts, and rollback target.
- Apply only the selected Private Pilot rows; do not modify Instrument, Commercial, billing, entitlements, or unrelated catalog records.
- Read back every affected row and aggregate counts; compare unchanged excluded-scope counts.

## Rollback
Restore the exact pre-change status for the recorded UUID set from the audit record, only under separately authorized rollback authority. Abort on count/hash mismatch, unexpected row, missing audit identity, or inability to verify the pre-change snapshot.
