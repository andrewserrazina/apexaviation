# Phase C — Conversion Tracking Readiness

**Date:** 2026-12-06
**Scope:** Phase 1 of the Marketing Activation & Sales Enablement directive. Covers the conversion
tracking inventory, the conversion hierarchy, a browser-form end-to-end verification plan designed
to avoid firing artificial ad-platform conversion signals, the smoke-test-lead exclusion rule, and
an attribution-quality check. **No campaign is activated, no browser-form E2E test was executed in
this pass, and no additional production test lead was created.** Builds on
`CURRENT_STATE_RECONCILIATION.md` rather than re-deriving its findings.

---

## 1. Conversion tracking inventory

| Channel/mechanism | Present? | Where | Fires on |
|---|---|---|---|
| Google Ads | Not independently inspectable | — | No Google Ads connector is available in this session (see `CURRENT_STATE_RECONCILIATION.md` §3). Nothing can be confirmed about any live account, conversion action, or tag from here. |
| GA4 (client-side) | **Yes** | `site/index.html` and sitewide includes, measurement ID `G-JFPBCF2GXE` | Standard pageviews automatically; custom events via `gtag('event', ...)` at several explicit call sites (below). |
| Meta Pixel (client-side) | **Yes** | Sitewide includes, pixel ID `1049117198055794` | Standard `PageView` automatically; `Lead` and custom events at explicit call sites (below). |
| Meta Conversions API (server-side) | **No** | — | Grepped `portal/supabase/functions/` and `supabase/functions/` for any `graph.facebook.com` call or Conversions-API pattern — zero matches. All Meta signal today is client-side-pixel only, with the deduplication/reliability weaknesses that implies (ad blockers, ITP/consent-mode restrictions, and the `verify_jwt`-unrelated fact that a pixel fire proves a browser *attempted* the call, not that Meta received it). |
| First-party attribution (UTM/click-id capture) | **Yes, mature** | `site/analytics-events.js` `utmProps()`/`getUtm()`/`getClickIds()`/`getReferrer()`, localStorage-persisted first-touch/last-touch | Captures `utm_source/medium/campaign/content/term`, click IDs, referrer on every page load; already proven and reused across the Apex Advantage funnel. **Not yet wired into `leads`** (see §5 and `LEADS-05`, unchanged `backlog`). |
| Supabase `analytics_events` | **Yes** | 20,719 rows as of this reconciliation | Event-sourced table behind `apexTrack()`/`EVENT_ALLOWLIST`; this is the authoritative first-party event log this initiative already reports from (`MarketingFunnel.jsx`). |
| CRM (`public.leads`) | **Yes** | 5 rows (4 real + 1 smoke-test) as of this reconciliation | The only authoritative record of a *named* flight-training prospect. No consultation or enrollment concept exists in it yet — see §2. |
| Consultation tracking | **No** | — | `SCHED-01` remains an unimplemented design proposal (`EXECUTION_BACKLOG.md`); there is nothing to instrument because the feature doesn't exist. |
| Enrollment tracking | **No structured field** | — | `pipeline_stage = 'won'` (one lead, Manish Chaurasia) is the closest existing proxy; there is no distinct "enrolled" vs. "won-but-not-yet-enrolled" state, and no payment/deposit record tied to flight training specifically (Stripe checkout infrastructure exists but is wired to the Apex Advantage digital product, not physical flight training). |

**Exact client-side fire points** (grepped directly, not inferred):

- `site/script.js:44-47` — on generic form submit, fires `gtag('event','generate_lead',...)` **or** (if `gtag` absent) `fbq('track','Lead',...)`.
- `site/script.js:71` / `:201` — on `waitlistForm`/`taylorForm`/`austinForm` submit, fires `gtag('event','flight_training_interest_submitted',...)`.
- `site/script.js:77` — on `contactForm` submit, fires `gtag('event','contact_form_submitted',...)`.
- `site/script.js:184` — fires `gtag('event','landing_page_lead_submitted',{landing_page})` on the shared waitlist orchestrator's Formspree-success path.
- `site/analytics-events.js:688-689,722` — the generic `apexTrack()` dispatcher relays any allow-listed event to both `gtag('event', ...)` and `fbq('trackCustom', ...)` (or `fbq('track', ...)` for the small set of named conversion events).

**This is the exact set of call sites a real browser-driven form submission would trigger** — and
therefore the exact set any E2E test must either avoid, or deliberately accept firing with full
disclosure, per §3 below.

## 2. Conversion hierarchy

Per the directive's instruction to distinguish primary business outcomes from supporting
acquisition events, and consistent with every prior document's refusal to treat a frontend click as
a confirmed outcome:

**Primary business outcomes** (the things the business actually needs to happen):
1. **Enrollment** — a prospect commits to and begins paid flight training. *No tracking exists for
   this today* (§1).
2. **Consultation completed** — a qualified conversation actually happens. *No tracking exists for
   this today* (§1, depends on `SCHED-01`).
3. **Confirmed lead created** — `flight_training_lead_created`, which fires **only** after
   `capture-waitlist-lead` confirms the database write succeeded (not on Formspree success, not on
   a frontend click). This is the highest-fidelity outcome signal that exists today, and per
   `CAMPAIGN_ATTRIBUTION_SPEC.md`'s own Workstream 5 update, it is the one event any future FT01/02
   campaign reporting should be built on.

**Supporting acquisition signals** (useful for optimization, not themselves the goal):
- `landing_page_viewed`, `landing_page_lead_submitted` (frontend-click/Formspree-success signal,
  not confirmed-write), `waitlist_form_started`, `flight_training_cta_clicked`-class events,
  `contact_form_submitted`.
- GA4/Meta pixel fires generally — useful as ad-platform-side optimization signals, but, per §1,
  unverifiable from this repository as to whether they were actually received by either platform.

**Explicit hierarchy rule for every later phase of this directive:** no acquisition-economics
model (Phase 9), optimization rule (Phase 10), or weekly report (Phase 11) should describe a
supporting signal as if it were a primary outcome, and no document in this initiative should
describe "a lead was created" as equivalent to "a student enrolled." This mirrors the directive's
own instruction and the pattern `CAMPAIGN_ATTRIBUTION_SPEC.md` already established.

## 3. Browser-form end-to-end verification plan

**Problem restated:** a true browser-driven form submission — the one verification gap every prior
document in this initiative has flagged and left open — necessarily fires the real client-side
pixels listed in §1, because that instrumentation lives inline in the same page the form is on.
There is no code-level way to submit the real form through a real browser without also executing
whatever `<script>` runs on that page, short of modifying the page itself for the test (which this
phase does not authorize) or running it against an environment Meta/Google cannot see.

**Preferred approach — local/isolated execution, not production:**

1. Serve `site/` locally (a plain static file server — nothing in `site/` requires a build step).
2. Load the target page (e.g., `flight-training-taylor.html`) in a real, automated browser
   (Playwright, already available in this environment) against the **local** server.
3. Before the page's own scripts run, override `window.fbq` and `window.gtag` with no-op stub
   functions that simply record their call arguments (name + payload) to an in-page array, **then**
   let the page's real `<script>` tags execute normally and the form submit for real.
4. Submit the real form with a clearly-marked synthetic identity, through the real DOM `submit`
   event (not a direct fetch call) — exercising `submitWaitlistForm()`'s actual retry/backoff logic,
   the page's real visible success/error UI state, and the Formspree-parallel path exactly as a
   real visitor's browser would.
5. Point the Edge Function call at the **real production `capture-waitlist-lead` endpoint** (there
   is no staging Supabase project for this check to run against instead — see
   `STAGE_1_RELEASE_PREFLIGHT.md`'s already-documented Docker-daemon-unavailable finding, unchanged
   since Stage 1), so the test still needs the same "clearly-marked test identity" discipline the
   Stage 1 smoke test used, and still creates one production CRM row if it succeeds.
6. Assert, from the recorded stub-call array, that this exercises the real DOM/JS layer end to end
   while confirming **zero** real `fbq`/`gtag` network calls left the browser — because the stubs
   intercepted them before they could.

**What this closes that the Stage 1 API-level smoke test did not:** the real HTML form, the real
`submitWaitlistForm()` DOM/retry logic, the real visible success/error UI, and the real
Formspree-parallel submission — all the gaps `STAGE_1_POST_DEPLOYMENT_CLOSEOUT.md` §2 named as
unexercised by the API-level test.

**What this still does not close:** whether Formspree's own dashboard-side autoresponder actually
fires (external, unobservable from here either way), and — by design — it still does not verify
that a *real*, unstubbed `fbq`/`gtag` call would have reached Meta/Google successfully, since that
is exactly the signal this plan deliberately avoids sending.

**Explicit authorization boundary, restated from the directive and not relaxed here:** this plan is
prepared for review only. **Running it — even in its local/isolated form, since it still submits to
the real production Edge Function and therefore still creates one production CRM row — requires
separate authorization**, exactly as the directive requires for "a new production test submission."
This phase creates no additional production test lead and does not execute this plan.

## 4. Smoke-test lead exclusion — restated, not re-decided

Per the directive's explicit instruction, lead `0c7f2408-4712-4890-ae91-9e9aa3430e4e` ("APEX STAGE
1 SMOKE TEST") must have its contribution excluded manually from genuine acquisition reporting
where appropriate, must not be modified or deleted, and must not trigger a production schema
change solely to exclude it. `STAGE_1_POST_DEPLOYMENT_CLOSEOUT.md` §3 already established, by
reading `get_flight_training_funnel_stats()`'s actual SQL, that no existing mechanism can exclude
it from `total_leads_all_time` without a code or schema change — unchanged by this pass, and no
such change is proposed here. **The operative instruction for every later Phase C document that
touches reporting (notably `WEEKLY_REPORTING_TEMPLATE.md`, Phase 11) is: manually subtract this one
known row, by its known ID, when presenting a "genuine leads" figure, rather than waiting for a
schema fix that isn't authorized this phase.** This is a one-time, disclosed manual adjustment, not
an automated or hidden one.

## 5. Attribution quality check

- **UTM convention for new campaigns:** `FT01` (Google Search, Central-Texas-targeted) and `FT02`
  (Meta local acquisition) are the two live-this-phase conventions, matching
  `CAMPAIGN_ATTRIBUTION_SPEC.md`'s existing proposal exactly — no change made to that proposal here.
  `FT03` (local retargeting) remains explicitly deferred, unchanged, pending sufficient local
  audience volume to retarget against.
- **Separation from RA01/RT01:** re-confirmed, zero matches for either literal string anywhere in
  this repository (re-grepped in this pass, not assumed from the earlier spec). FT01/FT02/FT03 share
  no naming collision risk with RA01/RT01 by construction (different prefix), and nothing in this
  pass touches, infers, or needs to know whatever RA01/RT01 actually are in the ad platforms
  themselves.
- **No historical attribution record was overwritten.** This pass made zero writes to `leads`,
  `analytics_events`, or any attribution-bearing table — confirmed by the read-only nature of every
  query run for this document (see `CURRENT_STATE_RECONCILIATION.md` §4 for the exact queries).
- **Known attribution gap, unchanged:** `leads` still lacks UTM/click-id/referrer columns
  (`LEADS-05`, still `backlog`). Until that migration is approved and applied, any FT01/FT02 lead
  that reaches `capture-waitlist-lead` will be attributed only via the coarse `source_campaign`/
  `source_content` free-text fields already in place for the existing Taylor/Austin flow — workable
  for a small initial campaign volume, but not a precise per-click attribution join. This is
  disclosed as a real limitation for Phase 9's acquisition-economics model to account for, not a
  blocker to campaign-spec drafting in Phases 3–4.

## 6. What this document does not do

- Does not execute the §3 verification plan or create any new production test lead.
- Does not activate, modify, or inspect any live ad-platform campaign, budget, or account.
- Does not propose or apply any schema change (the `leads` UTM-column gap in §5 is disclosed, not
  fixed).
- Does not claim verification of anything this session cannot actually observe (Formspree
  autoresponder delivery, actual Meta/Google receipt of a pixel call) — each such limit is named
  explicitly above rather than assumed away.

---

**Train Beyond the Checkride.**
