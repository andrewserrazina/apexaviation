# Test and Verification Report

## Baseline (before any Project Takeoff change)

Branch `claude/project-takeoff`, created from `origin/main` @ `e01a337`.

```
Test Files  49 passed (49)
     Tests  1495 passed (1495)
```

Full `portal` vitest suite, run before any edit on this branch.

## After the one implemented change (ANALYTICS-01, commit `8639e2c`)

```
Test Files  49 passed (49)
     Tests  1495 passed (1495)
```

No regression — expected, since the change is static-site HTML/JS only (`site/`) and the portal test suite (`portal/`) covers the React app and Edge Functions, which were untouched.

## Manual verification performed

- Playwright: loaded 4 of the 12 newly-instrumented pages (`about.html`, `service-areas.html`, `flight-training-hutto.html`, `contact.html`) with console/page-error listeners attached. **Zero errors.**
- Live-database query confirming the exact "164 unclassified" root cause before attempting any fix (not just code-level reasoning — see `CURRENT_STATE_AUDIT.md` §3).
- Live-database query cross-checking every point-in-time figure in the directive's §4/§5 tables against the current database — see `CURRENT_STATE_AUDIT.md` §1, all matched.

## Existing relevant test coverage (not added to in this pass)

| Area | File | Covers |
|---|---|---|
| Waitlist capture | `portal/test/captureWaitlistLead.test.js` | Only the two pure helper functions (`classifyLocationSegment`, `buildNotes`); **not** the HTTP handler, dedup query, or insert path |
| Lifecycle email | `portal/test/emailLifecycle.test.js` | Existing campaigns' send/dedup/opt-out logic |
| Referral nudge | `portal/test/sendReferralNudge.test.js` | Existing referral-nudge logic |
| Scheduling/booking | — | **No test file found.** |
| Consultation flow | — | **Doesn't exist yet**, so no test exists. |

## Gaps the directive's §8 testing requirements call for, not yet covered

Per directive §8, the following are required at minimum but are **not yet built** (consistent with "do not implement every proposed feature" — these apply once the corresponding feature from `EXECUTION_BACKLOG.md` is actually implemented, not before):

- Successful/invalid/duplicate waitlist submissions — partially covered (dedup logic exists server-side and is simple SQL, but untested; helper functions are tested, the handler is not)
- Backend submission failures — not tested
- CRM persistence / attribution persistence — not tested
- Consultation booking/rescheduling/cancellation — N/A, feature doesn't exist yet
- Timezone handling — the underlying mechanism (`mock_oral_availability` pattern) has no dedicated test found, though it's used in production today for Mock Oral bookings
- RLS enforcement on any new tables — N/A until LEADS-05/CRM-01/SCHED-01 migrations are written
- Existing Apex Advantage registration / readiness assessment / checkout / mock oral / private instruction flows — **not re-run in this pass**; the full vitest suite (1495 tests) is the existing regression net for these and passed unchanged

## Recommendation

Before implementing any `needs-approval` item in `EXECUTION_BACKLOG.md`, add the specific missing test coverage listed above for that item as part of the same change — do not defer test-writing to a later pass, per directive §8's "all existing regression tests must continue to pass" plus the explicit minimum test list.
