# APEX-MEM-014 Phase 1: proposed All-Access feature matrix

**Proposal for owner decision. Nothing here changes the live `capability_catalog` (ships empty in v197) or publishes a claim.** Marketing may list a feature only when its row says *Include* and its release date is set in the catalog.

Legend. Readiness: verified in code / **not verified**. Cost risk: recurring variable cost per use.

| Feature | Evidence of readiness | Server access control today | Recurring cost | Recommendation |
|---|---|---|---|---|
| Checkride Prep, Private (ASEL) | Released; fixture catalog entry `checkride:private_airplane` | `checkride-prep` function (`decideAccess`, not yet on resolver) + `checkride_prep_unlocked` | Low (static content) | **Include**, once `checkride-prep` is moved to the resolver (MEM-001 deferred item 3). Legacy owners keep it independently. |
| Checkride Prep, Instrument / Commercial | ACS content exists, unreleased | none released | Low | **Exclude until released** (catalog `released_at` null). Never advertise. |
| DPE Question Bank | `mobile-dpe-library`, `get-premium-content`, capability `full_private_question_bank` | `hasPremiumAccess` / `requireCapability` | Low | **Include** (bundled with Checkride Prep capabilities). |
| Readiness Analytics | capability `advanced_analytics`; `mobile-readiness` | `requireCapability` | Low (SQL) | **Include**, same bundle. |
| Daily Tracker / Planner (daily drill) | `mobile-daily-drill`; `daily_dispatch` is a FREE capability | free tier | Low | **Keep free**; membership adds nothing to claim. |
| Scenario Center | scenarios tab in Checkride Prep UI | via Checkride Prep access | Low | **Include** with Checkride Prep. No separate product found. |
| Systems Lab | `docs/SYSTEMS_LAB.md`: foundational labs free for every authenticated user, static public files, **not secure paid gating** | none (static) | None | **Do not market as a member benefit.** Free today; paid gating would need server-side delivery. Packaging PRs #444/#449 pending. |
| ACS Integrated Mastery | PR #434, V196 unapplied, admin preview only | none for students | Low | **Exclude** until released and reviewed (CFI packet pending). |
| Ask a CFI / "Ask Andrew" (`ai-cfi-chat`) | Exists; member-only capability `ask_andrew`; `max_tokens: 700` | `requireCapability` | **High, unbounded**: no per-member rate or spend cap found in the function | **Hold.** Include only after a per-member daily/monthly cap and spend alert are built and approved. |
| AI Oral Exam Practice (`dpe-chat`, `mobile-dpe`) | Exists, gated by Checkride Prep capability | `hasPremiumAccess` | **High**: model call per turn; abuse handling for provider errors only | **Hold** under the same cap requirement. Do not say "unlimited". |
| Live ground school / replay library / community | capability keys only; Group Ground School discontinued Oct 2026 | n/a | Staff time | **Exclude.** No shipped product to deliver. |
| Mock Oral, Private Instruction, other scheduled services | live bookings | booking rows | Instructor time | **Not part of membership.** Unchanged. |

## Rules the matrix implies

1. "Unlimited" must not appear next to any AI feature until caps exist; the existing capability name `ai_cfi_unlimited` is an internal key, not a claim.
2. A feature is member-included only via a `capability_catalog` row with `member_eligible = true` and `released_at` set (server side). Marketing mirrors the catalog, never the reverse.
3. A standalone owner of any included product keeps it regardless of membership state (resolver union).
