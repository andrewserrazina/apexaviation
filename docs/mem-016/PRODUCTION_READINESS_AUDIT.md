# APEX-MEM-016 Production Readiness Audit

**Scope:** read-only reconciliation of the MEM-015 entitlement candidate against `main`, Supabase metadata available through the authorized CLI, repository migration/schema artifacts, and the available Stripe account inventory. No deployment, migration, flag change, catalog seed, Stripe transaction/object mutation, webhook replay, or customer-row/PII access was performed.

**Decision:** **NO-GO for production activation.** The local implementation and documentation baseline are internally coherent and the focused authorization tests pass. Production activation remains blocked by unverified deployed fingerprints, remote database ledger/schema/RLS/policy/RPC evidence, live catalog/flag state, and Stripe product/price/webhook configuration evidence. The next authorized action is an owner-approved, read-only production preflight followed by a separate activation decision.

## 1. Identity and baseline

| Item | Evidence | Result |
|---|---|---|
| Repository | `C:/Users/andre/apexaviation` | Verified |
| Baseline | `origin/main` at `22fac0e5a6f602a5b44f51dc173c7fb68a1fe7be` (`feat(membership): enforce MEM-015 premium entitlements`) | Verified |
| PR #463 | Merged to `main` at the same merge SHA, `2026-12-26T02:36:59Z`; head commit before merge `3e103ae3e8bd69c422e4d944c69c294326369ccd` | Verified |
| PR scope | 3 MEM-015 docs, 2 shared modules, `get-study-pack-content`, `mobile-bootstrap`, `mobile-library`, and focused tests | Verified |
| CI for PR #463 | lint/test/build, Cloudflare Pages, and Workers Builds passed; Supabase Preview was **skipping**, not passing | Verified |
| Working branch for this packet | `docs/apex-mem-016-production-readiness-audit` from `origin/main` | Documentation-only |

The deployed Edge Function bundle fingerprints shown by `supabase functions list` cannot be mapped to a source commit from the available metadata. They are recorded as **unverified**, not treated as deployed `22fac0e...`.

## 2. MEM-015 protected Edge Functions and redeploy set

PR #463 changes `_shared/entitlements.ts` and `_shared/premiumAccess.ts`. A shared-module change requires redeploying every entry point that bundles either module, including lifecycle functions that transitively bundle the resolver. The exact source-derived redeploy set is:

1. `ai-cfi-chat`
2. `checkride-prep`
3. `dpe-chat`
4. `get-checkride-binder-content`
5. `get-module-companion-content`
6. `get-portal-access`
7. `get-premium-content`
8. `get-study-pack-content`
9. `membership`
10. `membership-stripe-webhook`
11. `mobile-bootstrap`
12. `mobile-daily-drill`
13. `mobile-dpe`
14. `mobile-dpe-library`
15. `mobile-library`
16. `mobile-practice`
17. `mobile-readiness`
18. `mobile-review-queue`
19. `mobile-training-report`

Directly changed entry points are `get-study-pack-content`, `mobile-bootstrap`, and `mobile-library`. The remaining entries are required because they import `premiumAccess.ts`, `entitlementsLoader.ts`, or the membership billing dependency graph that imports `entitlements.ts`. `get-module-companion-content` is included because it imports the shared access module despite retaining its module-specific contract.

The read-only Supabase function inventory reported `membership`, `membership-stripe-webhook`, and the protected content functions as active, but the inventory's `ezbr_sha256`, version, and timestamps do not establish that any of the 19 functions contain the `22fac0e...` source. **Operator action:** after a separately approved deployment, record each function's post-deploy bundle fingerprint and the provider deployment/build identifier, then reconcile it to the exact source SHA using the normal provider release evidence. Do not enable the flag on name/status alone.

## 3. Contract reconciliation

### 3.1 Required preservation rules

- Historical standalone Checkride Prep and Study Pack ownership remains independent of membership state and catalog configuration.
- Free Systems Lab remains free authenticated learning, with existing RLS ownership; its self-checks do not become readiness or ACS evidence.
- ACS draft, instrument, commercial, and admin-preview surfaces remain unreleased/restricted. No publication or membership eligibility is inferred from listing or metadata.
- Admin preview is not a commercial membership grant.
- Unknown, missing, malformed, excluded, unreleased, unpublished, expired, revoked, cross-account, or database-error states fail closed for membership-derived access.
- New Study Pack versions require their own exact approval; v1 approval does not carry to v2.
- Instructor-delivered services, operational invoices, billing portal behavior, and unrelated standalone purchases remain outside the digital membership entitlement.

### 3.2 v197 / v198 artifact comparison

| Area | v197 repository artifact | v198 repository artifact | Read-only audit result |
|---|---|---|---|
| Migration identity | `portal/supabase-portal-schema-v197-all-access-membership-foundation.sql`; explicitly marked **NOT APPLIED** in repository docs | `supabase/migrations/20261225020000_v198_membership_checkout_reservations.sql`; explicitly marked **NOT APPLIED** | Local artifacts are not remote ledger evidence |
| `member_subscriptions` | Adds `grace_until`, `revoked_at`, `revoked_reason`, `last_event_at`; revoked reason check is `refunded`/`disputed` | Unchanged | Remote columns/constraint remain unverified |
| v197 tables | `membership_events` with provider/event uniqueness and service-role-only access; `capability_catalog` with release/eligibility fields and authenticated read policies | None | Remote existence, columns, constraints, and policy definitions remain unverified |
| v197 RPCs | `member_has_active_membership(uuid)`, `member_can_access_resource(text)`, `record_membership_event(text,text,text,text,timestamptz,text,timestamptz,boolean,timestamptz,timestamptz,text)` | None | Remote signatures, ACLs, security mode, and body/checksum remain unverified |
| v198 table | None | `membership_checkout_reservations`: profile FK, unique `profile_id`, status check (`pending`/`completed`/`failed`), RLS enabled, anon/authenticated table privileges revoked | Remote table, constraint, RLS, and ACL remain unverified |
| v198 RPCs | None | `reserve_membership_checkout(uuid,text,timestamptz,timestamptz)`, `save_membership_checkout(uuid,text,text,text)`, `finish_membership_checkout(uuid,text)`, `fail_membership_checkout(uuid,text,text)`; service-role-only execution in artifact | Remote signatures, ACLs, and presence remain unverified |
| Migration ledger | Repository history records only local intent and prior owner-supplied context | Same | `supabase migration list --linked` was not run because the CLI requires a database password; no password was guessed or requested |

The repository records prior owner-supplied context that v197 was applied and v198 reservation objects were absent, but that context is not current provider evidence. The remote migration ledger, exact checksums, table columns, constraints, RLS state, policies, ACLs, and RPC signatures must be queried read-only by the database owner/operator before activation.

## 4. Supabase provider evidence

The authorized read-only CLI identified project `ApexAdvantage`, ref `wqzfhcjsfzwrimvsudxy`, status `ACTIVE_HEALTHY`, PostgreSQL 17.6.1.127. `supabase functions list` succeeded and returned the active function inventory. No SQL, migration, function invocation, config mutation, or row retrieval was executed.

**Unavailable evidence:** the CLI did not provide a linked migration ledger without a database password, and no approved read-only SQL connection was available in this run. Therefore the following are **unverified**:

- v197/v198 applied versions and checksums;
- all affected table columns, constraints, indexes, and foreign keys;
- RLS enabled state and exact policy expressions;
- RPC signatures, security-definer/invoker mode, `search_path`, and execute ACLs;
- aggregate membership/entitlement/catalog counts;
- exact effective values of `MEMBERSHIP_ALL_ACCESS_ENABLED` and any related release gate;
- deployed function source fingerprints versus `22fac0e...`.

**Operator action:** use a separately authorized read-only role against the named project. Return migration ledger rows, `information_schema`/`pg_catalog` metadata, policy and ACL definitions, routine signatures, and aggregate counts only. Exclude emails, names, auth identifiers, payment details, raw Stripe IDs, content, and entitlement rows.

## 5. Stripe evidence and limits

The connected Stripe inventory exposed one account, **Apex Aviation**, with `livemode=true`. This is sufficient to identify the available account mode, not to prove the catalog or endpoint configuration. The repository's approved configuration records the intended live tuple as Apex Advantage All-Access, USD 19.99/month, with dedicated `membership-stripe-webhook` handling and eight supported lifecycle events:

1. `checkout.session.completed`
2. `invoice.paid`
3. `invoice.payment_failed`
4. `customer.subscription.updated`
5. `customer.subscription.deleted`
6. `charge.refunded`
7. `charge.dispute.created`
8. `charge.dispute.closed`

The live product/price identifiers and webhook endpoint/event list were **not independently read back** in this audit: the connected Stripe MCP operation search returned a provider deprecation error and no direct Stripe CLI is installed. No Stripe objects, transactions, refunds, or webhook deliveries were created, changed, or replayed. Consequently:

- approved live product/price: **repository-recorded, provider-unverified**;
- dedicated webhook endpoint and exact eight-event subscription: **repository-recorded, provider-unverified**;
- signing-secret validity, delivery history, retries, and lifecycle state transitions: **unverified**;
- customer/subscriber inventory and transaction state: **not inspected**.

**Operator action:** a billing owner must perform a read-only live-mode Dashboard/API inspection of the approved product, recurring USD 19.99 price, dedicated webhook endpoint, and exact eight events; record object IDs only if policy permits, never secrets or customer PII. Lifecycle evidence still requires an explicitly approved synthetic/test-mode run or a controlled live pilot; code tests and configuration inspection cannot prove provider delivery.

## 6. Smoke-test matrix

| Case | Expected authorization contract | Safe now | Gate for execution |
|---|---|---:|---|
| Anonymous/free account | 401/403 and no premium payload; Systems Lab free surface remains available under its existing auth/RLS rules | Local synthetic only | Hosted test requires approved synthetic account and no outbound effects |
| Historical standalone purchase | Existing authoritative flag/table/RPC grants only its historical scope, independent of membership flag/catalog | Local synthetic only | Hosted read-only identity-specific test requires owner approval; no customer rows |
| Active membership | Released, member-eligible digital content allowed; exact approved Study Pack version only | Local synthetic only | Hosted synthetic account, verified deployed SHA, flag/config readback, cleanup |
| Canceling / paid-through | Access remains until paid-through end; cancellation does not become a refund/revocation | Local synthetic only | Staging or owner-gated hosted test |
| Expired/canceled | Membership-derived content denied; standalone historical authority may still grant its own scope | Local synthetic only | Staging or owner-gated hosted test |
| Revoked/refunded/disputed | Membership source denied; refund remains revoked; dispute-won restoration rules follow the reducer; standalone ownership is not silently revoked | Local synthetic only | Staging or owner-gated lifecycle test; never replay production webhooks |
| Versioned Study Pack | Historical entitlement is pack-specific; member access requires exact `study_pack:<pack_id>:version:<published_version>` approval and published version status | Local synthetic only | Owner-approved staging/hosted synthetic fixture; catalog seed is not authorized here |
| Cross-account/profile spoof | Deny; server uses verified auth identity and auth.uid-bound RPC/RLS, not client profile/version claims | Local synthetic only | Hosted synthetic two-account test only with owner approval and no PII |
| Systems Lab | Free authenticated learning remains available; attempts remain own-row scoped and excluded from ACS/readiness evidence | Local code/RLS review | Hosted test is optional and owner-gated |
| ACS draft/instrument/commercial | Deny member access; explicit admin preview only where existing policy permits | Local contract review | Owner/content release approval required; no activation test may publish it |

No production smoke test is safe now. Local tests prove application contracts; they do not prove hosted deployment, provider configuration, or production data state.

## 7. GO / NO-GO matrix

| Gate | Status | Evidence / blocker |
|---|---|---|
| Main SHA and merged PR #463 | **GO** | `22fac0e...`; PR #463 merged |
| Focused MEM-015 authorization tests | **GO** | 21/21 passed |
| Portal lint | **GO with warnings** | Exit 0; pre-existing warnings reported by oxlint |
| Portal build | **GO** | Exit 0 |
| Full portal suite | **NO-GO / investigate** | 2 files failed, 5 tests failed, 99 files/2,490 tests passed; failures were PGlite timeout/parallel isolation errors in invoice snapshot tests and are outside MEM-015 but require serial reproduction before a release claim |
| Diff whitespace | **GO** | `git diff --check` passed before documentation edits |
| Deployed commit/fingerprints | **NO-GO** | Provider bundle hashes are not reconciled to source SHA |
| Supabase v197/v198 ledger/schema/RLS/RPC readback | **NO-GO** | No approved passwordless read-only SQL path; evidence unavailable |
| Effective flags | **NO-GO** | Safe names/values not read back |
| Live catalog state | **NO-GO** | No catalog rows inspected; no seed authorized |
| Stripe live product/price | **NO-GO** | Account mode verified; product/price not independently read |
| Dedicated webhook/eight events | **NO-GO** | Repository contract only; live endpoint not independently read |
| Recovery/rollback | **NO-GO** | Existing docs retain unverified recovery/PITR and no activation authorization |
| Historical/free/ACS preservation | **GO as code contract; hosted unverified** | Repository and focused tests preserve the boundaries |
| Production activation | **NO-GO** | Multiple mandatory provider/hosted gates unverified |

## 8. Next authorized action

1. Keep `MEMBERSHIP_ALL_ACCESS_ENABLED` and any commercial activation gate disabled.
2. Obtain owner approval naming the read-only Supabase operator and billing owner; query only metadata, ledgers, policies, RPC signatures, flags by safe name/effective boolean, and aggregate counts.
3. Independently inspect the live Stripe product/price and dedicated webhook/event list in live mode without mutations; record only redacted evidence.
4. Reconcile every deployed function in the 19-function set to `22fac0e...` or redeploy only through the approved Git/provider path.
5. Re-run the focused suite and reproduce the two full-suite PGlite failure families serially before any release decision.
6. Produce a separate owner-approved activation packet with recovery/rollback, synthetic smoke-test data and cleanup, final deployed fingerprints, and explicit GO/NO-GO signoff.

This document is an audit artifact, not deployment authorization.