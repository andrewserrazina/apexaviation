# APEX-MEM-001 read-only legacy subscriber inventory plan

**Status:** plan only; no production subscriber records were accessed.

## Purpose

Determine whether legacy membership dependencies can be retired without removing valid customer access or breaking account-management cleanup.

## Required authorization

- Separate owner approval for a read-only production inventory.
- Named read-only operator and destination for the report.
- Approved access path with no write, migration, or function-invocation capability.
- Explicit retention and redaction rules; do not export email, payment details, or student-sensitive data.

## Read-only queries after authorization

1. Count membership rows by lifecycle/status and `cancel_at_period_end`.
2. Count rows by presence of Stripe customer/subscription identifiers.
3. Count rows referenced by billing portal and account-deletion paths.
4. Count standalone purchase rows separately; do not join them into membership retirement decisions.
5. Identify orphaned membership rows and rows without corresponding user/profile records using hashed or count-only output.
6. Capture a timestamped schema/migration revision and query checksum.

## Output

Produce only aggregate counts, lifecycle buckets, dependency references, query timestamp, operator, project, and checksum. No raw subscriber identifiers or payment information.

## Retirement gate

Do not retire `member_subscriptions`, billing-portal reads, account-deletion cleanup, or legacy compatibility code until:

- the inventory is reviewed by the owner;
- every nonzero dependency has a replacement path;
- a migration and rollback plan are approved;
- a recovery point and isolated rehearsal are evidenced;
- standalone entitlement regression tests pass;
- the membership feature flag remains disabled until the separate release gate.

## Current finding

Repository and test evidence identifies active dependencies, but production row state is unknown. Inventory remains blocked pending separate authorization.
