# PAY01-R1 — Status and Release Readiness

Branch: `claude/pay01-ops-invoicing-payments`
Draft PR: #381 (still draft — **do not merge**)
Report date: 2026-12-12
Head commit at time of writing: `fcca452`

## GO/NO-GO: **NO-GO** for production

Nothing in this branch has been applied, deployed, or activated against production. No production database migration has been applied. No Edge Function has been deployed. No live Stripe payment has been made or is possible — `PAY01_PAYMENTS_ENABLED` is unset on every Supabase project today, which is the actual, in-code enforcement of "financial activation feature flags must default to disabled," not a deployment-discipline promise.

## Status by milestone

| Milestone | Status | Evidence |
|---|---|---|
| PAY01-A: Architecture discovery | Done | `docs/pay01/PAY01-A_ARCHITECTURE_DISCOVERY.md`, commit `09b27c1` |
| PAY01-R1: Foundation corrections (7 items) | Done | commit `8c30a93` |
| PAY01 vertical slice (Reservation→...→Apex PDF) | Done | commit `f6a2011` |
| PAY01-B: Dispatch/return data model | Done | v176 (R1-corrected), v177 |
| PAY01-C: Billing engine + custom invoices | Done | `billingEngine.js`, v178, `invoiceDrafting.js`, `invoiceDocument.js` |
| PAY01-D: Stripe payment-method enrollment | Done | v179, `create-setup-intent`, commit `848db8e` |
| PAY01-E: Payment collection + reconciliation | Done | v180, `create-payment-intent`, commit `08518ea` |
| PAY01-F: Instructor compensation + maintenance | Done | v181, commit `073441c` |
| PAY01-G: Reporting | Done (aggregation logic only) | `pay01Reporting.js`, commit `fcca452` |
| PAY01-G: UX (Dispatch Center, payment-method UI, invoice review/finalize UI, rendered dashboards) | **Not done** | No React pages were built. Deliberately — this is real UI/product design work, not aggregation logic, and guessing at it risked shipping something lower quality than the backend it would sit on. |
| PAY01-H: Release readiness / owner acceptance | This document | — |

## What exists and is tested

- **Database** (6 new/corrected migration files, none applied to production): `v176` flight dispatch/return (R1-corrected: zero-utilization returns, audit immutability, lock-ordering fix), `v177` ground instruction sessions, `v178` invoice draft→finalized→void lifecycle, `v179` billing customers + saved payment methods, `v180` payment collection ledger, `v181` instructor compensation + maintenance holds.
- **Pure JS** (no I/O, fully unit-tested): `billingEngine.js` (money math), `invoiceDrafting.js` (orchestration), `invoiceDocument.js` (Apex PDF via browser print, no new dependency), `pay01Reporting.js` (aggregation).
- **Edge Functions** (written, not deployed): `create-setup-intent`, `create-payment-intent`; `stripe-webhook` extended with `setup_intent.succeeded`, `payment_intent.succeeded`, `payment_intent.payment_failed`.

## Test results

184 new tests added across this effort (103 pglite against the real SQL via `@electric-sql/pglite`, 81 vitest/source-assertion for the pure JS modules and the two new Deno functions). Full portal suite: **66 files / 1849 tests, all passing.** `npx oxlint` clean on every new JS module. `npm run build` succeeds.

## A genuine finding, not just a clean report

`record_invoice_payment()`/`record_invoice_payment_failure()` (v180) were first written relying on "never grant this to `authenticated`" as their only access guard — correct in theory, wrong on this project. A pglite test proved it: this Supabase project's own default privileges already grant `EXECUTE` on every newly created function to `anon`/`authenticated`/`service_role` automatically, regardless of what a migration grants. Left as originally written, any logged-in (or anonymous) user could have called `record_invoice_payment()` directly and marked any invoice paid for free. Fixed with an explicit `REVOKE`, confirmed by the same test now checking `has_function_privilege()` directly rather than assuming. Every other admin-gated function in this branch was already safe regardless, because each checks `is_admin(auth.uid())` internally — this was the one place that check was (correctly, by design) absent, and the grant/revoke boundary had to be the real guard instead.

## Deferred, by design, and why

- **Stripe Connect / actual payouts**: not built. The PAY01 brief's own Hard Approval Boundary says "do not perform instructor payouts" — `record_instructor_payout()` only *records* that a payout happened some other way (a check, a manual transfer). Building real payout rails (Stripe Connect onboarding, compliance, actual transfers) is a materially bigger, separate initiative that needs its own explicit scope and approval.
- **Full reconciliation reporting** (matching Stripe payouts to bank deposits): the `payments` ledger and per-charge fee/net capture are the foundation this would be built on; the actual bank-statement-matching report is not built, since it would need real Stripe payout data to build against honestly.
- **Tax rules**: `applyTax()` still produces zero tax lines with no configured rule, per PAY01 §14 — no Texas or other jurisdiction's tax treatment was invented.
- **Admin/student-facing UI**: Dispatch Center, payment-method management, invoice review/finalize, and any rendered dashboard. All backend logic they'd call exists and is tested; the pages themselves do not exist yet.
- **This production database discrepancy, found but not caused by PAY01, is reported separately**: RELEASE01's Part A found that `v172` (an unrelated, pre-existing Systems Lab migration) was never applied to production, and that production is also serving unfiltered Systems Lab content due to a Cloudflare build-configuration gap. Neither is a PAY01 issue; both are reported in this session's RELEASE01 closeout, not repeated here, per the brief's own instruction not to repair or reconcile unrelated production migration history as an incidental part of this project.

## What would unblock the next phase

1. Owner authorization to deploy the two new Edge Functions and apply `v176`–`v181` to a Supabase branch/preview (never production directly) for integration testing against real (test-mode) Stripe.
2. Owner decision on the open items already flagged in PAY01-A discovery: `customer_billing_basis` default (hobbs proposed), the `office_manager` role's real usage, and the Stripe API version upgrade (currently pinned to `2023-10-16`, over two years old).
3. Product/design direction for the UI phase (PAY01-G's remaining half) — specifically which page(s) first: a Dispatch Center for staff, or payment-method/invoice visibility for students.
4. A decision on Stripe Connect scope (if/when real instructor payouts through Stripe, rather than external payroll, are wanted) — flagged, not started.
