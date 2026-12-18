# Apex Advantage Mobile — Release Baseline

**Date:** 2026-12-09
**Branch this baseline was captured on:** `claude/mob02-mobile-ci-baseline`, created from `main`
**Status:** Automated regression baseline only. **Not an App Store release approval.**

## Verified facts

| Item | Value |
|---|---|
| Repository commit (`main` at capture time) | `2e4a75058355ed874c3e8af6326c034635e84a83` |
| App version (`app.json` / `package.json`) | `0.1.0` |
| Expo SDK | `~57.0.30` |
| iOS bundle identifier | `com.apexaviationtx.advantage` |
| iOS deployment target | `16.4` |
| Node.js | `v22.23.5` |
| npm | `10.9.9` |
| Dependency install | `npm ci` against the committed `package-lock.json` — 1073 packages, **44.5s** |
| Typecheck (`npm run typecheck` → `tsc --noEmit`) | **Pass**, 0 errors, 3.5s |
| Jest regression suite (`npm test`) | **72 of 72 test suites passed, 826 of 826 individual tests passed, 0 failed** — 11.6s test execution, 12.1s total |

This baseline was captured directly against current `main` — not assumed from prior MOB01 findings,
which only inventoried the suite's existence (72 files) without executing it.

## Known limitations (not corrected — do not weaken assertions to silence)

- A handful of tests (e.g. `CheckEmailScreen.test.tsx`) emit non-fatal React Testing Library
  `act(...)` warnings to the console during the run. These are test-hygiene noise from
  state updates outside an explicit `act()` wrapper — **they do not fail any assertion and the
  suite's own reported result is 826/826 passed.** Not modified here, per the instruction not to
  weaken or suppress test behavior; flagged for a future, separately-scoped cleanup.
- `npm ci` reports 42 pre-existing dependency vulnerabilities (32 moderate, 8 high, 2 critical) via
  `npm audit`. These exist in the dependency tree as committed in `package-lock.json` and were not
  introduced by this work. Not remediated here — out of scope for a CI-baseline task and requires its
  own review (upgrade path, breaking-change risk) before any action.
- No prior CI run of this suite exists to compare against (`DB01`/`MOB01` confirmed no mobile GitHub
  Actions workflow previously existed). This document is the first automated, reproducible record.

## Outstanding verification not performed in this pass

- **Physical-device testing** (iOS/Android hardware) — not performed. This baseline is Jest/`tsc`
  only, run in a Linux CI-equivalent environment with no native simulator or device.
- **App Store Connect / TestFlight submission readiness** — not assessed. No build was produced (EAS
  builds explicitly out of scope for this task).
- **In-app purchase flow against a live StoreKit sandbox** — `useCheckridePrepPurchase` is covered by
  unit/hook tests only; no live Apple sandbox transaction was exercised.
- **Manual QA / exploratory testing** — not performed; this is an automated-suite baseline only.

## CI now in place

`.github/workflows/mobile-ci.yml` runs `npm ci`, `npm run typecheck`, and `npm test -- --ci` on every
push/PR touching `mobile-expo/**` or `shared/**`, and supports manual `workflow_dispatch`. See the
accompanying PR for the first automated run's result.

**This document records a green automated baseline. It is not an App Store release sign-off, and
should not be represented as one without the outstanding verifications above.**
