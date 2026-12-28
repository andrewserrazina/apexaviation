# Final launch report

As of 2026-12-28. **Verdict: not ready to launch.** The repository changes are ready for review; production is blocked. No production launch is claimed.

## Delivered

- Public pages converted to membership-first copy and CTAs (implemented-awaiting-deployment).
- UTM handoff extended to portal and membership links; `membership_cta_clicked` added to the client event allowlist.
- `portal-login.html` shows the standalone instant-access box only for `dest=checkride-prep`.
- MEM-037–042 audits and MEM-040/041 drafts (unpublished).

## Test evidence (local, Windows)

| Check | Result |
|---|---|
| Portal `npm test` | 2517 / 2517 passed (103 files) |
| Portal `npm run lint` | Completed; warnings only |
| Portal `npm run build` | Passed |
| Root membership and training-cost tests | 38 / 38 passed |
| Root static-site `npm run build` | Passed |
| Systems Lab tests | 119 / 119 passed |
| Root `node --test test/*.test.mjs` | 39 passed, 3 failed (below) |

The three root failures involve files this branch does not change:

- `portal-local-supabase-sdk`: vendor bundle hash differs because of CRLF line endings in the Windows checkout. The committed file hashes to the expected value.
- `v119_validateAcsTaskId` and `mobile_push_token_validatePreferencesUpdate`: import compiled output that `test/run_security_regression_tests.sh` generates with a local Postgres. **Unverified.**

## Not verified

Browser and visual acceptance; screenshots; anything in production (deployed functions, migrations, flags, subscriptions, events, cron); external analytics consoles.

## Measurement gap

`dpe-questions`, `radio-calls`, `spin-awareness` and `weight-balance` do not load `analytics-events.js`, so their CTA clicks carry UTMs but are not recorded as `membership_cta_clicked`.

## Unresolved blockers

The dedicated production webhook endpoint responded with HTTP 400 `Bad signature` to unsigned GET and `{}` POST probes on 2026-12-28. This verifies endpoint reachability only; it does not verify a valid Stripe signature, event fulfillment, idempotency, or entitlement creation.

See [PROGRAM_STATUS.md](PROGRAM_STATUS.md#current-blockers).
