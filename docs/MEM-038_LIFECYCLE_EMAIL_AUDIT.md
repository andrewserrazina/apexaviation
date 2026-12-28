# MEM-038 — Lifecycle Email Architecture Audit

Status: **readiness audit only; no production activation, deployment, email send, or database mutation performed**.

Scope is limited to the portal lifecycle-email function, its templates, schedule reference, preference handling, subscription-state integration, and focused tests. Website marketing pages, AO-OPS-004, ACS, Stripe secrets, and unrelated work were not changed.

## Reviewed surfaces

- `portal/supabase/functions/send-lifecycle-emails/index.ts`
- `portal/supabase/functions/send-lifecycle-emails/schedule.sql`
- `portal/supabase/functions/send-lifecycle-emails/dry_run_preview.sql`
- `portal/supabase/config.toml`
- `portal/supabase/functions/_shared/emailTemplate.ts`
- `portal/supabase/functions/create-free-account/index.ts`
- `portal/supabase/functions/create-checkout-session/index.ts`
- `portal/supabase/functions/stripe-webhook/index.ts`
- `portal/supabase/functions/membership/index.ts`
- `portal/supabase/functions/membership-stripe-webhook/index.ts`
- `portal/supabase/functions/_shared/entitlements.ts`
- `portal/supabase/functions/_shared/entitlementsLoader.ts`
- `portal/supabase-portal-schema-v141-email-marketing-preferences.sql`
- `portal/test/emailTemplates.test.js`
- `portal/test/abandonedCheckoutRecovery.test.js`
- membership resolver/UI tests under `portal/test/` and `portal/src/lib/membership/`

## Findings

### 1. Current lifecycle architecture is a single daily, secret-authenticated batch

`send-lifecycle-emails` is one large Edge Function. It handles engagement, milestone, countdown, activation, recovery, ground-school follow-up, mock-oral reminders, streak recovery, and mission refresh. The repository schedule reference is `0 13 * * *` UTC and uses a Vault-backed `X-Lifecycle-Cron-Secret` header. `config.toml` correctly sets `verify_jwt = false` because the scheduled caller has no user session; the function rejects requests when `LIFECYCLE_CRON_SECRET` is absent or incorrect.

The schedule SQL is explicitly a manual reference with a `<project-ref>` placeholder, not an applied migration. No live schedule, secret parity, deployed revision, or successful hosted invocation was verified in this workstream.

### 2. Preference handling is explicit but only profile-based

`profiles.email_marketing_opt_out` gates engagement/promotional campaigns in the main profile loop: inactivity, reactivation, weekly progress, weak-area, activation, and Checkride Prep upsell. Relationship/service messages remain intentionally outside that gate, including first-question/milestone emails, checkride countdowns, mock-oral reminders, and recovery-sortie notifications.

Abandoned-checkout recovery re-reads the profile preference and records a suppression reason. Ground-school follow-up suppresses linked profiles that opted out, but a walk-in registration with no profile has no pre-signup preference field. The readiness-assessment lead sequence has the same documented limitation because leads do not yet have a profile preference row.

This split is internally documented, but it is not a general preference service: new campaign call sites can bypass it unless they are added to the explicit marketing gate or pass the correct `sendEmail` options.

### 3. Membership lifecycle state is not integrated into lifecycle email eligibility

The function reads `profiles.checkride_prep_unlocked` and profile preference state, but it does not read `member_subscriptions`, call `member_has_active_membership`, or load the shared membership resolver. It therefore has no membership-aware paths for activation, renewal, payment failure/grace, cancellation-at-period-end, expiry, refund, or dispute.

The membership foundation is default-off and not production-applied. Its own documentation also states that Stripe webhook reducer wiring, provider test-mode evidence, catalog seeding, and activation remain deferred. Consequently, adding membership lifecycle emails in MEM-038 would require unresolved decisions about event source, transactional-vs-marketing classification, and release gating. No code was added for that integration.

Important preservation result: the existing lifecycle function does not modify standalone purchase rows or entitlement records, and its existing Checkride Prep upsell is still keyed to `profiles.checkride_prep_unlocked`; no standalone-purchase behavior was changed.

### 4. Deduplication is mixed; several campaigns are not atomically claimed

The strongest path is `portal_milestone_emails` for first-question/readiness/Checkride Mode claims, with failure cleanup. Checkout recovery and mock-oral reminders use conditional update claims and verify returned rows. Other paths use read-then-send-then-log patterns, including checkride countdown, ground-school follow-up, and recovery-sortie notifications; inactivity/weekly/weak-area campaigns similarly rely on throttle reads or a pre-send log insert. A concurrent invocation or retry can therefore produce duplicate sends in those paths unless the database constraint/claim pattern already covers that specific email type.

The daily function has global success/failure caps and a recipient cooldown, which reduce blast risk but do not turn every campaign into an exactly-once workflow. Converting all remaining campaigns to atomic claims would require a coordinated schema/rollback plan and hosted concurrency validation; it is not a safe MEM-038-only edit.

### 5. Template shell parity is covered; dynamic content escaping is not uniformly covered

`portal/test/emailTemplates.test.js` verifies that the shared branded shell and the forced-inline shell in `send-lifecycle-emails` remain byte-equivalent. The lifecycle templates interpolate profile names, ground-session titles, and booking fields directly into HTML. The audit found no shared `escapeHtml` boundary around those values and no focused regression test for hostile or markup-containing display data. This is a real hardening opportunity, but applying it safely across the large function and its duplicated send paths needs a dedicated template-safety change with tests for every interpolated field; it was not folded into MEM-038.

## Decision

No behavioral code change is recommended for MEM-038 on this checkout. The safe deliverable is this audit and an explicit implementation boundary:

1. Keep lifecycle scheduling and production activation unchanged.
2. Do not add membership emails until the membership reducer/webhook source, transactional classification, default-off flag behavior, and provider test-mode evidence are approved.
3. Track atomic claim conversion and HTML escaping as separate focused hardening work, because both touch multiple campaigns and can affect delivery semantics.
4. Before any hosted activation, verify the exact deployed function revision, `LIFECYCLE_CRON_SECRET` parity with Vault, schedule state, and a disabled/outbound-safe test path. A cron job marked `succeeded` is not proof that the function returned HTTP 200.

## Verification

- Source inspection completed for the lifecycle function, schedule, dry-run SQL, config, preferences, membership backend, templates, and focused tests.
- No lifecycle email code was changed.
- No email endpoint was invoked, no production database was queried or mutated, and no deploy/secret/cron action was attempted.

## Blockers

- The targeted tests did not run during the audit itself. The full portal suite was run later on this branch; see `membership-launch/FINAL_LAUNCH_REPORT.md`.
- No live Supabase project, deployed function readback, cron readback, Vault secret parity, or provider test-mode evidence was available or requested.
- Membership lifecycle email behavior is blocked by the membership foundation's still-deferred webhook/reducer wiring and default-off release gate.
