# Platform defect register — completion sprint release audit

**Audit basis:** detached worktree `df94aeb` (origin/main), read-only source review on 2026-12-24. No source, migration, deploy, feature-flag, billing, entitlement, or production state was changed. This register is evidence from the repository and remote PR metadata; it is not hosted, signed-in, or physical-device verification.

## Release disposition

**Do not sign off the release as-is.** The current mainline has three release blockers for measurement/access integrity. PRs #403, #412, #432, and #433 remain separate, open work; #412 and #433 explicitly remain unreleased/draft, and membership is default-off/not applied.

## Findings

### BLOCKER-01 — `registration_completed` is emitted before payment/server fulfillment

- **Classification:** Release blocker (analytics correctness; not an entitlement bypass).
- **Evidence:** `site/portal-login.html:753-775` invokes `create-checkout-session`, then emits `registration_completed` and `checkout_started` before redirecting to Stripe. The Ground School instant-access path does the same at `:804-821`. The server webhook is the payment-confirmed path (`portal/supabase/functions/stripe-webhook/index.ts:1365-1412`, including the comment that `checkout_recovered` fires only after Stripe confirms the charge).
- **Impact:** A visitor who abandons or fails payment is counted as a completed registration. The event also has no `profile_id` on either instant-access path, making it unsuitable as a server-confirmed account-registration fact. Keep free-account registration separate from paid checkout intent; emit paid completion only from the verified webhook/payment path (or rename the client event to an intent signal).
- **Required gate:** Reconcile the event contract and dashboard definitions before relying on registration funnel totals. Do not infer payment completion from the browser redirect.

### BLOCKER-02 — Client analytics rows permit profile impersonation until v187 is applied

- **Classification:** Release blocker for trusted analytics/activation reporting; not evidence of entitlement or content access bypass.
- **Evidence:** `portal/supabase-portal-schema-v187-analytics-events-ingestion-hardening.sql:4-19` records that the live v39 policy is `WITH CHECK (true)`, allowing the anon key to submit arbitrary `profile_id`, backdated `created_at`, and server-only event names. The same file says v187 is **prepared, not applied**. The client writer accepts `profile_id` from the caller at `site/analytics-events.js:690-713`.
- **Impact:** Anonymous or authenticated clients can attribute activity to another student and pollute server-derived activation/KPI event counts. Analytics is not an access-control boundary, but release reporting must not treat these rows as identity- or server-truth.
- **Required gate:** Apply and verify the separately approved hardening migration (or remove client profile claims and server-only event names from the reporting contract), then read back RLS/trigger/index behavior. No migration was run in this audit.

### BLOCKER-03 — Web UI entitlement gate is narrower than the server Checkride rule

- **Classification:** Release blocker for paid-access consistency if legacy purchase rows exist without the profile flag.
- **Evidence:** The portal constructs `member.checkridePrepUnlocked` only from `profiles.checkride_prep_unlocked` at `site/portal-stable.js:229-240`; `loadPremiumContent()` stops when that flag is false at `:304-315`, and `showSection()` paywalls all Checkride/Question Bank/AI Oral/Scenarios/Progress routes at `:412-423`. In contrast, the server verifier accepts either the profile flag **or any** `portal_access_purchases` row at `portal/supabase/functions/_shared/premiumAccess.ts:43-60`. PR #433 repeats the broader existing private-pilot rule in `portal/supabase/functions/_shared/checkridePrep.ts:36-54`.
- **Impact:** A valid purchaser whose fulfillment flag is absent can be shown the unlock modal and never load content, despite the server-side purchase row granting access. The repository cannot establish whether production contains such a row without a separately approved data read.
- **Required gate:** Make the client bootstrap consume one server-authoritative access result, or prove by an approved read-only inventory that the two sources are always synchronized. Do not use client state as the final security boundary.

### ENH-01 — Current production labels do not match the requested student-journey names

- **Classification:** Nonblocking enhancement; PR #412 is off by default.
- **Evidence:** Mainline labels are `AI Oral Exam Practice`, `Scenario Center`, and `Readiness & Analytics` in `site/portal.html:132-169`; the requested glossary names are documented in PR #412 (`DPE Question Bank`, `Scenarios`, `AI Oral Practice`, `Readiness`). PR #412 head `d83242619f0b21c4785c27eab043ddf62b2d3e8d` keeps `ux_quick_wins_v1` off and states that production aliases ignore the preview query override.
- **Impact:** Copy/navigation inconsistency only. It does not grant access or change entitlement behavior.
- **Recommendation:** Adopt the approved glossary when #412 is intentionally enabled; do not flip the flag as part of this audit.

### ENH-02 — Systems Lab is statically open to any signed-in member; paid/free return behavior is a flag-on concern

- **Classification:** Nonblocking enhancement on main; flag-on behavior remains unverified.
- **Evidence:** Main portal links `/systems-lab/` directly at `site/portal.html:99-106`. The Systems Lab gate says any signed-in member is admitted in `site/systems-lab/lib/shell.js:25-46`; progress is account-scoped at `:31-42`. PR #412 documents the intended flag-on return split (paid to ACS Lessons, free to Home), but `ux_quick_wins_v1` remains off.
- **Impact:** The current free-access behavior is consistent with the source comments. The desired paid/free navigation change is not part of mainline and must not be inferred from static mainline behavior.

### BLOCKED-01 — Real signed-in access matrix was not available

- **Classification:** Blocked by unavailable environment.
- **Scope:** Registration, free versus paid portal access, ACS lessons, DPE Question Bank, Scenarios, AI Oral Practice, Readiness, Systems Lab, Progress, and mobile navigation were inspected statically. No designated test accounts were used or created, and no authenticated hosted flow was run.
- **Evidence:** PR #412 records the same limitation: fixture-session browser QA only, no real signed-in QA account. PR #433 records that its study page and review queue were not tried against a live backend.
- **Required follow-up:** Owner-provided free and paid accounts on an approved preview, with read-only/synthetic data controls, must verify the route matrix and entitlement transitions. This register makes no hosted behavior claim.

### BLOCKED-02 — Native device/navigation verification was not available

- **Classification:** Blocked by unavailable environment.
- **Evidence:** PR #412 reports no native simulator/TestFlight and no VoiceOver run; PR #433 reports iOS not built or run on a device. Local `mobile-expo/node_modules` is absent in this worktree, so the native typecheck/Jest commands could not run here.
- **Required follow-up:** Run the approved mobile typecheck/lint/test suite after restoring the committed lockfile, then perform approved iOS/device navigation checks. Do not treat Jest-only or static route inspection as device verification.

## Student journey static matrix

| Journey | Mainline evidence | Static conclusion |
|---|---|---|
| Registration | `site/portal-login.html:678-690`, `site/readiness-assessment.html:916-980` | Free account creation is server-invoked; readiness success records the real profile id. Paid instant-access analytics is premature (BLOCKER-01). |
| Free access | `site/portal-stable.js:412-423`, `site/portal.html:510-752` | Dashboard/free question and Systems Lab are exposed; paid sections are client-gated. |
| Paid access | `site/portal-stable.js:229-240`; `portal/supabase/functions/_shared/premiumAccess.ts:43-60` | Server checks are stronger than the client bootstrap; source mismatch is BLOCKER-03. |
| ACS / Question Bank / Scenarios / AI Oral | `site/portal.html:94-150`; `site/portal-stable.js:304-346,412-423` | Routes and server-backed premium content exist; UI is gated by the profile flag. |
| Readiness / Progress | `site/portal.html:165-169,669-752`; `site/portal-stable.js:2635-2645,7468-7556` | Profile-scoped reads and progress rendering are present; authenticated/hosted behavior remains blocked. |
| Systems Lab | `site/portal.html:99-106`; `site/systems-lab/lib/shell.js:25-46` | Same-origin session gate; any signed-in member can enter. |
| Mobile navigation | PR #412 head `d83242619f0b21c4785c27eab043ddf62b2d3e8d`; PR #433 head `60c5fc89cda34a11b3d46c1c52e6bb94855bd8d` | Proposed navigation/study screens are in open PRs, not current mainline; device verification is blocked. |

## PR and integration order

1. **#403 analytics** (`e14daa3e66119c8a635360fd8fd6504e7c0319fc`) is default-off and documents the same pre-payment `registration_completed` limitation. Its CI checks are green, but that is not evidence of production analytics correctness.
2. **#412 UX quick wins** (`d83242619f0b21c4785c27eab043ddf62b2d3e8d`) is also default-off. It must not be enabled until owner-provided signed-in preview QA and native/device QA are complete.
3. **#433 Checkride Prep integration** (`60c5fc89cda34a11b3d46c1c52e6bb94855bd8d`) is a draft and adds the certificate-scoped study function, content migration `20261223023657_cap_challenge_day_questions.sql`, and membership-aware changes to `checkride-prep`. It currently has no portal link on main and its live-backend/device checks are outstanding.
4. **#432 membership** (`d39159aa0eb1c4f7750c8094de09baf3a4801267`) explicitly says `checkride-prep` must move to the membership resolver **after ACS-002**; #433 is that ACS/checkride integration. Therefore the safe stack is: **reconcile/land #433 first, then rebase/reconcile #432 on top of the resulting `checkride-prep` implementation**, preserving the certificate rules and removing duplicate access logic. Do not merge both independently and resolve by choosing one file wholesale.
5. Only after code reconciliation: separately verify migration reservation/recovery, apply v195 before any v197 dependency that relies on it, apply membership schema only with approval, then wire/enable flags and perform approved hosted verification. PR #432 itself says v197 is not applied and the student-facing gate is default-off.

## Safe local validation performed

- `node scripts/checkride/validate.mjs` — **0 errors** for all three certificate content sets (private, instrument, commercial).
- `node --check site/portal-stable.js` and `node --check site/analytics-events.js` — **pass**.
- JSON parse probe over checkride/mobile JSON files — **37 files pass**.
- Portal and mobile dependency-backed suites were **not run**: `portal/node_modules` and `mobile-expo/node_modules` are absent. No dependency install was performed.
- Remote PR check status was read-only inspected: #403, #412, #432, and #433 reported passing CI checks with Supabase Preview skipped. These are PR checks, not hosted product or signed-in/device verification.

## Scope protection

Only this document was created. Production state, feature flags, migrations, billing/entitlements, source branches, and external communications were left unchanged.
