# APEX-MEM-001 Implementation Specification

Implement only in this isolated worktree/branch: `feature/apex-mem-001-all-access` based on `origin/main`.

Owner decisions: Apex Advantage All-Access Membership; $19.99/month introductory price; monthly recurring only. Annual, additional tiers and free trial deferred/not planned initially. Individual purchases retained. This authorizes isolated development and test-mode verification only. DO NOT create Stripe products/prices, charge customers, change production entitlements, apply production migrations, merge, deploy, publish, or send communications.

APEX-ACS-002 is actively underway on a separate dedicated branch/worktree. Do not touch ACS Explorer implementation, ACS migrations, or its files. Avoid conflicting migrations and overlapping entitlement changes. Inspect migration registry/reservations before any migration proposal. If a safe implementation cannot proceed without conflict, stop at docs/tests and report the blocker.

Goal: implement the smallest review-ready foundation that centralizes entitlement evaluation and makes membership capability additive without breaking standalone purchases. Reuse current architecture after inspection; do not duplicate prior membership branches blindly.

Required behavior:
- one server-side capability resolver/contract used by protected access paths;
- union of standalone purchase, legacy/admin grants and membership grant;
- member access applies to released eligible resources through catalog/capability configuration, not per-subscriber rows;
- original Checkride Prep/standalone purchase rights survive membership cancel/expiry/refund of membership;
- lifecycle coverage: activation, renewal, cancellation at period end, paid-through access, failed payment/grace, recovery, restore, refund/dispute handling;
- idempotent webhook/event handling with provider event uniqueness and safe retries;
- secure server-side enforcement and RLS compatibility; client flags never authoritative;
- no production provider objects; use fixtures/test mode only;
- Apple/iOS purchase or upgrade path must remain disabled/absent until current compliance is explicitly decided; do not route users to prohibited external digital purchase flows;
- feature flag/release gate default off for any new student-facing UI;
- aggregate-only reporting contract where practical, no PII in telemetry.

First inspect: current portal Supabase functions/schema, direct entitlement checks, migration filenames/reservations, existing member_subscriptions/entitlement logic, web checkout/portal, mobile bootstrap/IAP, tests and package scripts. Do not alter unrelated dirty work (none is expected in this worktree, but verify).

Preferred deliverable if safe: additive code/tests/docs on this branch, with no production migration applied. If schema change is necessary, create a clearly non-applied additive migration only after confirming reservation and include RLS/rollback notes; stop if conflict exists. Add tests for union access, retained standalone access, newly eligible catalog resource, duplicate events, lifecycle transitions, refund/dispute isolation, and unauthorized access. Update no ACS files.

Run relevant portal/mobile tests, lint and build. Create a draft PR only if implementation is substantive, tests pass, and the diff is non-conflicting. Do not merge/deploy/push unless separately authorized; a local branch/commit is acceptable, and draft PR creation is allowed by this task only after verification. Final handoff must include exact files, commit(s), PR URL if any, tests/results, screenshots if UI changed, migration status, blockers, and any deferred work.
