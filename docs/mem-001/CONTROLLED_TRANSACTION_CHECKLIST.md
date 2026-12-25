# APEX-MEM-013-R11 controlled transaction checklist

This checklist is for an approved, manually supervised QA transaction only. It does not authorize production enablement. Do not use an email as an allowlist key; record the immutable server-verified profile ID.

## Preflight — no transaction yet

- [ ] Release ticket and second reviewer are recorded.
- [ ] `MEMBERSHIP_ALL_ACCESS_ENABLED` remains false in production until all gates are approved.
- [ ] `MEMBERSHIP_BILLING_EMERGENCY_DISABLED` is understood and available as an independent kill switch.
- [ ] `MEMBERSHIP_CONTROLLED_TEST_MODE=true` is explicitly set only in the controlled test environment.
- [ ] `MEMBERSHIP_TEST_PROFILE_IDS` contains only approved immutable profile IDs; no emails, blanks, malformed IDs, or unapproved users.
- [x] QA owner profile ID was retrieved read-only from `public.profiles`: `1126d710-da3c-473b-b5ad-44aed962dd7d`. Re-verify it server-side immediately before any separately approved transaction.
- [ ] QA owner email is documented for human coordination only; it is never used for authorization.
- [ ] Owner-reported tax determination is attached with provenance; supporting evidence, scope, effective date, approver, and review triggers remain outstanding.
- [ ] Approved Stripe account/product/price tuple and $19.99/month USD catalog are independently checked.
- [ ] Tax specialist written decisions are attached; automatic tax remains disabled unless a later approved decision changes it.
- [ ] Capability inventory is limited to `checkride:private_airplane`; unreleased, draft, experimental, instructor, and personalized services are excluded.
- [ ] No migration, Stripe object creation, production deploy, or billing run is part of this checklist.

## One controlled checkout

- [ ] Authenticate as the approved profile; verify the server sees the expected immutable profile ID.
- [ ] Confirm an unauthorized authenticated profile is rejected before reservation and Stripe calls.
- [ ] Confirm anonymous/malformed identity is rejected before reservation and Stripe calls.
- [ ] Start exactly one checkout request; verify one durable reservation and one Stripe session.
- [ ] Repeat the request; verify the saved session is returned without a second session.
- [ ] Exercise a concurrent request pair; verify one request acquires the durable reservation and the other receives `checkout_pending`.
- [ ] Verify session metadata includes only the approved purpose and profile ID; no client email is used for authorization.
- [ ] Do not complete the transaction until the owner and second reviewer approve the evidence.

## Post-transaction evidence (if separately approved)

- [ ] Confirm the local subscription row is created only from a verified matching Stripe event.
- [ ] Confirm access is limited to the approved profile and the released capability inventory.
- [ ] Confirm duplicate webhook delivery is idempotent.
- [ ] Confirm standalone access remains unchanged.
- [ ] Record Stripe object IDs, local event IDs, timestamps, reviewer names, and outcome without recording secrets or card data.
- [ ] Disable the controlled test gate and verify the emergency disable path if the test is stopped.

## Abort conditions

Abort immediately for a missing/malformed allowlist, profile mismatch, account/product/price mismatch, tax uncertainty, unexpected invoice component, ownership mismatch, duplicate reservation anomaly, or any request to use an email as authorization. Escalate; do not repair state from a client request.
