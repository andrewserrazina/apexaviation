# Checkride Prep: implementation and QA report

Date: 2026-12-22. **Not a release candidate for students.** It is a reviewable, unreleased
build whose content is entirely draft. Nothing was applied or deployed.

## Branches (one per draft PR)

| Branch | Contents | Base |
|---|---|---|
| `claude/checkride-prep-foundation` | schema V195, rules, Edge Function, content contract, validators, docs | `main` |
| `claude/checkride-prep-web` | review screen, admin-only preview, mobile client | foundation |
| `claude/checkride-prep-private` | Private Pilot audit, revisions, additions | foundation |
| `claude/checkride-prep-instrument` | Instrument content and review record | foundation |
| `claude/checkride-prep-commercial` | Commercial ASEL content and review records | foundation |

## Publication note

This repository is public. The owner chose on 2026-12-22 to push these branches anyway, so the
draft content and these notes are publicly readable. Nothing is deployed or visible in the
product. The public `main` branch already contained Private Pilot and Instrument model answers
in SQL seed files before this work.

## Act on first

1. **15 live Private Pilot answers are wrong, outdated or omit something material.** See
   `PRIORITY_REVIEW.md` on the private branch.
2. **`get_daily_question('instrument')` returns hidden content to anonymous callers**
   (`DEPLOYMENT_PLAN.md`, stage 0).
3. **Repository visibility**, if the draft content should not stay public.

## Content delivered (all draft)

| | Private (changes only) | Instrument | Commercial ASEL |
|---|---:|---:|---:|
| Questions | 240 (60 revisions, 180 new) | 168 | 301 |
| Scenarios | 11 | 17 | 18 |
| Oral flows | 5 | 6 | 6 |
| Quick-reference sheets | 0 (7 exist live) | 8 | 8 |
| Binder sections | 8 (missing ones) | 12 | 12 |
| Readiness / study entries | 11 / 11 | 8 / 8 | 10 / 10 |
| Knowledge elements cited | 201/264 by new items | 82/82 | 253/260 |
| Risk elements cited | 240/264 by new items | 88/88 | 250/250 |

"Cited" means an item is tagged with the element. It is not a judgment of depth. The Private
figures exclude the 400 live questions, which carry no element codes. Uncovered Commercial
knowledge elements are archived, seaplane-only or unsupported by the downloaded sources
(hypothermia). Skill elements are largely flight-only and were not targeted.

## Verification run (integrated tree of all five branches)

| Check | Result |
|---|---|
| Portal tests | 2148 passed |
| Mobile tests, typecheck, lint | 854 passed, clean |
| Portal lint and build | pass (pre-existing warnings only) |
| SQL security harness | 383 passed |
| Content validator | 0 errors |
| Load all content into V195 twice | idempotent; 878 draft rows |
| Approve 60 revisions and publish onto the real 400-question bank | 60 updated, 400 questions remain |
| Review and preview screens in Chromium, desktop and phone, mocked backend | no errors or overflow |
| `npm run lab:verify` | did not run: `esbuild` not installed here; no lab files changed |

## Not verified

- No run against a real Supabase project. PGlite stands in for Postgres; RLS and grants were
  tested there with Supabase's default grants simulated.
- The deployed Edge Function starts and rejects callers without a valid login (checked
  2026-12-23). No signed-in request has been run against it.
- No simulated oral has been run against the model (paid API). Prompt quality, grading and
  cost per session are untested.
- iOS app not built or run; it has a client but no screens.
- Source checking was partial. Reviewers checked most numbers and regulations; many handbook
  chapter and AIM citations were matched by topic, not read. Each `review-*.md` states counts.
- The downloaded AIM and Aviation Weather Handbook lag two weather-service changes (CONUS text
  AIRMET retirement; Convective SIGMET validity). Other such lags may exist.
- eCFR notes a pending amendment (November 2026) to 91.401–91.409 and related sections that
  was not read.
- Part 119, 43, 47 and the Chart Users' Guide were not available.

## Known limitations

- The Private Pilot entry in the new preview holds only revisions and additions, not the live
  bank. Decide whether the new experience should import the bank or stay a delta.
- Commerce (Stripe, Apple), student web screens and iOS screens are not built.
- One `content` call returns a whole certificate (about 330–560 KB of JSON); page it before
  release.
- No per-user cap on simulated-oral sessions.
- Readiness is study coverage from self-ratings; it is not validated against outcomes.
- Readiness-v3 and ACS Explorer do not cover the new certificates.
