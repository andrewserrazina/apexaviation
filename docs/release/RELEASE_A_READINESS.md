# Apex Advantage Release A Readiness

**Status: NO-GO for production pending owner approval and hosted smoke verification**

## Scope

Release A is intentionally limited to:

- Systems Lab controlled production packaging from PR #444.
- Server-confirmed paid registration conversion from PR #445 (`d857d7a` only).
- Existing released Systems Lab functionality.

Excluded: membership activation, Stripe billing, ACS draft/unapproved content, v187/v197 migrations, entitlement activation, and unreleased resources.

## Candidate

- Branch: `release/apex-advantage-release-a`
- Base: `origin/main` at `df94aeb`
- Included source commits:
  - `a699795` — controlled Systems Lab release artifact regression checks (from PR #444).
  - `3d752cf` — server-confirmed paid registration conversion (isolated from PR #445).
  - `a3c28f4` — Systems Lab CI builds the controlled artifact before regression tests.
  - `0cdcd0f` — Cloudflare Pages build script and packaging checks.
- `9d38234` — orders artifact build before artifact tests and aligns analytics inventory regression with the server-confirmed event.
- PR #444 source head: `4299c04b904039142e2935fc178f0ca498b26b61`.
- PR #445 source head: `ed9fc4144ea70ecb29066a975d7ec86cb71d47d2`; only the independently deployable checkout analytics commit was included. The v187 hardening, entitlement endpoint, and server-authoritative access commits are excluded from Release A.

## Evidence

- `npm test -- --run test/platformIntegrity.test.js`: 1 file, 3 tests passed.
- `npm run lint`: passed with existing warnings; no new lint failure observed.
- `npm run build`: passed; Vite transformed 454 modules.
- `npm run build:systems-lab`: passed; 214 files copied, 3 excluded.
- `node --test "test/systems-lab/*.test.mjs"`: 119 passed, 0 failed.
- `git diff --check`: passed.
- PR #450 CI at head `773d342f211b532eea0c46df598fba3464fd6ca3`: Portal CI, Systems Lab CI, estimator, Cloudflare Pages, and Workers Builds passed. Supabase Preview was skipped by provider configuration; this is not hosted Deno/RLS verification.
  - `systems-lab/content/o360-four-stroke-diagnose.json`
  - `systems-lab/content/pitot-static-diagnose.json`
  - `systems-lab/packages/o360-engine/0.1.1/manifest.json`
- Cloudflare Pages and Workers checks passed on the source PRs. Supabase Preview was skipped by provider configuration; this is not hosted Deno/RLS verification.

## Staging and production gates

No isolated hosted staging target was available. No hosted Deno, Supabase RLS, checkout, or production URL smoke test was performed. No production data, billing, migration, deployment, or feature activation occurred.

Cloudflare Pages must be configured externally with repository root, build command `npm run build:systems-lab`, and output directory `dist`. The candidate does not alter production settings.

## Rollback

Release A contains no database migration or entitlement mutation. Rollback is an artifact/version rollback to the previous deployed `main` build. If the analytics event path misbehaves, revert the Release A candidate or the isolated analytics commit; do not repair by mutating customer data.

Before deployment, capture the deployed artifact digest and retain the prior artifact. Smoke-test: successful paid completion emits one server-confirmed conversion; failed, abandoned, and duplicate webhook paths emit none/one as specified; excluded Systems Lab files return 404 from the deployed artifact; released lab URLs remain available.

## Remaining blockers and owner decisions

1. **P0 — Owner/release operator:** approve the exact Release A candidate and configure Cloudflare Pages; then run authorized hosted artifact smoke tests.
2. **P0 — Environment owner:** provide an isolated non-production hosted target if Deno/RLS verification is required for this release. Supabase Preview is skipped and cannot be counted as evidence.
3. **P1 — QA/device owner:** physical browser/accessibility verification remains outside local evidence.
4. **P1 — Follow-on:** Release B still requires CFI approval and hosted entitlement/RLS verification. Release C still requires Stripe test-mode validation and membership approval.

## Recommendation

**NO-GO for production deployment at this point.** The candidate is locally verified and reviewable, but the required hosted configuration/smoke evidence and explicit owner approval are outstanding.
