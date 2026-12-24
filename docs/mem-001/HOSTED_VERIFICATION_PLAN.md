# APEX-MEM-001 hosted verification plan

**Status:** plan only; no deployment, hosted SQL, function invocation, migration, billing activation, or production mutation performed.

## Isolation requirements

- Use a separately approved non-production Supabase project or isolated branch.
- Use synthetic users with a dedicated namespace and disposable data.
- Keep `MEMBERSHIP_ALL_ACCESS_ENABLED` disabled in production and enabled only in the isolated environment.
- Use test-only secrets and a non-production origin; never reuse live Stripe or production credentials.
- Disable outbound email, external webhooks, scheduler activation, and customer-facing links.
- Record a run ID, commit SHA, environment identifier, and cleanup result.

## Verification sequence

1. Verify project/environment identity and deployed function inventory.
2. Verify migration revision and v197 object presence in the isolated target only.
3. Verify RLS for student, admin, anonymous, and service-role contexts.
4. Verify `membership` and `membership-stripe-webhook` signatures/authentication.
5. Exercise synthetic lifecycle fixtures through the deployed functions:
   activation, renewal, failed payment/recovery, cancellation, full/partial refund,
   open/won dispute, duplicate delivery, stale delivery, and reconciliation.
6. Verify resolver boundaries for web Checkride Prep, binder content, mobile bootstrap,
   and direct premium-content reads.
7. Verify standalone purchase access survives membership expiry, refund, dispute, and cancellation.
8. Verify draft/unreleased catalog resources remain inaccessible.
9. Verify count-only monitoring output, idempotency keys, retry limits, and failure alerts.
10. Run cleanup and confirm synthetic rows, secrets, schedules, and webhook endpoints are removed or disabled.

## Rollback requirements

- Capture a restorable backup/PITR point before any isolated migration rehearsal.
- Keep the v197 rollback script and exact commit SHA in the run record.
- Abort on unexpected RLS access, missing dedupe keys, PII in event payloads, cross-user access, live-provider identifiers, or any production project mismatch.
- If an isolated check fails, disable the test gate, stop writes, restore the isolated target, and rerun entitlement/RLS checks before continuing.
- Hosted verification is evidence for the isolated environment only; it does not authorize production deployment or activation.

## Current blocker

Supabase inventory shows `mobile-bootstrap` deployed but no `membership` or `membership-stripe-webhook` functions. Hosted verification therefore remains blocked until a separately approved isolated deployment target exists.
