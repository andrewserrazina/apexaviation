# AA-UX-001: Phased implementation roadmap

Part of #399. Each phase is its own issue and PR(s), needs owner approval before starting, and ships
behind a flag where it changes what students see. Estimates are engineering days for one engineer,
including tests; they are **[H]** until each phase is scoped.

## Invariants (every phase)

- No change to prices, entitlements, checkout, IAP verification, RLS policies or readiness scoring.
- Every existing URL keeps working: portal hashes, `portal-login.html?dest=` values, public/SEO pages,
  `/systems-lab/*`, Expo routes and deep links (`apexadvantage://`).
- Systems Lab self-checks never become readiness evidence (`labEvidenceIsolation.test.js` stays green).
  Systems Lab Diagnose release gates and SL-001 (#397/#398) are not touched by this roadmap.
- `AGENTS.md` definition of done: lint, build, tests, no TypeScript errors, responsive, accessible,
  existing design system and branding only.

## Phase 0: Instrument and baseline (≈ 3–4 days)

| Item | Finding | Est. |
|---|---|---|
| `portal_section_viewed` (web) + allowlist + dictionary | F13 | 0.5 |
| Native `app_screen_viewed`, `paywall_viewed` to `analytics_events` | F12 | 1 |
| Server-side `practice_session_completed`, `daily_drill_completed`, `iap_purchase_verified` in existing edge functions / RPCs | F12 | 1.5 |
| Run baseline queries B1–B5, paste aggregates into #399 | — | owner |

Dependencies: owner OK on native first-party analytics and privacy label [D]. Risk: event spam → each event
once per session/state, documented expected frequency. Rollback: remove from allowlist; inserts are
best-effort and never block UI. **Acceptance:** two weeks of data; dictionary updated; no new client
conversion events.

## Phase 1: Quick wins (≈ 4–6 days)

| Item | Finding | Est. |
|---|---|---|
| Weak areas use evidence snapshot first, labelled | F3 | 0.5 |
| Free training plan: only doable tasks + one labelled upgrade card | F5 | 1 |
| Native "Continue Studying" → next action, report stays in Profile/Progress | F10 | 0.5 |
| Accessibility fixes in nav markup (`aria-hidden`, locked labels, heading order) | F17 | 1 |
| Systems Lab header "Back to Learn" link | F14 | 0.5 |
| Glossary applied to labels only, after owner picks names | F7 | 1 |

Risks: copy changes touch tested strings → update tests. Rollback: revert PR (no data). **Acceptance:** no
free-member plan task opens a paywall except the upgrade card; weak area on Home equals weakest category
in Training Plan for a fixture member; axe/Lighthouse a11y no new violations.

## Phase 2: Navigation consolidation (≈ 6–9 days)

| Item | Finding | Est. |
|---|---|---|
| Web sidebar regrouped: Home, Learn, Practice, Progress, Book, Account; pinned "Continue" | F4, F15 | 3 |
| Locked-section preview (if approved) using only free/public sample content | F6 | 2 |
| Native five tabs: Home · Learn · Practice · Progress · Account (routes unchanged) | §3.1 IA | 2–3 |
| Tree test with 5 students before build (owner-run or remote) | — | 1 |

Dependencies: Phase 0 baseline; owner decisions on names and previews. Risks: muscle memory; bookmarks →
all hashes kept, old groups' items still reachable; native deep links → route paths unchanged.
Migration: flag `nav_v2` (web: query param + profile flag; native: remote config in `mobile-bootstrap`).
Rollback: flag off. **Acceptance:** every pre-existing hash and Expo route opens the same content
(automated route test); `portal_section_viewed` shows no rise in dead-end rate; tab bar passes at 200 % text.

## Phase 3: Home and the next-action resolver (≈ 8–12 days)

| Item | Finding | Est. |
|---|---|---|
| Pure `resolveNextAction(inputs)` with rules R1–R11, unit-tested table (web module, native port or server) | F1 | 3 |
| Web Home reorder: next action, Today, Readiness, Countdown; rest collapsed under "More" | F2 | 2 |
| Native Home uses the same rules | F1 | 2 |
| "Why this?" explanation; honest readiness copy (owner-approved text) | §4.3 IA | 1 |
| Home-critical data loads first | F16 | 2 |
| Experiment X1/X2 | — | 1 |

Dependencies: Phase 0 events. Risk: a rule recommending gated content to a free member → resolver tests
assert free members only receive free actions; gates still enforced server-side. Rollback: flag
`home_v2` off restores the current cards (no data change). **Acceptance:** for a fixture matrix (free/paid ×
new/returning × class imminent × due reviews × lab done) each produces exactly one action and a reason;
Home LCP not worse than baseline; next-action completion measured.

## Phase 4: Pathway integration (≈ 6–8 days)

| Item | Finding | Est. |
|---|---|---|
| "Study this" strip on weak areas/tasks (lesson · lab · practise 5 · scenarios) via `content_acs_mappings` | F8 | 3 |
| Lesson footer and lab completion links to mapped practice | F8 | 2 |
| Lab → ACS map as reviewed content data in the lab package (instructor review) | F8 | 1 + review |
| Practice summary shows readiness category change from the snapshot | F8 | 1 |

Dependencies: instructor/owner review of the lab map (content is not ours to invent, per `AGENTS.md`).
Risk: lab results confused with evidence → copy says "self-check", tests assert isolation. Rollback: flag.
**Acceptance:** from any weak task the student reaches a mapped practice set in ≤ 2 taps; no new rows in
`content_acs_mappings` or `task_evidence` originate from labs.

## Phase 5: Native parity (≈ 8–15 days, scope by decision)

| Item | Finding | Est. |
|---|---|---|
| Today's Drill on web (same `mobile-daily-drill` contract) | F9 | 3 |
| O-360 engine lab in native (after SL release gates allow) | §2.4 | 3–5 |
| Web → app banner in Account; native link out to web booking (if App Store review allows) | F11 | 1 |
| Missions / Binder on native, or explicitly "web only" labels | §2.4 | 2–6 [D] |

Rollback: per-feature flags. **Acceptance:** feature matrix in the audit §2.4 updated with no unexplained gaps.

## Summary

| Phase | Days [H] | Depends on | Owner decisions |
|---|---|---|---|
| 0 Instrument | 3–4 | — | native analytics, baseline access |
| 1 Quick wins | 4–6 | 0 (soft) | glossary names |
| 2 Navigation | 6–9 | 0 | previews, names, tree test |
| 3 Home resolver | 8–12 | 0, 2 | readiness copy |
| 4 Pathways | 6–8 | 3 | lab ACS map review |
| 5 Parity | 8–15 | 2, SL gates | which features go native |

Total ≈ 35–54 engineering days, deliverable incrementally; each phase is independently valuable and reversible.
