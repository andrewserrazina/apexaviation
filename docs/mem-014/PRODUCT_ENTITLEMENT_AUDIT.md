# APEX-MEM-014 Phase 1: product and entitlement audit

Branch `feature/apex-mem-014-membership-only-commercial`, based on PR #432 (`feature/apex-mem-001-all-access`, head `3f5b6bc`). Date 2026-12-25.
Status: **audit evidence plus default-off code. Nothing applied, deployed, enabled, priced or charged.**

## Evidence method and limits

| Source | Used | Result |
|---|---|---|
| Repository code and tests (this branch) | yes | Basis of everything marked *verified in code*. |
| `supabase functions list --project-ref wqzfhcjsfzwrimvsudxy` (read-only CLI) | yes | Function names, status, versions only. No secrets, no invoke. |
| Supabase MCP (`list_migrations`, SQL) | **no** | Permission not granted in this session. Live migration history and purchase/subscriber counts are **not verified**. |
| Stripe | **no** | No Stripe tooling available here; the only connector noted by earlier phases is live-mode. Nothing read or created. Live products/prices are **not verified**. |
| Production env values / secrets | **no** | Never read. Whether `MEMBERSHIP_ALL_ACCESS_ENABLED` is set in production is **not verified**. |
| Customer rows | **no** | None queried. |

## Findings

1. **Membership functions are deployed in production.** `membership` and `membership-stripe-webhook` are `ACTIVE`, version 3, created and updated 2026-12-24/25. PR #432's `PHASE4_RELEASE_READINESS.md` says they were not deployed, so that document is stale. The release gate is an environment flag that this audit cannot read. **Owner/operator must confirm the flag is unset or `false` before treating the system as disabled.** The DASH-002 worktree commit `df820b9 deploy disabled all-access infrastructure` and its `PRODUCTION_CONFIGURATION_MANIFEST.json` describe the intended disabled state.
2. **Divergent branches.** PR #432 is the base here, but newer membership work exists on other branches: `feat/apex-mem-007-live-stripe-compat` (#454), `feat/apex-mem-010-ownership-hardening` (Stripe customer ownership, checkout reservations), and `feature/apex-adv-dash-002-student-command-center` (contains `supabase/migrations/20261225020000_v198_membership_checkout_reservations.sql`). This branch does not include them. Reconcile order before release (see migration plan).
3. **Migration reservations.** v196 = APEX-ACS-002; v197 = MEM-001 (this base, unapplied, not under `supabase/migrations/`); v198 = DASH-002 / MEM-010 checkout reservations (timestamped file in `supabase/migrations/`). **This work adds no migration.** The next free identifier is v199 and must be re-checked against live history if ever needed.
4. **Legacy `join-membership` is already retired** (410) in `create-checkout-session`; `site/portal-stable.js:7727` still calls it (dead path, returns 410).

## Standalone digital products and checkout entry points (verified in code)

`portal/supabase/functions/create-checkout-session/index.ts` purposes, now classified in `_shared/commercialModel.ts`:

| Purpose | Product | Class | Entry point(s) | Entitlement source |
|---|---|---|---|---|
| `unlock-checkride-prep` | Checkride Prep, one-time (price from `get_checkride_prep_pricing()`; $29 permanent per code comment) | digital_learning | `site/portal-stable.js:835` | `profiles.checkride_prep_unlocked` set by `stripe-webhook` |
| `signup-and-unlock-checkride-prep` | same, guest one-step | digital_learning | `site/portal-login.html`, landing pages | same |
| `unlock-study-pack` | Study Packs (Airspace Mastery $19, lifetime) | digital_learning | `site/portal-stable.js:10233` | `portal_access_purchases` / `has_study_pack_entitlement` |
| `book-mock-oral-v2`, `signup-and-book-mock-oral-v2` | Mock Oral ($129 / $179) | instructor_service | `site/apex-advantage-mock-oral.html`, `portal-stable.js:959` | booking rows. **Out of scope per owner.** |
| `book-private-instruction`, `signup-and-book-private-instruction` | Private Instruction $55/h | instructor_service | `portal-stable.js:1356` | booking rows. **Out of scope.** |
| `pay-invoice` | Flight-school invoices | operations_invoice | `src/pages/Billing.jsx:167` | invoices. Unrelated. |
| `join-membership` | legacy $19/$190 | membership (retired 410) | `portal-stable.js:7727` | none |
| `book-mock-oral`, `ground-school-registration`, `unlock/upgrade-ground-school-pack` and signup variant | retired | retired (410) | none live | stripe-webhook still finishes in-flight sessions |

Prices above are from code comments and must be confirmed against live Stripe/DB (not verified).

## Existing membership billing and lifecycle (verified in code, PR #432)

- One resolver, `_shared/entitlements.ts`: access is the **union** of standalone purchase, legacy/admin grant and membership. Cancel, expiry, refund, dispute remove only the membership source.
- States: none, active, canceling (paid-through), grace (7 days past due), expired, revoked. Renewal tolerance 24 h. Duplicate and stale events are no-ops (unique provider event id, `last_event_at`).
- Dedicated functions `membership` and `membership-stripe-webhook`; reducer persists via `record_membership_event` (v197, **unapplied**). Tests: 97 membership tests passed in PR #432's own report.
- Plan constant: $19.99/month, no provider ids in code. iOS purchase surface is closed (`ios_compliance_pending`).
- Refund and cancellation policy encoded: full refund revokes and cancels at period end; partial refund keeps access; dispute suspends; dispute win restores only dispute revocations. Public-facing refund/cancellation wording is **not** written or published by this work.

## Dashboard / locked-feature surfaces

- The student dashboard is the vanilla `site/portal-stable.js` app; the React `portal/` holds membership routes and admin/operations. Membership routes (`/membership`, `/membership/account`) are gated by `VITE_MEMBERSHIP_ALL_ACCESS_ENABLED`.
- Static marketing pages (`site/*.html`, e.g. `apex-advantage-checkride-binder.html`, `apex-advantage-airspace-mastery.html`) carry direct purchase CTAs. They cannot be flag-gated without a script change and **were not edited** (publishing pricing is prohibited). See blockers.
- APEX-ADV-DASH-002 owns the dashboard redesign. This branch ships a reusable `ProductAccessNotice` and the pure `resolveProductCta` for it to consume; no DASH-002 file was touched.

## Data not verifiable here (owner/operator must supply)

Live Stripe product/price inventory, count of standalone purchasers per product, count of legacy `member_subscriptions` rows (v197 plan assumed 0 at 2026-12-06), live migration history, production env flag values, AI provider spend per feature.
