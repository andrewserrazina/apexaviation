# APEX-ACS-030 Integrity, Auth, and Regression Plan

## Executed documentation checks
- JSON parse and schema-shape validation for both candidate manifests.
- Exact item count and UUID/key uniqueness validation.
- Hash-format validation and reconciliation against PR #471 / PR #472 source artifacts.
- `git diff --check`.

## Required before publication authorization
- Recompute canonical content hashes for all 286 selected rows; no string-only trust.
- Verify version is explicitly locked per item and the manifest SHA is recorded.
- Read-only schema/RLS inspection for the content table, status transition path, catalog mapping, and entitlement checks; do not read customer rows.
- Negative authorization tests: unauthenticated, wrong certificate, Instrument, Commercial, draft, and unlisted item access are denied.
- Positive tests: authorized Private Pilot standalone and approved All-Access paths return only selected released rows.
- Regression tests: existing portal unit tests, content filtering, catalog allow-list, entitlement preservation, and rollback dry-run.

Structural validation is not semantic FAA/CFI review. Automated checks do not convert proposed or original hashes into approved content.
