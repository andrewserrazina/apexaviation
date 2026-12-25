# APEX-MEM-010 production ownership and live-operations runbook

This document is a controlled-operating checklist. It contains no secret values,
Stripe object creation steps, customer data, or production commands.

## Configuration gate

- [ ] Store secret values only in the approved Supabase/secret manager entries named in `PRODUCTION_CONFIGURATION_MANIFEST.json`.
- [ ] Keep `MEMBERSHIP_ALL_ACCESS_ENABLED` false until release approval is recorded.
- [ ] Keep `MEMBERSHIP_LIVE_MODE_ENABLED` unset or false until the controlled live gate is approved.
- [ ] Keep `MEMBERSHIP_CONTROLLED_TEST_MODE=true` and populate `MEMBERSHIP_TEST_PROFILE_IDS` only with server-verified immutable profile IDs for controlled QA. Never use the QA owner's email as an authorization value.
- [ ] Keep `MEMBERSHIP_BILLING_EMERGENCY_DISABLED` available as a separate kill switch; set it to `true` to disable billing without changing the launch flag.
- [ ] Set `MEMBERSHIP_CONTROLLED_TEST_MODE=false` only at an approved public launch so the restriction can be removed without a code change.
- [ ] Confirm the membership webhook endpoint uses the dedicated signing secret and the pinned API version.
- [ ] Confirm only the eight events in the manifest are enabled.

## Reconciliation ownership, retry, alert, and recovery

- [ ] The membership billing owner reviews every reconciliation result and records the incident or release ticket.
- [ ] Stripe retries non-2xx webhook responses; investigate after the provider retry window rather than manually replaying unverified events.
- [ ] Alert on signature failures, account/mode mismatch, ownership mismatch, repeated 5xx responses, reconciliation errors, and unexpected refund/dispute cancellation failures.
- [ ] Run reconciliation only with the protected reconciliation credential and only against membership subscriptions already owned by the membership store.
- [ ] Verify idempotent event outcomes and the member access state before any recovery action.
- [ ] For an unresolved mismatch, stop processing that object, preserve access conservatively, and escalate to the billing owner; never repair ownership metadata from a client request.
- [ ] Recovery requires a second reviewer, a written evidence trail, and a post-recovery reconciliation check.

## Controlled first live subscription

1. Confirm the configuration gate, deployment SHA, approved catalog, webhook signing setup, and rollback owner.
2. Enable live mode only through the approved change window; do not enable broad membership access outside that window.
3. Use one designated internal tester account whose profile identity is known to the release owner.
4. Complete exactly one subscription through the member checkout flow; do not create Stripe objects manually.
5. Verify the checkout session, subscription, customer, and local row all carry matching `purpose` and `profile_id` ownership metadata.
6. Verify the paid event is processed once, access is granted only to the designated profile, and duplicate delivery is idempotent.
7. Verify the account overview and billing portal resolve only that customer's subscription.
8. Record the result and either stop for review or proceed under the release approval; do not invite additional members automatically.

## Controlled cancellation and refund

- [ ] Cancellation: request period-end cancellation from the authenticated member account, verify matching subscription/customer ownership, and confirm access remains paid-through until the recorded period end.
- [ ] Cancellation: verify the subscription update and webhook result are idempotent; do not cancel a row after an ownership mismatch.
- [ ] Refund: process only through the approved Stripe/operator workflow with the billing owner and second reviewer; do not use test or ad-hoc charges.
- [ ] Refund: verify the charge is attached to a membership invoice and the subscription/customer/profile metadata match before accepting the event.
- [ ] Refund: verify member access is revoked, billing is stopped at period end, and unrelated standalone access remains unchanged.
- [ ] Dispute recovery: a won dispute may restore otherwise-valid membership access, but must not override a full-refund revocation.
- [ ] After either operation, run reconciliation, capture the resulting event/outcome, and record any alert or retry in the incident log.

## Rollback

Disable the membership access gate first, leave live mode disabled, preserve event and reconciliation evidence, and escalate before changing metadata or local membership rows. Never roll back by deleting Stripe objects or customer records.
