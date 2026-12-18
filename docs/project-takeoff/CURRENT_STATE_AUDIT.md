# Project Takeoff — Current State Audit

**Date:** 2026-12-02
**Branch:** `claude/project-takeoff` (from `origin/main` @ `e01a337`)
**Scope:** Phase A discovery per Project Takeoff Implementation Directive v1.0, section 12.
**Method:** Live Supabase query verification (`wqzfhcjsfzwrimvsudxy`) + direct code reads + four scoped background investigations, one per phase-A/B/C workstream. All findings below are evidence-backed with exact file:line citations; nothing here is inferred from the directive's own claims without independent confirmation.

## 0. Headline finding

**This repo is not a blank slate for Project Takeoff.** Across lead capture, CRM, attribution, scheduling, lifecycle email, referrals, and audience broadcast, the underlying primitives already exist — built across ~168 Supabase migrations and a mature portal app for the Apex Advantage digital-product business. The actual gap is narrower than the directive's backlog implies: **one confirmed, now-fixed instrumentation defect (P0-A4); one confirmed, unfixed form defect (P0-A1); a small number of genuinely missing event types; and several places where existing generic infrastructure needs a flight-training-specific extension rather than a new build.** Section 4 below is organized exactly this way — verified-working / verified-defective / genuinely-missing — per the directive's own request.

## 1. Live database baseline (refreshed 2026-12-02, cross-checked against the directive's section 4 table)

| Resource | Directive's figure | Live figure | Match |
|---|---:|---:|---|
| Profiles | 310 | 310 | ✅ |
| Readiness assessment leads | 197 | 197 | ✅ |
| CRM leads | 4 | 4 | ✅ |
| Lead notes | 2 | 2 | ✅ |
| Analytics events | 20,296 | 20,297 | ✅ (1-row drift, time passing) |
| Checkout attempts | 71 | 71 (`checkout_session_attempts`) | ✅ |
| Completed checkout records | 32 | 32 (`fulfillment_status='succeeded'`) | ✅ |
| Portal access purchases | 23 | 23 | ✅ |
| Referral codes | 302 | 302 (`portal_referral_codes`) | ✅ |
| Recorded referrals | 1 | 1 (`portal_referrals`, status=`pending`) | ✅ |
| Syllabi / syllabus lessons | 6 / 169 | 6 / 169 | ✅ |
| DPE questions (PP 400 + IR 64) | 464 | 464 (`dpe_questions`) | ✅ |
| Module quiz questions | 384 | 384 | ✅ |

**The directive's baseline is accurate.** No stale numbers found.

The 4 CRM leads are independently confirmed as: `pipeline_stage` = contacted×2, won×1, lost×1 (matches directive's "two contacted, one won, one lost" exactly), and **all 4 have `location_segment = NULL`** — confirms the directive's "lack geographic segmentation" claim precisely, not an approximation.

`leads` table columns confirmed live (not just claimed): `full_name, email, phone, stage, pipeline_stage, referral_source, notes, location_segment, origin_platform, capture_method, social_username, profile_url, training_interest, aircraft_interest, checkride_date, source_campaign, source_content, assigned_to, next_follow_up_at, linked_readiness_lead_id`. This matches directive section 4's description exactly. **Gap vs. `checkout_session_attempts`:** leads has no `utm_source/utm_medium/utm_term`, no `click_ids` jsonb, no `referrer` column — only the coarser `source_campaign`/`source_content`. This is a real, specific schema gap (see §4.3).

`get_advisors(security)`: 6 WARN-level findings, 0 ERROR. All 6 are the long-standing, previously-accepted baseline (extension-in-public, leaked-password-protection-disabled, RLS-enabled-no-policy ×3, 2× SECURITY DEFINER exposure warnings consistent with intentionally-public RPCs). Nothing new or Project-Takeoff-specific.

## 2. P0-A1 — Founding member waitlist: full data-flow trace

**Canonical path (homepage, representative of the shared mechanism):**

1. `site/index.html:598-625` — `<form id="waitlistForm">`. Fields: **email + a service-type `<select>` only.** No name fields exist on this form.
2. `site/script.js:147-188` — submit handler. Primary destination is **Formspree** (`submitToFormspree()`, script.js:53-91, endpoint `https://formspree.io/f/xzdqylpz`). Only on Formspree success does it fire `captureWaitlistLead()` (script.js:116-145) as a **secondary, fire-and-forget** POST to the `capture-waitlist-lead` Edge Function.
3. `portal/supabase/functions/capture-waitlist-lead/index.ts:86-157` — validates email format, **dedupes by email** (case-insensitive, wildcard-escaped, lines 122-132), inserts into `leads` with `stage:'inquiry'`, `referral_source:'Website'`, `location_segment` classified from the chosen service.
4. The same `captureWaitlistLead()` is shared across the Taylor, Hutto-Taylor/Austin, and other landing pages (script.js:103-115) — **one capture path, not parallel systems.** Confirmed good architecture.

**Answers to the directive's 10 questions (P0-A1):**

| # | Question | Finding |
|---|---|---|
| 1 | Where stored | **Two places**: Formspree (external, primary/user-facing) + `leads` (secondary, best-effort) |
| 2 | CRM record created | Yes, but only if the fire-and-forget secondary call succeeds |
| 3 | Historical submissions outside CRM | **Yes, confirmed.** Any Formspree-successful submission whose secondary call fails (network error, 500) leaves a Formspree record with no CRM counterpart and **nothing surfaces the failure to anyone** — script.js:138-144 only `console.warn`s |
| 4 | Customer confirmation | Formspree's own autoresponder (external, dashboard-configured; not independently verifiable from this repo) |
| 5 | Admin notification | **None found.** No notify/Resend/SendGrid call anywhere in the capture path |
| 6 | Error handling | 400 on bad email, 500 on insert error server-side; client-side failures are silently swallowed (see #3) |
| 7 | Duplicate handling | **Yes**, real email-based dedup (index.ts:122-132) |
| 8 | Attribution preservation | Partial — `location_segment` + free-text notes only; no UTM/campaign columns touched by this function |
| 9 | Mobile reliability | No mobile-specific logic found; nothing indicates it's broken, but not independently load-tested here |
| 10 | Anti-spam/rate-limiting | **None found** |

**Confirmed defect:** The homepage form has no name fields, so `firstName`/`lastName` reach the Edge Function as empty strings and every homepage-sourced lead gets `full_name = email` (index.ts:134). **Not yet fixed** — flagged for Phase B (P1-B2), not corrected in this pass since it requires a small Formspree-field-name coordination check across the other landing pages before touching the shared form, and this round's isolated-correction budget went to the higher-volume P0-A4 fix instead (see §3).

**CRM pipeline stages, live:** `pipeline_stage` enum in use: `new, contacted, qualified, offer_sent, won, lost, nurture` (`portal/src/lib/leads.js:9-17`) — a generic sales funnel, not flight-school-specific. A legacy `stage` field (`inquiry, discovery, enrolled, active, graduated, inactive`) still exists alongside it, forward-mapped via `mapLegacyStageToPipeline()`; migration `supabase/migrations/20261113_crm_v02_unified_lead_pipeline.sql` did this consolidation. **Gap vs. the directive's proposed 10-stage lifecycle:** no distinct Consultation-scheduled/completed, no Discovery-flight-pending/completed, no Enrollment-pending vs. Enrolled. The current enum cannot represent that lifecycle without an additive extension (see EXECUTION_BACKLOG.md, task CRM-01).

**Tests:** `portal/test/captureWaitlistLead.test.js` covers only the two pure helper functions (`classifyLocationSegment`, `buildNotes`) — **no test exercises the actual HTTP handler, the dedup query, or the insert path.**

## 3. P0-A4 — Landing-page classification (164/413 unclassified, November)

**Root cause, independently confirmed from the live database, not just code reading:**

```sql
-- November page_view / landing_page_viewed events, grouped by stored landing_page
(null): 164   home: 125   taylor: 40   pricing: 31
instrument_rating_training: 13   private_pilot_training: 10
commercial_pilot_training: 8   hutto_taylor: 5
```

This is **not** an attribution-mechanism bug (the UTM/click-id-gated `apex_landing_page` localStorage value used by `getFirstTouchLanding()`/`getSignupTouch()` in `site/analytics-events.js` is a *different* subsystem, correctly scoped to signup/checkout attribution snapshots — investigated and ruled out as the cause).

**The actual cause:** each page's `landing_page_viewed` classification is a **hardcoded literal** passed at the call site — e.g. `apexTrack('landing_page_viewed', { landing_page: 'taylor' })` (`flight-training-taylor.html:459`) — and this call was manually wired into only **9 of the site's ~53 marketing pages** (home, taylor, hutto-taylor/austin, pricing, the 3 certificate pages, plus apex-advantage/checkride-prep which use an unrelated `{product:...}` shape for the Apex Advantage funnel). Every other page — `about`, `contact`, `fleet`, `instructors`, `service-areas`, `programs`, `flight-time-building-austin`, and 5 of the 28 `flight-training-*` city pages (elgin, georgetown, hutto, pflugerville, round-rock) — fired no classified pageview event at all, landing in the null/"Unclassified" bucket.

**Fixed in this pass** (commit `8639e2c` on this branch, not yet deployed): added the identical `apexTrack('landing_page_viewed', {landing_page:'<slug>'})` call (plus the `analytics-events.js` include chain where it was missing entirely) to all 12 pages above. Apex Advantage / checkride-prep digital-product pages were deliberately left untouched — different funnel, explicitly out of scope per directive §2. Verified: all 12 pages load with zero console/page errors (Playwright spot-check); full portal vitest suite still green (1495/1495, pre-existing baseline, unaffected by a static-site-only change).

**Not yet done, flagged for next pass:** a reliable historical backfill of the 164 already-null November rows is **not attempted** — the directive explicitly only authorizes "an evidence-based backfill *proposal*," never a direct historical rewrite. A backfill would need to infer the page from `referrer`/`click_ids`/session-adjacent rows, which is feasible but nontrivial and is logged as EXECUTION_BACKLOG.md task ANALYTICS-02 pending approval.

## 4. P0-A2 — Historical lead reconciliation: what's actually checkable

The directive asks to audit ManyChat, historical campaign records, and email-based inquiries alongside CRM/waitlist/analytics. **Only the latter three are checkable from this repository and the live Supabase project** — ManyChat lead capture and raw email-inbox inquiries live entirely outside any system this session can query (no ManyChat API credential, no email-inbox access). This audit does not guess at their contents.

From what is checkable:
- `readiness_assessment_leads` (197 rows, 173 unique emails) — **per directive §4, must not be auto-classified as flight-school prospects.** These are Apex Advantage (digital-product) funnel leads; `analytics_identity_map` (180 rows) is the mechanism that could, in principle, surface which of these visitors *also* touched a flight-training-specific page, but no query doing so exists yet.
- `analytics_events` has 413 November landing-page-type events across the flight-training-relevant pages (see §3) — these are anonymous visits, not leads, and cannot be reconciled to named prospects without a conversion event.
- `leads` (4 rows) is the only authoritative source of named flight-training prospects today.

**No bulk import or reconciliation write has been performed.** Per the directive's authorization boundary, that requires an explicit, reviewable manifest and separate approval — see `CRM_RECONCILIATION_REPORT.md`.

## 5. P0-A5 — CRM pipeline functionality

Covered in §2 above (pipeline stage enum). Additionally: `portal/src/pages/Broadcast.jsx` (the audience/segmentation UI, see §8) already reads from `leads` via `admin_distinct_attribution_values` RPC, meaning once `location_segment`/`pipeline_stage` extensions land, the same UI can filter on them with no new UI work — confirmed by code, not assumed.

## 6. P0-A3 / P1-C1 — Attribution and event taxonomy

**Existing event allowlist** (`site/analytics-events.js` `EVENT_ALLOWLIST`, ~155 events): `landing_page_lead_submitted` already covers "founding student form submitted" and fires from the shared waitlist form across city pages. Already existing and reusable; **missing entirely**: waitlist-viewed/started (only submitted exists), lead-created-confirmed (server-side truth event), consultation requested/booked/completed, discovery-flight interest/scheduled, enrollment commitment/completed. All must be newly added — see `CONVERSION_TRACKING_SPEC.md`.

**Attribution schema:** `profiles.signup_utm_*` (member first-touch, v156) + `attribution_backfill_proposals` (propose-only, v156) exist for the Apex Advantage side. `checkout_session_attempts` has the richest attribution columns in the schema (`utm_source/medium/campaign/content/term`, `click_ids` jsonb, `referrer`) — this is the schema shape `leads` should be extended to match (§1).

**RA01/RT01:** **Zero matches anywhere in the repository** for either literal string. These are either external ad-platform campaign names never reflected in code, or they don't exist as implemented anywhere this session can see. **Do not assume FT01/FT02/FT03 can reuse existing wiring** — there is nothing in-repo to collide with, but also nothing to confirm "preserve." Flag for the user to confirm directly from their ad accounts before the campaign spec is finalized.

**GA4/Meta Pixel:** Client-side only (`site/index.html:112-129`; GA4 `G-JFPBCF2GXE`, Pixel `1049117198055794`). **No server-side Meta Conversions API** exists in either `supabase/functions/` or `portal/supabase/functions/`.

**Windsor/GSC access restrictions (P1-C2):** Not a code question. Windsor.ai account connections and GSC Wizard subscription tier are external SaaS account configuration, invisible to repository inspection — needs direct confirmation from the user's own dashboards, not further investigation here.

## 7. P1-B5 — Consultation scheduling

`portal/src/pages/Schedule.jsx` is an internal ops/instructor tool (admin creates `lessons` rows or approves `lesson_requests`) — **no public/anonymous-facing booking surface exists.** The reusable, proven pattern is instead `mock_oral_availability` + `create-checkout-session` + `stripe-webhook`: slot availability is checked pre-payment, but **the atomic claim happens post-payment inside `stripe-webhook`** (explicit comment, `create-checkout-session` line 87: "the real atomic claim happens in stripe-webhook") — meaning the claim mechanism is already payment-agnostic by construction. A free consultation booking should clone this slot-table pattern (new `consultation_availability` table, or a `kind` discriminator column) and claim immediately on submit, skipping Stripe entirely. **Timezone handling is already correct and reusable** — slots store an explicit IANA timezone, formatted via `Intl.DateTimeFormat` + a CT/ET/MT/PT abbreviation map, in both the checkout and webhook functions; `send-lifecycle-emails` separately uses `profiles.timezone` for day-boundary logic.

**No test coverage exists today** for Schedule.jsx or any booking flow.

## 8. P1-C3 / P1-C4 / P2-C5 — Lifecycle email, audience, referrals

**Lifecycle email is mature, not greenfield.** `send-lifecycle-emails/index.ts` is a scheduled, service-role Edge Function with layered dedup: per-campaign re-send windows **plus** a cross-campaign `marketing_recipient_cooldown` table (v160, atomic `INSERT...ON CONFLICT`, 24h default — this guard was a real production-incident fix, confirmed load-bearing). `profiles.email_marketing_opt_out` (v141) gates every marketing-classified send; transactional sends are explicitly, deliberately exempted. **The proposed 5-touch nurture sequence (day 0/2/5/9/14) is a thin addition**: one more campaign branch in the existing `serve()`, gated by the same opt-out check and cooldown claim, triggered off lead-creation timestamp instead of signup — not new plumbing.

**Referral system:** Code/link tracking is schema-generic (`portal_referral_codes`, `portal_referrals`), but **reward redemption is hardcoded to digital-product entitlement flips** — `redeem_referral_reward_checkride_prep()` (v164) just flips `profiles.checkride_prep_unlocked`. Both existing redemption functions are simple entitlement-flip RPCs with zero concept of a physical-training discount or seat. v164's own pattern (add a new `redeem_referral_reward_<x>()` alongside the untouched legacy ones) is the template for a third reward type — **reusable architecture, but new reward-fulfillment logic must be written; the live "1 pending referral" is consistent with the code finding of zero ever-completed redemptions, not a discrepancy.**

**Audience/broadcast UI already exists and matches P1-C3's "draft campaign" requirement directly:** `portal/src/pages/Broadcast.jsx` (~700 lines) is a full segment builder backed by `admin_match_broadcast_audience`/`admin_preview_broadcast_audience`/`admin_create_broadcast_snapshot` RPCs (v145), with dynamic filter fields via `admin_distinct_attribution_values`. No new UI is needed for P1-C3's draft-campaign requirement — only new filterable attribution fields on `leads` (per §6/§1 gap) to make it flight-training-aware.

**No test coverage** exists for scheduling/booking flows; `emailLifecycle.test.js` and `sendReferralNudge.test.js` do cover the existing lifecycle/referral code paths.

## 9. P1-B4 — Website messaging consistency

Independently re-verified across `site/*.html` (grep, not assumption — prior sprints already did most of this work per this repo's commit history):

| Check | Status |
|---|---|
| "January 2027" references | **Clean** — zero hits; "March 2027" appears 56× |
| Simulator-first/Redbird/FMX/AATD as current offering | **Clean** — zero; every mention is either educational (generic FAA-rule explainer) or an explicit "no AATD" disclaimer |
| Aircraft fleet description | **Clean** — fully consistent as Piper PA-28 Cherokee (N3939K, 1967, "under lease negotiation") across all relevant pages; no stale Cessna 172 references. **Already matches the directive's stated fleet assumption.** |
| Airport-location hedging | **Clean** — all T74 references correctly hedged ("planning," "proposed," "preferred site, pending airport authorization") |
| Pricing ($185/hr aircraft, $75/hr instructor) | **Inconsistency found.** These exact figures are already published, correctly hedged, on `flight-training-austin.html:445`, `flight-training-hutto.html:170`, `flight-training-taylor.html:191,357` — but the canonical `pricing.html` instead says rates "will be announced when finalized" (`pricing.html:7,9,16,184`). Three landing pages publish numbers the main pricing page withholds. **Needs a business decision**, not a code guess: either add the numbers to `pricing.html` or soften the three landing pages. |
| DPE question-bank counts | Site says "300+" everywhere; live DB has 400 PP + 64 IR. Truthful but conservative — not a defect, a P2 opportunity. |
| Sitemap/robots/structured data | No staleness found in the sample checked. |
| **Homepage audience-distinction (P1-B3)** | **Genuine, significant finding.** The entire homepage hero is Apex-Advantage-only (badge, H1 "Train Beyond the Checkride," subhead, both CTA buttons, 3 of 4 stat tiles). The in-person Central Texas flight school gets exactly **one small italic text line** below the CTAs — not a button, no visual weight: *"Flying in the Austin area? In-person Part 61 training is planned for March 2027 — join the founding waitlist."* A first-time local visitor has to read past the entire hero to find it. This directly confirms the P1-B3 problem statement with concrete evidence. |

## 10. Launch-blocking issues (P0, confirmed)

1. **Homepage waitlist form has no name fields** → every homepage lead gets `full_name = email` in the CRM. Not yet fixed.
2. **No admin notification on new leads** → staff only discovers new leads by opening the CRM manually. Not yet fixed.
3. **Landing-page classification gap** → fixed in this pass for 12 pages (not yet deployed).
4. **CRM pipeline stage enum can't represent the flight-school lifecycle** (consultation/discovery-flight/enrollment stages don't exist) → not yet fixed, additive migration needed.
5. **Homepage conversion hierarchy buries the in-person offer** → not yet fixed, a design/copy decision (P1-B3), not purely technical.

Nothing found rises to "blocks launch of the website itself" — the site is live, functional, and was already messaging-clean from prior sprints. These are acquisition-efficiency defects, not outages.

## 11. Proposed implementation sequence, complexity, dependencies

See `EXECUTION_BACKLOG.md` for the full structured ledger. Suggested order, cheapest/highest-leverage first:
1. Homepage waitlist name fields + admin notification (small, Formspree-field coordination needed)
2. `leads` table UTM/click_id/referrer columns, additive migration (small, mirrors `checkout_session_attempts`)
3. CRM pipeline-stage extension for the flight-school lifecycle (small-medium, additive, UI dropdown update)
4. Homepage conversion-hierarchy copy/layout change (medium, needs a design/business decision first — not purely technical)
5. New event taxonomy (consultation/discovery-flight/enrollment) (medium, spans frontend + a few Edge Functions)
6. Consultation booking (clone `mock_oral_availability` pattern, no Stripe) (medium)
7. Nurture sequence + referral reward extension + audience query (medium, built on mature existing infra)

## 12. Test baseline

Full `portal` vitest suite at `origin/main` tip, before any Project Takeoff change: **49 test files, 1495 tests, all passing.** Re-confirmed green after the P0-A4 instrumentation commit (static-site-only change; portal test suite untouched by it, as expected). See `TEST_AND_VERIFICATION_REPORT.md`.

## 13. Decisions requiring business/user approval before further implementation

- Reconcile `pricing.html` vs. the three landing pages' published $185/hr / $75/hr rates (§9).
- Approve the homepage conversion-hierarchy redesign direction before implementation (§9, P1-B3).
- Approve the proposed `leads` schema extension and CRM pipeline-stage extension (§1, §2) before migration is applied.
- Confirm whether RA01/RT01 are real, currently-running ad campaigns to preserve, or legacy names with nothing live to collide with (§6).
- Confirm Windsor/GSC account-level access restrictions directly from those dashboards (§6) — not resolvable from this repo.
- Any historical lead reconciliation beyond what's in `leads` today requires a reviewable manifest and explicit sign-off before any write (§4).
