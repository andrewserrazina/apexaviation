# Apex Advantage Release A Readiness

**Status: NO-GO for production: hosted preview exposes excluded experimental files**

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

- Candidate head: `0e83bec` (current PR #450 head; documentation-only update after the source candidate).
- Compared with the tested source candidate `773d342f211b532eea0c46df598fba3464fd6ca3`, `2f79829` made both repository build scripts explicitly select `--channel production`; `31c0c0a` reverted an unsuccessful raw-file removal experiment; `0e83bec` records the final hosted-gate evidence. No other source behavior was changed after the tested candidate.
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

- Cloudflare preview deployments were created for the current candidate: `https://895d02b1.apexadvantage.pages.dev` and `https://5f766def.apexaviation.pages.dev`.
- Hosted smoke: root and Systems Lab routes returned HTTP 200; browser navigation from `/systems-lab/` correctly redirected to the member sign-in route; visible form controls had associated labels and the route exposed no unlabeled images in the inspected DOM.
- **FAIL:** all three excluded paths returned HTTP 200 on both previews: `systems-lab/content/pitot-static-diagnose.json`, `systems-lab/content/o360-four-stroke-diagnose.json`, and `systems-lab/packages/o360-engine/0.1.1/manifest.json`. The preview is serving the raw `site/` tree rather than the generated controlled `dist/` artifact.
- Repository configuration now pins both `build` and `build:systems-lab` to `--channel production`; the effective Cloudflare Pages project root/build/output configuration could not be read from the dashboard in this session. Provider behavior indicates the configured deployment target is not publishing the generated `dist/` output.
- Paid-registration analytics could not be exercised in the static Pages preview because it requires the separate portal backend/authenticated checkout path. No hosted analytics event was generated.
- Supabase Preview was skipped by provider configuration; this is not hosted Deno/RLS evidence. No production data, billing, migration, entitlement mutation, or production deployment occurred.

## Rollback

Release A contains no database migration or entitlement mutation. Rollback is an artifact/version rollback to the previous deployed `main` build. If the analytics event path misbehaves, revert the Release A candidate or the isolated analytics commit; do not repair by mutating customer data.

Before deployment, capture the deployed artifact digest and retain the prior artifact. Smoke-test: successful paid completion emits one server-confirmed conversion; failed, abandoned, and duplicate webhook paths emit none/one as specified; excluded Systems Lab files return 404 from the deployed artifact; released lab URLs remain available.

## Remaining blockers and owner decisions

1. **P0 — Cloudflare project owner:** configure the `apexadvantage` and `apexaviation` Pages projects to use repository root, build command `npm run build:systems-lab` (or `npm run build`), and output directory `dist`; then redeploy and repeat the three excluded-URL checks until they return 404.
2. **P0 — Release operator:** approve the exact candidate only after the hosted artifact is tied to `31c0c0a` and the excluded paths are absent. The current provider preview is **not releasable**.
3. **P0 — Portal/environment owner:** provide a safe authenticated portal/checkout target for the paid-registration smoke test; the static Pages preview cannot exercise it.
4. **P1 — QA/device owner:** physical browser/accessibility verification remains outside local evidence.
5. **P1 — Follow-on:** Release B still requires CFI approval and hosted entitlement/RLS verification. Release C still requires Stripe test-mode validation and membership approval.

## Recommendation

**NO-GO for production deployment.** Local CI and preview deployment checks pass, but the hosted preview serves the three excluded experimental files with HTTP 200, and paid-registration hosted smoke could not run. No production deployment was initiated. 
