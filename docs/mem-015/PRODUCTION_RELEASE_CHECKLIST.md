# APEX-MEM-015 Production Release Checklist

This checklist is intentionally a **NO-GO for activation**. It is for disabled-code review only. No production flags, deployments, migrations, Stripe/App Store products, transactions, or merges are authorized by MEM-015.

## Review package

- [ ] Confirm branch is based on current `main` and records exact review SHA.
- [ ] Confirm PR #462 (`59bceaedc2614fcf491293c115c929b6bf56ef72`) is coordinated with, not duplicated or overwritten.
- [ ] Review `PREMIUM_FEATURE_INVENTORY.md` and `ENTITLEMENT_SECURITY_MATRIX.md` against every released web, Edge Function, RLS, and mobile path.
- [ ] Confirm no unsupported Ask Andrew live-CFI escalation or 24-hour promise appears in code, UI, docs, metadata, or marketing.
- [ ] Confirm ACS draft/instrument/commercial work remains unpublished and admin-preview-only where applicable.

## Security gates

- [ ] Central resolver is the only membership source used by protected digital endpoints.
- [ ] Existing standalone flags/tables/RPCs remain historical authorities only; no competing entitlement table or client claim is added.
- [ ] Anonymous/free/expired/revoked/cross-account requests return 401/403 without premium payloads.
- [ ] Active, paid-through cancellation, and bounded grace access are covered.
- [ ] Admin preview is explicit and cannot become commercial membership access.
- [ ] Database errors fail closed for the affected membership path.
- [ ] Emergency membership disable remains exact-string default-off and blocks new membership grants.
- [ ] Study Pack historical ownership remains an independent, pack-specific authority; it is not dependent on membership tables or catalog configuration, and revoked rows remain denied.
- [ ] Study Pack membership eligibility is approved per exact `study_pack:<pack_id>:version:<published_version>` catalog key; `active` or published metadata alone is not sufficient.
- [ ] Each eligible Study Pack catalog row has owner approval, exact pack/version evidence, matching `study_packs.published_version`, `study_pack_versions.status = 'published'`, `released_at <= now()`, and `member_eligible = true`; no row is added by this disabled-code PR.
- [ ] Both web and mobile content paths use the shared gate before selecting `content`; missing/unreleased/excluded/malformed/database-error states fail closed for membership-derived access, and newly published versions do not inherit approval and require reapproval.
- [ ] Systems Lab is gated by the MEM-036 All-Access entitlement and does not feed readiness/ACS evidence.
- [ ] Webhook signature, subscription identity, idempotency, stale ordering, refund/dispute, and reconciliation protections are unchanged and tested.

## Verification commands

From `portal/`:

- [ ] `npm test -- --run test/mem015PremiumAuthorization.test.js`
- [ ] `npm test` (full portal suite, serial/worker policy as required by CI)
- [ ] `npm run lint`
- [ ] `npm run build`

From `mobile-expo/` when dependencies are available:

- [ ] Mobile entitlement-gating tests
- [ ] Mobile typecheck
- [ ] Mobile lint/build if configured

Repository-wide:

- [ ] `git diff --check`
- [ ] Search all Edge Functions for raw premium retrieval/write/generation/download paths without shared authorization or explicit RLS/RPC ownership.
- [ ] Inspect CI workflow files and `gh pr checks`; skipped provider checks are reported as unverified, not passed.
- [ ] Confirm no migration is applied and no production data is read or mutated.

## Activation decision

- **Disabled code review:** GO only after the review package, focused/full tests, lint/build, diff check, and CI are independently verified.
- **Production activation/public launch:** **NO-GO** until separately authorized release review confirms migration state, flag configuration, product/catalog claims, mobile/store compliance, webhook/reconciliation readiness, rollback, and production smoke tests. Never enable the membership gate as part of this PR.
