# APEX-MEM-001 Phase 2 — Student Experience and Test-Mode Integration

Continue on existing worktree and branch `feature/apex-mem-001-all-access`, PR #432. Do not create a new branch unless a genuine technical dependency requires it.

Owner approval: isolated implementation, integration, testing, development commits/pushes, draft PR changes and internal docs. Still prohibited: production migrations, merge, deployment, live Stripe objects/prices, real charges, production entitlement changes, Apple subscription activation, publication or external communications.

## Existing foundation
Commit `aeb3b0f` is the accepted foundation. Preserve `MEMBERSHIP_ALL_ACCESS_ENABLED` default-off behavior. Keep v197 SQL not applied and outside automatic migration directories. APEX-ACS-002 is active in another worktree; do not edit ACS files, its worktree, or introduce conflicting migrations. Local evidence shows ACS work has v196 schema files; v197 remains the next proposed identifier but re-check before any migration use.

## Work now
Implement a review-ready, responsive student membership experience using existing Apex Advantage student-app design standards, with all new membership UI and live purchase paths gated off unless `MEMBERSHIP_ALL_ACCESS_ENABLED === true`.

Required UI, preferably in the existing student-facing app/site rather than staff portal:
- public membership landing route, initially gated;
- $19.99/month presentation, no annual/trial/tier claims;
- standalone-vs-membership comparison;
- included resource library from a catalog, showing only released + member-eligible resources as available;
- member dashboard with status, paid-through/renewal information, next action, progress/library summary;
- upgrade prompt for non-members;
- subscription checkout pathway using a backend-created session only; never trust redirect for access;
- billing management link/session;
- cancellation flow and expired/past-due/payment-recovery states;
- preserve standalone purchase ownership in all states.

Use a narrow, testable membership API/client contract. If existing backend endpoints are insufficient, add a default-off fixture-backed adapter and explicit TODO/deferred integration points rather than inventing a live endpoint. Do not alter ACS or standalone checkout behavior. Do not show future Instrument, Commercial, ACS Mastery or other unreleased resources unless catalog state says released and eligible.

## Stripe
Stripe connector is currently unavailable/expired in Hermes. Do not reconnect or type credentials. Implement secure test-mode integration interfaces and isolated fixtures using existing hardened infrastructure. No real credentials or provider objects. If existing repository test-mode configuration is discoverable and clearly safe, use it only in local/test fixtures. Otherwise document exact blocker: Stripe test account/connector authorization and test price/product IDs are required for an end-to-end provider run.

Lifecycle fixture coverage must include activation, renewal, failure/grace, recovery, cancel-at-period-end, paid-through access, expiry, reactivation, refund, dispute, duplicate and out-of-order events. Access must be derived from trusted backend resolver state; checkout redirects and client flags cannot grant access.

## Verification
Inspect current app routes/components/design tokens before editing. Run focused membership tests, relevant existing student-app tests, portal lint/build, and any mobile typecheck/tests if mobile files change. Capture desktop and narrow/mobile screenshots of the gated landing, comparison, dashboard, and expired/past-due states if UI is implemented. Do not use production data or PII.

Review the diff for migration conflicts and direct entitlement bypasses. Commit and push substantive changes. Update draft PR #432 body or add a concise internal note with exact files, tests, screenshots, Stripe limitation, migration compatibility, and deferred owner gates. Do not merge or deploy.
