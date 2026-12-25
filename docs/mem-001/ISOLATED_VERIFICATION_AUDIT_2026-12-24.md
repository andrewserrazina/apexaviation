# APEX-MEM-001 isolated non-production verification audit

**Run date:** 2026-12-24  
**Branch:** `audit/mem-001-isolated-verification-20261224`  
**Source SHA:** `1ec8283af6b63c34d7bd3c3f6b2eecd78769de28`  
**Scope:** local fixtures and source-only checks; no deployment, migration, hosted invocation, billing object, entitlement mutation, or production access.

## Target and runtime inventory

| Item | Result | Evidence |
|---|---|---|
| Repository checkout | PASS | `C:/Users/andre/apexaviation-mem-001-parent`; clean before audit; source SHA above |
| Local Node/npm | PASS | `node --version` = `v26.13.1`; `npm --version` = `11.20.0` |
| Local Supabase CLI | AVAILABLE, not used for hosted operations | `supabase --version` = `2.109.0` |
| Deno runtime | BLOCKED | `deno --version` returned `deno: command not found` |
| PostgreSQL client | BLOCKED | `psql --version` returned `psql: command not found` |
| Docker | BLOCKED | `docker --version` returned `docker: command not found` |
| Approved isolated hosted target | BLOCKED | Existing documentation identifies project `wqzfhcjsfzwrimvsudxy` as `ACTIVE_HEALTHY` but does not establish it as an approved isolated target; it is treated as non-approved and was not accessed in this audit. |
| Stripe test-mode target/credential | UNVERIFIED / waived residual risk | Owner waiver remains recorded; no test key was supplied or used; no Stripe objects were created/read/written. |

Dependencies were restored from the committed lockfile with:

```text
cd C:/Users/andre/apexaviation-mem-001-parent/portal
npm ci --no-audit --no-fund
RESULT: added 117 packages in 27s
```

## Gate matrix

| Gate | Status | Evidence / limitation |
|---|---|---|
| Deno functions / deployed Edge Functions | BLOCKED | No Deno runtime; no approved isolated hosted target; no deploy or invocation. TypeScript functions were included in portal lint only. |
| RLS / PGlite fixtures | PASS (local); UNVERIFIED (hosted RLS) | `allAccessMembership.pglite.test.js` ran in the focused seven-file fixture set; hosted role/policy behavior was not exercised. |
| Checkout contract | PASS (local); UNVERIFIED (provider/hosted Checkout) | Focused membership billing and entitlement tests passed; no Stripe test-mode lifecycle and no hosted Checkout completion. |
| Webhook processing | PASS (local); UNVERIFIED (hosted/provider delivery) | Focused billing, retry, reducer, duplicate/stale delivery fixture coverage passed; no deployed webhook invocation or Stripe delivery. |
| Server-authoritative entitlements | PASS (local); UNVERIFIED (hosted function/RLS boundary) | Entitlement, loader, binder-gating, PGlite and reconciliation fixtures passed; no hosted access checks. |
| Security regression script | BLOCKED | `bash test/run_security_regression_tests.sh` stopped while rebuilding the database because `sudo` and `psql` are unavailable. No claim of a completed SQL security run. |
| Portal lint | PASS with pre-existing warnings | `npm run lint` exit 0; warnings only, including unused variables and no-thenable warnings. |
| Portal build | PASS | `npm run build` exit 0; Vite transformed 467 modules and produced `dist/`. |
| Full portal suite | BLOCKED / known baseline failure | `npm test -- --run`: 2,261 passed, 1 failed across 95 files. The failure is the known CRLF-sensitive `centralTexasConversionSprint.test.js:84` assertion; no membership test failed. |

## Exact verification commands and results

### Focused local acceptance and endpoint contracts

```text
cd C:/Users/andre/apexaviation-mem-001-parent/portal
npm test -- --run test/membershipBilling.test.js test/allAccessEntitlements.test.js test/allAccessMembership.pglite.test.js test/entitlementsLoader.test.js test/checkrideBinderGating.test.js test/membershipReconciliation.test.js test/membershipSchedulerManifest.test.js

RESULT: Test Files 7 passed (7); Tests 97 passed (97); exit 0.
```

This is local synthetic/PGlite evidence for checkout state transitions, webhook/retry/reducer behavior, RLS-backed fixture behavior, resolver boundaries, standalone entitlement preservation, and default-off reconciliation controls. It is not hosted or provider evidence.

```text
cd C:/Users/andre/apexaviation-mem-001-parent/portal
npm run lint
RESULT: exit 0; warnings only; no lint errors.

npm run build
RESULT: exit 0; Vite build completed successfully.

cd C:/Users/andre/apexaviation-mem-001-parent
git diff --check
RESULT: exit 0; no whitespace errors.
```

### Full suite

```text
cd C:/Users/andre/apexaviation-mem-001-parent/portal
npm test -- --run
RESULT: Test Files 1 failed | 94 passed (95); Tests 1 failed | 2261 passed (2262); exit 1.
FAILURE: test/centralTexasConversionSprint.test.js:84 expects the v194 SQL text to contain `does not\n-- rewrite existing lead rows`; the observed failure is the documented CRLF-sensitive baseline outside the membership scope.
```

### Security checks

```text
cd C:/Users/andre/apexaviation-mem-001-parent
bash test/run_security_regression_tests.sh
RESULT: exit 1; `sudo: command not found`; harness schema failed before SQL security assertions could run.
```

## Explicit non-actions

- No production project, production data, production credentials, migration, deployment, hosted function call, flag activation, billing activation, customer/Stripe object, or entitlement mutation was performed.
- The owner-waived Stripe test-mode gate is retained as residual risk, not represented as passed provider validation.
- Hosted Deno, Supabase RLS, deployed checkout, deployed webhook, and hosted server-authoritative entitlement behavior remain unverified.
