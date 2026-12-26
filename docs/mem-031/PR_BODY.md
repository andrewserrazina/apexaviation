# APEX-ACS-031 — Private Pilot ACS Mastery candidate release path

## Summary

- Reconciles PRs #471/#472/#473 into immutable manifest `CORRECTED_9_PLUS_ORIGINAL_277`.
- Selects nine proposed correction hashes plus 277 original hashes for exactly 286 Private Pilot / FAA-S-ACS-6C items.
- Preserves original and proposed hashes, item UUIDs, versions, sources, and per-item final CFI approval state.
- Adds fail-closed exact manifest filtering to the existing `checkride-prep` path when the approved manifest is configured.
- Reuses existing server-side entitlement, product publication, capability catalog, progress, binder, and membership architecture.
- Adds regression coverage for manifest integrity, exact hash/version/status filtering, Private Pilot access, and Instrument/Commercial exclusion.

## Safety boundary

- Non-production only.
- No production writes, publication, merge, deployment, billing, entitlement mutation, or real charges are authorized.
- Instrument and Commercial remain unreleased.
- All nine corrected records and the selected manifest remain **pending final human CFI approval**; no approval is fabricated.

## Artifacts

- `docs/mem-031/CORRECTED_9_PLUS_ORIGINAL_277.json`
  - Version: `1`
  - Manifest SHA-256: `22f69081ccce4a43b263134f4ad512cedc0458257079b4513287420301675aa4`
  - 286 rows: 9 corrected proposed hashes + 277 original retained hashes
- `docs/mem-031/README.md`
- `docs/mem-031/RELEASE_CHECKLIST.md`
- `docs/mem-031/MIGRATION_DEPLOYMENT_SMOKE_ROLLBACK.md`

## Implementation

- `portal/supabase/functions/_shared/checkrideManifest.ts` validates the version-locked candidate and filters rows by exact certificate, item key, version, selected content hash, and approved status.
- `portal/supabase/functions/_shared/checkridePrep.ts` accepts the exact manifest filter without replacing existing certificate-scoped behavior.
- `portal/supabase/functions/checkride-prep/index.ts` reads `CHECKRIDE_PRIVATE_MANIFEST_JSON` for the future approved release path and fails closed for Private Pilot student content when the manifest is absent, malformed, or not finally CFI-approved. Admin preview remains separate.
- No migration is added or applied.

## Verification

- Focused portal tests: **175 passed / 8 files**.
- Full portal tests: **2,509 passed / 102 files**.
- Portal lint: **passed with pre-existing warnings only**.
- Portal production build: **passed**.
- `git diff --check`: **passed**.
- Mobile Expo tests/typecheck/lint: **blocked locally because mobile-expo dependencies are not installed (`jest`, `tsc`, and `expo` unavailable)**.

## Release checklist

See `docs/mem-031/RELEASE_CHECKLIST.md` and `docs/mem-031/MIGRATION_DEPLOYMENT_SMOKE_ROLLBACK.md` for read-only preflight, configuration, deployment, smoke, and rollback procedures.

## Verdict

**NO-GO** until explicit final CFI approval exists for all nine corrected records and the complete exact 286-item manifest. This PR is a draft/non-production package and must not be merged, deployed, published, or used to change billing or entitlements.
