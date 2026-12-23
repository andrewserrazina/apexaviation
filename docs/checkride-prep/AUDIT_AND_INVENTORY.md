# Checkride Prep: existing system audit and content inventory

Date: 2026-12-22. Production reads were read-only; no production data or schema was changed.

## Content in production

| Exam type | Category | Questions | Scenario questions |
|---|---|---:|---:|
| private_pilot | eligibility | 28 | 7 |
| private_pilot | airworthiness | 28 | 6 |
| private_pilot | privileges | 38 | 11 |
| private_pilot | airspace | 38 | 10 |
| private_pilot | weather | 38 | 13 |
| private_pilot | performance | 28 | 6 |
| private_pilot | aeromedical | 24 | 7 |
| private_pilot | crosscountry | 41 | 18 |
| private_pilot | emergency | 24 | 22 |
| private_pilot | aircraft-systems | 33 | 16 |
| private_pilot | adm | 40 | 21 |
| private_pilot | aerodynamics | 24 | 9 |
| private_pilot | airport-operations | 16 | 12 |
| instrument (hidden) | 8 categories of 8 | 64 | 8 |

Totals: 400 Private Pilot, 64 Instrument, no Commercial.

Other: 7 Private Pilot quick-reference sheets and 1 Instrument appendix; 2 lessons per exam
type; 27 binder content rows (Private Pilot only); ACS taxonomy loaded for FAA-S-ACS-6C only
(61 tasks); 440 question-to-task mappings. At the time of audit: 31 profiles with Checkride
Prep unlocked, 24 purchase rows, 2 Apple IAP transactions, 27 AI oral sessions.

Every question has a model answer, common mistakes, evaluation note, real-world note and ACS
reference text. No exact duplicate stems; near-duplicates `asp-3`/`asp-4`,
`emerg-9`/`emerg-10`, `perf-5`/`perf-6`. ACS references are inconsistent: many are free text
without element codes.

## Reuse, enhance, build

| Component | Where | Today | Decision |
|---|---|---|---|
| Question/category tables | `dpe_questions`, `dpe_categories` | `exam_type` column; no status or versions | Keep for current Private Pilot. New content goes in versioned `checkride_content_items` |
| ACS taxonomy | `acs_versions`, `acs_tasks`, `content_acs_mappings` | Private Pilot only | Keep. New products carry element codes validated against parsed ACS files |
| AI oral examiner | `dpe-chat`, `mobile-dpe`, `_shared/dpeChatCore.ts` | Prompt hard-codes Private Pilot | Reuse the model call, parsing and error handling; new certificate-scoped prompt |
| Scenarios | `is_scenario` questions | Single question/answer | New multi-decision scenario shape |
| ACS Explorer, readiness | `readiness` v3, `task_evidence` | Private Pilot | Unchanged. New products get a simpler study-coverage indicator; unification is follow-up work |
| Binder | `checkride_binder_*` | Private Pilot, section ids not certificate-scoped | New certificate-scoped entry table; existing untouched |
| Admin authoring | `portal/src/pages/DpeContent.jsx` | Edits live rows directly | New review screen with draft/review/approved |
| Web student portal | `site/portal-stable.js` | Private Pilot | Unchanged |
| iOS app | `mobile-expo` + `mobile-*` functions | Private Pilot hard-coded | Unchanged; typed client added for later screens |
| Entitlements | `profiles.checkride_prep_unlocked`, any `portal_access_purchases` row; Stripe webhook; Apple IAP | One product | Unchanged for Private Pilot; new `checkride_entitlements` for new products |
| Landing pages, analytics | `site/*.html`, `analytics-events.js` | Private Pilot | Unchanged; nothing about new products is public |

## Findings that need owner attention

1. **Unreleased instrument content is reachable today.** `get_daily_question(p_exam_type)` is
   `SECURITY DEFINER`, executable by `anon`, and accepts `'instrument'`; it returns one question
   with its model answer (a different one by day of year). Fixed in production on
   2026-12-22 (migration `20261222205446`), also included in V195.
2. **Any `portal_access_purchases` row unlocks Private Pilot.** New products must never write
   there, or buying them would silently grant Private Pilot.
3. **Admin edits to the live question bank are immediately student-visible** and unversioned.
4. **The existing AI oral calls a paid API**; new certificate orals use the same one and so add
   cost per session once released.
5. `dpe-chat` and `mobile-dpe` tell the model it is a Designated Pilot Examiner. The new prompt
   says it is a simulated examiner for practice. Consider the same wording for the existing one.
