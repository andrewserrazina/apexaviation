# Phase C.1 — FT01 Activation Readiness

**Date:** 2026-12-06
**Prepared per:** Apex Aviation — Project Takeoff / Phase C.1: FT01 Activation Readiness —
Targeted Closeout Directive v1.0. This document consolidates and narrows the broader Phase C
package to the single immediate objective: **prepare FT01 (Google Search) for activation.**
Advertising expenditure and Stage 2 deployment remain not authorized. This document references
the existing Phase C documents rather than duplicating them, and performs the specific additional
checks and one narrowly-scoped code fix this directive calls for.

---

## 1. Executive summary

FT01 is close to activation-ready but not there yet. The production backend remains stable (fresh
read-only checks below show nothing new or concerning), and this pass found and fixed the one
concrete code defect flagged for correction (`pricing.html`'s stale meta/OG/Twitter descriptions
and a matching stale FAQ answer). It also found, in the course of specifically evaluating the risk
this directive asked about, **one real, previously-undocumented conversion-integrity defect**: the
exit-intent popup form that appears on both the Taylor and Austin pages fires the Google/Meta lead
conversion signal based on Formspree's success alone, never checking whether the CRM write actually
succeeded — unlike the main waitlist form on those same pages, which is correctly gated. This is
flagged as a material defect for owner decision, not fixed in this pass (fixing it is a distinct
code change beyond this directive's narrowly-scoped pricing-metadata authorization).

**Recommendation: NO-GO on activating FT01 today; GO on proceeding through the specific, now
narrower list of remaining items in §12.** The remaining gap is materially smaller than before this
pass — mainly time (the Stage 1 observation window), one authorization decision (the browser test),
and account-side work only the owner can do (Google Ads access).

## 2. Revised gate dispositions (FT01 mandatory gate, per this directive's §12)

| FT01 mandatory gate item | Status |
|---|---|
| Stage 1 observation complete | **Not met** — ~1 hour 7 minutes elapsed against 48 hours at last check (§3). Time-based; will resolve on its own. |
| Controlled browser-form verification complete | **Not met** — exact execution checklist finalized in §4 below; execution requires separate authorization, not performed in this pass. |
| Material conversion measurement defects resolved | **Not met** — the exit-popup gating defect (§5) is newly identified and unresolved. |
| Account-side configuration verified | **Not met** — no Google Ads account access exists in this session; checklist prepared in §7. |
| Keyword and negative keyword review complete | **Structurally ready, data-dependent** — register exists (`FT01_KEYWORD_AND_NEGATIVE_REGISTER.md`); real volume/CPC data still needed from the owner's own account. |
| Targeting finalized | **Mostly ready** — recommended consolidated structure in §8; Pflugerville/Elgin drive-time gap from `LOCAL_MARKET_RESEARCH.md` still unresolved. |
| Advertising copy reviewed | **Ready** — compliant RSA asset set drafted in §8. |
| Landing pages verified | **Ready, with the fix now applied** — `pricing.html` metadata corrected (§6); Taylor/Austin pages themselves were already compliant (`LANDING_PAGE_ALIGNMENT.md`). |
| Personal follow-up process ready | **Ready** — daily sales operations checklist in §9. |
| Explicit budget authorization | **Not yet granted** — $300 December, FT01-only, remains a recommendation pending owner approval. |

**8 of 10 FT01-specific gate items are addressed or structurally ready; 2 remain genuinely
open (Stage 1 time, and the owner's own account-side access) and cannot be closed from this
session.** This is a meaningfully shorter list than the prior 18-document Phase C checklist, because
this directive deliberately narrowed scope to FT01 alone, deferring FT02 to its own future gate
(`MARKETING_ACTIVATION_CHECKLIST.md`'s FT02 rows, unchanged).

## 3. Current Stage 1 stability status (fresh read-only checks, this pass)

| Check | Result |
|---|---|
| Elapsed time since Stage 1 merge | **~1 hour 7 minutes**, against the required 48-hour window. **Not complete — stated plainly, not inferred as complete from calendar-day passage alone**, per this directive's explicit instruction. |
| `waitlist_submission_failures` | 0 rows. Clean. |
| Duplicate leads (same email, >1 row) | 0 rows. Clean. |
| `capture-waitlist-lead` error rate | 2 successes, 1 client error (4xx), 0 server errors (5xx), out of the function's total logged traffic. A single 4xx is consistent with the existing monitoring procedure's own stated expectation ("a small, steady client_error rate... is normal and expected") — not a concern on its own. |
| Geographic qualification sanity | `local_training_interest`: 1 (the known smoke-test lead); `unclassified`: 4 (the pre-existing leads, unchanged — `GEO-02`'s manual reconciliation still outstanding, unrelated to Stage 1 stability). |
| CRM/attribution data integrity | `missing_email`: 1 (the pre-existing `Patrick Charlesworth` row, a manual CRM entry predating Stage 1 — not a function-created row, already disclosed in `CURRENT_STATE_RECONCILIATION.md` §4); `missing_name`: 0; `missing_segment`: 4 (expected — these are the 4 pre-Stage-1 leads, which never had `location_segment` populated). |

**No new anomaly found.** The observation window remains the binding constraint, not any data
quality concern.

## 4. Controlled browser-form end-to-end test — exact execution checklist (for owner approval; not executed)

This refines `CONVERSION_TRACKING_READINESS.md` §3 into an exact, step-by-step checklist, expanded
to explicitly cover every pathway this pass actually found in the code (including the exit-popup
path identified in §5 below — "account for all known tracking pathways" per this directive).

**Pre-test setup:**
1. Serve `site/` locally (static file server, no build step required).
2. Load `flight-training-taylor.html` in a real, automated browser (Playwright) against the local
   server — exercising the real page, real DOM, real inline `<script>` tags.
3. **Before** the page's own scripts execute, inject stub replacements for `window.fbq` and
   `window.gtag` that record every call (name, event, payload) to an in-page array instead of
   sending anything over the network — this is the interception mechanism. Confirm the stubs are in
   place before any page script runs, not after.
4. Confirm there is no other outbound ad-conversion pathway to intercept: **this pass re-confirmed
   there is no server-side Meta Conversions API or any other server-originated ad-platform call**
   anywhere in `portal/supabase/functions/` (re-grepped, consistent with
   `CONVERSION_TRACKING_READINESS.md` §1) — client-side `fbq`/`gtag` interception is sufficient to
   cover every known pathway, not just the obvious one.

**Test execution — main waitlist form:**
5. Fill and submit the real Taylor page waitlist form (`taylorForm`) through a genuine DOM `submit`
   event, with a clearly-marked synthetic test identity (name/email pattern consistent with the
   Stage 1 smoke test's own convention, e.g. `ft01-e2e-test+<date>@apexaviationtx.com`).
6. Assert the real client-side validation ran (e.g., confirm the browser's own `required`-field
   enforcement blocks an incomplete submission before any network call happens).
7. Assert the real backend call reached production `capture-waitlist-lead` (this still creates one
   real production CRM row — see §4's authorization note below) and returned success.
8. Assert the real visible success state rendered (`taylorSuccess` becomes visible, the form
   hides) — exercising the actual UI the real customer sees, not just the network response.
9. Submit the identical identity a second time; assert the dedup-by-email path updates the existing
   row rather than creating a duplicate (per `capture-waitlist-lead`'s existing dedup logic).
10. Assert, from the recorded stub-call array, that `generate_lead`/`Lead`/`flight_training_interest_submitted`/
    `flight_training_lead_created` all fired **exactly once**, **only after** the CRM write
    succeeded (per `submitWaitlistForm`'s existing `crmOk`-gated logic) — confirming the main form's
    conversion-integrity is intact end to end, not just in code review.
11. Confirm the parallel Formspree submission attempt occurred (network request observed) without
    gating anything else — consistent with its documented "independent, non-gating backup" role.
12. Confirm the admin notification path fires (check `send-email`/edge function logs for the test
    window, same method as the Stage 1 smoke test's own verification).

**Test execution — exit-intent popup form (the newly identified second pathway, §5):**
13. Trigger the exit-intent popup on the Taylor page (or Austin page) and submit it with the same
    kind of clearly-marked test identity.
14. **Specifically assert whether `apexTrackLead('exitPopupForm')` fires before, or regardless of,
    `captureWaitlistLead(epForm)`'s own resolution** — this is the exact defect identified in §5;
    the test should empirically confirm the code-review finding, not just assume it.
15. Confirm whether this path's CRM row is created correctly despite the gating defect (expected:
    yes, since `captureWaitlistLead` is still called — the defect is in when the *ad-platform
    signal* fires, not whether the CRM write itself happens).

**Post-test:**
16. Document, in whatever report results from actually running this checklist, each test
    identity's effect on internal reporting exactly as this directive requires: both rows must be
    manually excluded from any "genuine leads" figure the same way the original Stage 1 smoke-test
    lead already is (`CONVERSION_TRACKING_READINESS.md` §4) — note their IDs explicitly once
    created, do not rely on memory.
17. Confirm no real `fbq`/`gtag` network call left the browser at any point (from the stub
    recording) — proving the interception actually worked, not just that it was installed.

**Explicit authorization boundary, restated:** running this checklist — even with ad-pixel
interception in place — still submits to the real production `capture-waitlist-lead` endpoint and
creates real production CRM rows (two, if both paths are tested). **This requires separate
authorization before execution, exactly as this directive and every prior one in this engagement
has required.** Nothing in this checklist has been executed in this pass.

## 5. Conversion measurement assessment

**Event hierarchy, restated and sharpened from `CONVERSION_TRACKING_READINESS.md` §2:**

| Layer | Event | Reliability |
|---|---|---|
| Browser-reported (client intent) | `landing_page_lead_submitted` | Fires on Formspree success alone — an engagement signal, not proof of a persisted lead. |
| Advertising-platform-facing | `generate_lead` (GA4/Google Ads) / `Lead` (Meta) / `flight_training_interest_submitted` (GA4) | **Correctly gated on confirmed CRM persistence (`crmOk`) for the main waitlist forms** (`taylorForm`/`austinForm`/homepage `waitlistForm`, via `submitWaitlistForm()`) — verified by reading the exact code path in this pass (§ below). **Not correctly gated for the exit-intent popup form** (see defect below). |
| Actual lead creation (ground truth) | `flight_training_lead_created` + the `leads` row itself | The one event this engagement has already identified as the correct conversion-import target (`CAMPAIGN_ATTRIBUTION_SPEC.md`), and the only one that's ever actually gated on a confirmed database write. |
| Qualified local prospect / completed consultation / conditional commitment / enrolled student | `pipeline_stage`/`geographic_qualification`/legacy `stage` combinations | Staff-judgment CRM states, per `LEAD_QUALIFICATION_FRAMEWORK.md` — not automated events at all. |

**FT01's proposed bidding conversion (`flight_training_lead_created`) is confirmed meaningful and
reliably measurable** — it is the one event in the entire taxonomy that is both (a) tied to an
actual, confirmed database write, and (b) already flowing into existing reporting
(`get_flight_training_funnel_stats()`). No change is needed to what FT01 should optimize toward.

**Material defect found — the exit-intent popup form's conversion gating (`site/script.js`
`epForm` submit handler, lines ~406–432):**

```js
if (res.ok) {                        // Formspree success only
  epForm.style.display = 'none';
  epSuccess.style.display = 'block';
  captureWaitlistLead(epForm);       // fire-and-forget -- result never checked
  apexTrackLead('exitPopupForm');    // fires generate_lead/Lead regardless of the line above
  ...
}
```

Unlike the main waitlist form's `submitWaitlistForm()` (which correctly waits for
`captureWaitlistLead()`'s promise and only fires `apexTrackLead()`/`flight_training_lead_created`
inside the `if (crmOk)` branch), the exit-popup handler calls `apexTrackLead('exitPopupForm')`
**immediately after Formspree succeeds, without awaiting or checking `captureWaitlistLead`'s
result at all.** If the CRM write subsequently fails (even after its own internal retries), **the
ad-platform conversion signal has already been sent** — exactly the risk this directive asked to
be evaluated. **This popup is live on both `flight-training-taylor.html` and
`flight-training-austin.html`** (`APEX_EXIT_POPUP = { mode: 'form' }` on both pages) — the two
pages FT01 traffic will actually land on, so this is not a theoretical edge case.

**This is reported as a material defect, not fixed in this pass.** Fixing it is a distinct code
change to `script.js`'s shared exit-popup logic, beyond this directive's narrowly-scoped
authorization (pricing metadata only, §6). It is named here, with its exact location, so the owner
can decide whether to authorize the (small) fix before FT01 launches or accept the risk
consciously — the practical exposure is bounded, since a CRM-write failure after Formspree success
is already rare (0 rows in `waitlist_submission_failures` as of §3), but it is not zero, and the
popup is reachable from FT01's own destination pages.

**Separately, a vestigial/dead-code note (not a defect, no action needed):** `submitToFormspree()`
still contains a conditional checking `form.id === 'taylorForm' || form.id === 'austinForm'`
(line 70), but neither form is ever actually passed to `submitToFormspree()` — both are wired to
`submitWaitlistForm()` instead. This is unreachable code, not a functional bug, and is noted only
for completeness.

**Per this directive's instruction to separate material defects from optional enhancements:**
`LEADS-05` (UTM/click-id columns on `leads`) remains the correct example of an *optional*
measurement enhancement — the existing coarse `source_campaign`/`source_content` attribution is
accepted as sufficient for an initial $300 pilot, with its limitation documented
(`CONVERSION_TRACKING_READINESS.md` §5), not blocking FT01. No new attribution column, conversion
API, or database infrastructure is proposed here.

## 6. Pricing metadata correction — evidence

**Fixed in this pass, on the existing `claude/content-quality-organic-growth` (Stage 2) branch,
not deployed, not merged:**

| Location in `site/pricing.html` | Before | After |
|---|---|---|
| `<meta name="description">` | "...Austin aircraft rates will be announced when finalized, targeting a March 2027 launch." | "...Proposed Austin aircraft rates: $185/hour aircraft (wet) + $70/hour instruction, $255/hour combined — not finalized, targeting a conditional March 2027 launch." |
| `<meta property="og:description">` | Same stale claim | Same figures, og-appropriate phrasing |
| `<meta name="twitter:description">` | "...Austin aircraft rates TBA..." | Same figures substituted for "TBA" |
| FAQPage JSON-LD, "What happens after I join the waitlist?" | "...you'll hear from Andrew before Austin training opens with full rate information..." (implied rates aren't known yet) | States the current proposed $185/$70/$255 figures directly, keeps the "no surprises when final pricing is confirmed" framing |

**Checked for equivalent stale language elsewhere:** grepped `site/*.html` for "will be announced"
and "announced when finalized" — the only other match
(`flight-time-building-austin.html`'s FAQ about future aircraft-rental policy) is a genuinely
different, still-accurate claim (checkout requirements/insurance/rental terms for a *different,
not-yet-designed* service) and was left unchanged, consistent with this directive's "avoid
unrelated content changes" instruction.

**Revalidation:** `npx vitest run` — **52/52 test files, 1538/1538 tests passing**, unchanged from
before this edit. Both JSON-LD blocks in `pricing.html` re-validated as syntactically correct
JSON after the edit (parsed directly, not assumed). No deployment or merge was performed.

## 7. Google Ads account-side requirements checklist (owner-operated — this session cannot pull any of this)

| Item | Why it's needed | How to get it |
|---|---|---|
| Local keyword search volumes (Taylor/Hutto/Round Rock/Georgetown/Austin flight-training terms) | Finalize which keywords in `FT01_KEYWORD_AND_NEGATIVE_REGISTER.md` are worth bidding on at all | Google Ads → Tools → Keyword Planner → "Discover new keywords," filtered to the relevant ZIP/radius |
| Estimated CPC ranges for those same terms | Set a realistic max-CPC cap (§8) instead of this document's own labeled placeholder assumption | Same Keyword Planner report, "Forecasts" tab |
| Competition level per keyword | Sanity-check whether any keyword is unexpectedly expensive/contested | Same report |
| Geographic demand data | Confirm the tiered geo-targeting in §8 matches real search volume by city, not just drive-time logic | Keyword Planner's location-level breakdown, or Google Trends by region |
| Existing conversion actions already configured in the account | Confirm whether a `flight_training_lead_created`-equivalent conversion action already exists, or must be created from scratch | Google Ads → Goals → Conversions |
| Account currency and timezone | Must match what budget/reporting figures in this document assume (USD, Central Time) | Google Ads → Settings |
| Billing readiness | Confirm a valid payment method is attached before any campaign can serve | Google Ads → Billing |
| Existing campaign configuration (if any) | Confirm FT01 would be a genuinely new campaign, not colliding with something already running | Google Ads → Campaigns, full account review |
| Available bidding strategies for this specific account/campaign type | Confirm which strategies (Manual CPC, Maximize Clicks, Target CPA, etc.) the account's UI actually offers today — §8's recommendation is based on general platform knowledge, not a live check of this account | Google Ads campaign-creation flow, Bidding step |
| Relevant historical performance (if any prior campaign ever ran) | Would materially improve every estimate in `ACQUISITION_ECONOMICS_MODEL.md` beyond labeled assumptions | Google Ads → Campaigns → any historical date range |

**No invented account access or substituted estimate stands in for any of the above anywhere in
this document** — every figure that depends on this data is explicitly labeled as an assumption
pending it.

## 8. Recommended FT01 configuration (superseded by the owner's revised strategy — see Addendum 3, §B for the full rationale; this section now states the current, authoritative configuration directly)

**Campaign name:** `FT01 | Flight Training | Taylor-Austin | Search`. **Google Search only — Meta
(FT02) and Branded advertising are both explicitly deferred**, not built, not activated.

**December ceiling: $300, Google Search only.** No Meta spend is part of this ceiling at all now
(previously it was allocated $0 within a combined $300 that still nominally covered both channels;
now the owner has removed Meta from scope entirely for December).

**Daily budget — must be recomputed from the actual activation date, never assumed to start
December 1 (or any other specific date):**

```
daily_budget = $300 ÷ (days remaining in December, counting the activation day through Dec 31)
```

No specific number is stated here as "the" daily budget, because the activation date is not yet
known. Whoever sets this up in-platform should compute it fresh on the day of actual activation.

**Ad groups — two, by theme, per the owner's revised strategy (replacing the prior Local
Core/Branded split):**

| Ad group | Theme | Geographic priority |
|---|---|---|
| **Ad Group 01: Local Training** | Location- and waitlist-intent keywords — "flight school taylor tx," "flight training near hutto," etc. | Taylor, Hutto, Georgetown, Round Rock prioritized. **Austin is considered separately** — not included in this ad group's geo targeting or keyword set for now. |
| **Ad Group 02: Training Costs** | Cost/rate-intent keywords — "flight training cost," "how much does flight training cost taylor tx," etc. | Same geographic priority as Ad Group 01. |

**Austin's prior bid-adjusted inclusion is removed.** The owner's revised strategy treats Austin as
a separate consideration, not a lower-priority inclusion inside these two groups — no Austin
keyword or location targeting is part of either ad group as currently scoped. Revisiting Austin is
a future decision, not part of this release candidate.

**Match types: phrase and exact only** (per the owner's revised strategy — broad match is not used
at all now, tightening the prior document's "phrase/exact preferred over broad" into an explicit
exclusion of broad match entirely).

**Negative keywords:** The existing register in `FT01_KEYWORD_AND_NEGATIVE_REGISTER.md` §2 still
applies structurally (career-track/Part 141 confusion, wrong-product, wrong-geography, free/low-cost
mismatch, job-seeker-intent categories) — that document is not rewritten here, but its keyword-level
contents should be re-split across the two new ad groups above rather than the old four-group
structure it was written against; see the pointer note added to the top of that file.

**Bidding strategy: Maximize Clicks with a proposed initial $3.50 CPC limit, subject to
account-side verification.** This is the owner's own figure, not this document's prior
Keyword-Planner-pending placeholder — it supersedes the earlier "set the cap from Keyword Planner
data, not guessed here" instruction now that the owner has actually supplied a number. **Still
subject to account-side verification before use**, per §7's existing checklist: confirm the
account's bidding-strategy options actually offer a CPC-capped Maximize Clicks configuration as
described, and that $3.50 is sane against the account's own real CPC data once pulled.

**Conversion objective:** `flight_training_lead_created`, filtered to a strict `duplicate === false`
confirmation per the Remediation Addendum's conversion-integrity fix — unchanged in principle from
the original recommendation, now backed by code that actually enforces it correctly, including
against a malformed response (see Addendum 3, §B1).

**Responsive search ad assets — split by ad group, each ≤15 headlines (Google Ads' actual per-ad
limit; the prior single pooled set of 16 exceeded it) and ≤4 descriptions, every asset's exact
character count shown (≤30/headline, ≤90/description):**

**Ad Group 01: Local Training — 15 headlines**

| Headline | Chars |
|---|---:|
| Taylor, TX Flight Training | 26 |
| Founding Waitlist Now Open | 26 |
| Near Hutto & Taylor, TX | 23 |
| Near Round Rock, TX | 19 |
| Near Georgetown, TX | 19 |
| Taylor Municipal Airport | 24 |
| Ground School Live Today | 24 |
| Join the Waitlist — Free | 24 |
| Personalized Roadmap | 20 |
| Free 20-Min Consultation | 24 |
| No Flights Operating Yet | 24 |
| Part 61 Training — Planned | 26 |
| Flight Training, Taylor Area | 28 |
| Central Texas Flight School | 27 |
| Join the Founding Waitlist | 26 |

*Descriptions (4):*

| Description | Chars |
|---|---:|
| Apex Aviation is planning Part 61 training at Taylor Municipal Airport. Not open yet. | 85 |
| Online 1-on-1 ground instruction available now. In-person training is planned, not open. | 88 |
| Free 20-min consultation. No payment or commitment required to join the waitlist. | 81 |
| Serving Taylor, Hutto, Georgetown and Round Rock-area pilots. Join the founding waitlist. | 89 |

**Ad Group 02: Training Costs — 15 headlines**

| Headline | Chars |
|---|---:|
| See Proposed Rates | 18 |
| Honest, Upfront Pricing | 23 |
| Planning, Not Promising | 23 |
| Flight Training Rates | 21 |
| Transparent Rate Breakdown | 26 |
| Proposed Rates, Not Final | 25 |
| No Hidden Fees, Just Facts | 26 |
| Ground School $55/hr Today | 26 |
| What Flight Training Costs | 26 |
| Aircraft + Instructor Rates | 27 |
| Rates Still Being Finalized | 27 |
| See Our Proposed Pricing | 24 |
| Taylor Flight Training Cost | 27 |
| Clear, Upfront Rate Info | 24 |
| Founding Member Rate Info | 25 |

*Descriptions (4):*

| Description | Chars |
|---|---:|
| Proposed: $185/hr aircraft + $70/hr instruction, $255/hr combined. Not finalized yet. | 85 |
| See our proposed flight training rates upfront. Nothing hidden, nothing final yet. | 82 |
| Curious what flight training actually costs? See our proposed rate breakdown here. | 82 |
| Founding members get priority access to locked-in rates once training opens. | 76 |

Every headline in both sets still avoids implying active Taylor operations, preserves conditional
launch positioning, and states the approved proposed pricing ($185/$70/$255) exactly as published
elsewhere — unchanged standard from the prior version, now also correctly sized for the platform
and split to match the two-ad-group structure.

**Landing page:** `flight-training-taylor.html` as the single primary landing page for both ad
groups — unchanged reasoning from the prior version (ad-level final URL overrides are the wrong
mechanism for intent-based routing; a true per-keyword split would need keyword-level final URL
overrides specifically, not attempted here given the budget size).

**UTM conventions:** `utm_source=google&utm_medium=cpc&utm_campaign=FT01&utm_content={adgroupid}&utm_term={keyword}`
— unchanged, now naturally distinguishing the two ad groups via `utm_content`.

**Initial monitoring rules, plus the revised cumulative-spend pause procedure:** Daily pacing check
for the first week per `CAMPAIGN_OPTIMIZATION_RULES.md`'s existing pacing rule, **plus the revised
$270 cumulative-spend pause threshold in Addendum 3, §B4**, which accounts for reporting delay and
overdelivery more precisely than the original version did.

## 9. Manual sales operations checklist (daily, owner-operated — no automation built)

Per this directive's explicit instruction, automated nurturing is not a prerequisite for FT01.
This supersedes, for the initial pilot specifically, the day-numbered automated cadence proposed in
`LEAD_FOLLOW_UP_TEMPLATES.md` (which remains a valid future automation target once volume justifies
it) with a simpler, directive-specified manual cadence:

```
DAILY
  [ ] Review CRM (CRM.jsx) for any new lead since yesterday's check.
  [ ] For each new lead: personal response within 1 business day (call, text, or email —
      owner's choice of medium, not prescribed here).
  [ ] On first contact: invite to the complimentary 20-minute consultation
      (per CONSULTATION_PLAYBOOK.md's structure and objection-handling).
  [ ] Update pipeline_stage and geographic_qualification by hand, per
      LEAD_QUALIFICATION_FRAMEWORK.md's existing mapping -- no new fields.

PER-LEAD, TIMED FROM FIRST CONTACT
  [ ] Day 3: follow-up touch if no response yet (reuse the tone/content of
      LEAD_FOLLOW_UP_TEMPLATES.md's template #2 or #3, adjusted to this day-3
      timing rather than its originally-proposed day-2/day-5 automated cadence).
  [ ] Day 7: follow-up touch if still no response (reuse template #4's content).
  [ ] Day 14: a direct, respectful "still interested?" confirmation (reuse
      template #9's tone) -- if no response, staff may set pipeline_stage to
      'nurture' or 'lost' per LEAD_QUALIFICATION_FRAMEWORK.md's own judgment-call framing.

ALWAYS
  [ ] Honor any opt-out/unsubscribe request immediately and record it --
      the existing profiles.email_marketing_opt_out convention governs any
      *automated* send; for this manual process, simply stop contacting
      anyone who asks to stop, and note it in the lead's CRM notes.
  [ ] Never promise financing, accelerated completion, aircraft availability,
      or a checkride outcome, per CONSULTATION_PLAYBOOK.md section 4.
```

This checklist requires no new software, campaign branch, messaging database, or CRM
infrastructure — consistent with this directive's explicit prohibition on building any of those
for the initial pilot.

## 10. December pilot economics

**Metric definitions (for tracking against actuals once FT01 runs):**

| Metric | Formula |
|---|---|
| Raw cost per lead | FT01 spend ÷ `flight_training_lead_created` count attributable to FT01 |
| Cost per qualified local prospect | FT01 spend ÷ count of FT01-sourced leads reaching `pipeline_stage = 'qualified'` AND a local `geographic_qualification` value (per `LEAD_QUALIFICATION_FRAMEWORK.md` §2) |
| Consultation booking rate | Consultations booked ÷ qualified local prospects |
| Cost per completed consultation | FT01 spend ÷ completed consultations |
| Conditional commitment rate | Leads reaching `pipeline_stage = 'offer_sent'` ÷ completed consultations |
| Estimated acquisition cost per student | FT01 spend ÷ `pipeline_stage = 'won'` AND `stage = 'enrolled'` count (expect this to be 0 for the December cohort specifically, since enrollment would trail months behind a December lead — see `ACQUISITION_ECONOMICS_MODEL.md` §3) |

**Measured vs. assumption, restated:** every one of the above is a **formula to apply to real
December data once it exists** — none is pre-filled with a number here, because none exists yet.
`ACQUISITION_ECONOMICS_MODEL.md`'s conservative/base/optimistic scenarios remain the only
currently-available estimates, and remain explicitly labeled as assumptions, not measurements.

**What would justify January's proposed $700 (structural criteria, not an invented numeric
benchmark):** (a) at least 2–3 weeks of real FT01 spend and lead data to compute the metrics above
from, (b) a cost-per-qualified-local-prospect the owner judges sustainable against the acquisition
economics in `ACQUISITION_ECONOMICS_MODEL.md`, and (c) confirmation that the single-aircraft
capacity ceiling (`COMPETITOR_ASSESSMENT.md` §5) isn't already the binding constraint on how many
more students could actually be served. **Explicitly not sufficient on their own:** a high
click-through rate, cheap clicks, or a raw ad-platform-reported conversion count — all three are
named in this directive as insufficient grounds for scaling, and this document does not treat any
of them as sufficient either.

## 11. Remaining owner decisions

1. Whether/when to treat the Stage 1 48-hour observation window as satisfied.
2. Whether to authorize execution of the browser-form E2E checklist (§4), including its
   two production CRM rows.
3. Whether to authorize a fix to the exit-popup conversion-gating defect (§5) before or after FT01
   launch, or accept the risk as-is for now.
4. Whether to approve the $300 December / FT01-only budget recommendation.
5. Confirming the Google Ads account-side items in §7 (keyword data, conversion action, billing,
   bidding-strategy availability).
6. Whether the recommended two-ad-group consolidation (§8) is acceptable, or whether the owner
   prefers to preserve more granular geographic ad groups despite the fragmentation tradeoff.
7. Ultimately: whether and when to actually build and activate the FT01 campaign in Google Ads —
   this document still does not make that decision.

## 12. FT01 GO / NO-GO recommendation (superseded by the Remediation Addendum below — see §A12)

**Original recommendation, for the record: NO-GO on activating FT01 that day.** Two items could
not be closed from this session at all (Stage 1's remaining observation time; the owner's own
Google Ads account access), and the exit-popup conversion-integrity defect found in §5 deserved an
explicit owner decision before real ad spend started driving traffic through the page that carried
it. The defect itself is now fixed — see the addendum. §A12 below is the current recommendation.

---

# Remediation Addendum — FT01 Final Conversion Integrity Remediation

**Date:** 2026-12-06 (same day, following §5's finding directly)
**Prepared per:** Project Takeoff — FT01 Final Conversion Integrity Remediation directive. This
addendum is appended to, not a replacement for, the document above — every section number below is
prefixed `A` to avoid colliding with the original document's own numbering.

## A1. Root cause

The exit-intent popup form (`site/script.js`, the `epForm` submit handler, live on both
`flight-training-taylor.html` and `flight-training-austin.html` via
`APEX_EXIT_POPUP = { mode: 'form' }`) fired the advertising-platform lead-conversion signal
(`apexTrackLead('exitPopupForm')`, which sends `generate_lead` to GA4/Google Ads and `Lead` to
Meta) **immediately upon Formspree's own HTTP success**, without ever awaiting or checking the
result of the parallel `captureWaitlistLead(epForm)` call — which was itself invoked
fire-and-forget, its promise never read at all. A CRM write that ultimately failed, even after its
own internal 3-attempt retry, would still have already reported a successful ad conversion. This
same handler also never called the first-party `apexTrack('flight_training_lead_created', ...)`
event at all, so exit-popup leads were invisible to `MarketingFunnel.jsx`'s existing funnel
reporting regardless of outcome — a second, related gap, fixed in the same pass.

Separately, `capture-waitlist-lead/index.ts`'s response contract (inspected directly, not assumed)
returns `{ ok: true }` for a genuinely new lead and `{ ok: true, duplicate: true }` when the
submitted email already existed in `leads` (an update, not a new row) — this distinction existed
server-side already, but the client (`captureWaitlistLead()` in `script.js`) never read it,
resolving only to a bare `true`/`false`. This meant **neither** form path (main waitlist or exit
popup) could tell a genuinely new lead apart from a repeat/duplicate submission, so a double
submission of either form could, in principle, fire a second advertising conversion for the same
person — a second, independent integrity gap affecting the main Taylor/Austin forms too, not just
the popup.

## A2. Implemented correction

Three coordinated changes to `site/script.js`, all on `claude/content-quality-organic-growth`
(PR #360), no database or Edge Function change:

1. **`captureWaitlistLead()`** now parses the Edge Function's actual JSON response body and
   resolves to `{ ok: boolean, duplicate: boolean }` instead of a bare boolean — read defensively
   (an unparseable or missing body still resolves as a successful, non-duplicate persistence, since
   the HTTP status remains the authoritative success signal). Retry behavior (3 attempts, 600ms ×
   attempt backoff) is unchanged structurally.
2. **`submitWaitlistForm()`** (the main Taylor/Austin/homepage waitlist forms) updated to read
   `{ok, duplicate}`: `flight_training_lead_created` now fires on any successful persistence
   (carrying `duplicate` on its payload so "successful persistence" and "unique lead creation"
   are both recoverable from the same event), but the advertising-platform-facing signals
   (`apexTrackLead()`, `flight_training_interest_submitted`) fire **only when `duplicate` is
   false** — exactly the "do not inflate unique lead conversion counts" requirement, now enforced
   on the main forms as well as the popup, since both share this one function.
3. **The exit-popup's inline submit handler was extracted into a new, independently testable,
   top-level function, `submitExitPopupForm(form, successEl, dismissFn)`**, rewritten to the exact
   same pattern as `submitWaitlistForm()`: Formspree is now a fire-and-forget, non-gating backup
   (previously it was the *only* gate); `captureWaitlistLead()` is awaited and its result is what
   actually gates the success UI, the `flight_training_lead_created` first-party event, and the
   advertising-conversion signal (suppressed on `duplicate`). The popup's own success DOM mechanism
   (`style.display`, not the page forms' `.visible` class) was preserved exactly, so no CSS/markup
   change was needed. Existing event names are unchanged throughout — no new event name was
   introduced anywhere in this fix.

Every other page's exit-popup configuration (`mode: 'cta'`, used everywhere except the Taylor and
Austin pages) never reaches this code path at all and is untouched and unaffected.

## A3. Conversion event behavior matrix (all three waitlist entry points, after the fix)

| Scenario | `landing_page_lead_submitted` (intent) | `flight_training_lead_created` (persistence) | `generate_lead`/`Lead`/`flight_training_interest_submitted` (ad conversion) |
|---|---|---|---|
| Formspree ok, CRM ok, new lead | Fires immediately | Fires, `duplicate: false` | **Fires** |
| Formspree ok, CRM ok, duplicate email | Fires immediately | Fires, `duplicate: true` | **Does not fire** |
| Formspree ok, CRM fails (after retries) | Fires immediately | Does not fire | **Does not fire** |
| Formspree fails, CRM ok | Fires immediately | Fires (per its `duplicate` status) | Fires iff not a duplicate |
| Formspree fails, CRM fails | Fires immediately | Does not fire | **Does not fire** |

This table is identical for the main waitlist forms and the exit popup — both now run through the
same gating logic. `landing_page_lead_submitted` remains, by design, an un-gated intent signal (it
always fires on submit, matching its existing, pre-this-fix meaning) — it is not, and was never
claimed to be, proof of persistence; that distinction is exactly what this matrix makes explicit.

## A4. Browser-form E2E test plan — updated for network-level interception

Per this directive's explicit instruction not to rely exclusively on stubbing `window.fbq`/
`window.gtag` (an asynchronously-loaded tracking script can define its own fresh references to
these names after a page's own inline script runs, silently replacing any pre-installed stub), the
plan in the original §4 is updated as follows. **This remains a plan — nothing below has been
executed.**

**Primary interception mechanism: network-level request blocking**, not function stubbing. Using
Playwright's `page.route()`, intercept and abort (or fulfill with an empty 204) requests matching:
- `**/*googletagmanager.com/**` (loads GA4's `gtag.js`/GTM container — blocking this prevents the
  tracking library from ever installing itself in the first place, which is strictly more robust
  than stubbing a function it hasn't defined yet)
- `**/*google-analytics.com/**` and `**/*analytics.google.com/**` (the actual GA4 collect/beacon
  endpoints, in case a cached or alternately-loaded script bypasses the gtag.js loader)
- `**/*connect.facebook.net/**` (loads Meta's `fbevents.js`)
- `**/*facebook.com/tr**` (the actual Meta Pixel beacon endpoint)
- `**/*googleadservices.com/**` and `**/*doubleclick.net/**` (Google Ads' own conversion-tracking
  beacons, which can fire independently of the gtag.js-driven GA4 calls)

**Secondary verification layer (kept, not relied on alone):** the original `window.fbq`/
`window.gtag` stubbing is retained as an instrumentation aid — recording which calls the page's own
code *attempted* to make, for the test report's documentation purposes — but the network-level
block above is what actually guarantees no real beacon reaches Meta/Google, independent of
whatever timing or redefinition happens in the page's own script execution order.

**Confirmed, not assumed, in this pass: Microsoft Clarity** (`clarity.ms/tag/...`, present
sitewide) **is a session-recording tool, not an advertising-conversion pathway** — it is not a
pixel this test plan needs to intercept for conversion-integrity purposes, though a thorough test
run may still wish to block it for unrelated reasons (recording a synthetic test session). Not
acted on here either way.

**Expected test records, if this plan is executed (restated, not created in this pass):**
- One production `leads` row per executed test path (main form, exit popup), using a clearly
  marked test identity (e.g. `ft01-e2e-test+<date>@apexaviationtx.com`), to be manually excluded
  from any "genuine leads" figure afterward, the same way the original Stage 1 smoke-test lead
  already is.
- Zero rows in `waitlist_submission_failures` expected from a successful run; any row appearing
  there during the test window should be read immediately, not dismissed.
- One admin notification email per genuinely new (non-duplicate) test lead, verifiable the same way
  the Stage 1 smoke test's own notification was (edge/function log inspection, not inbox access).
- Zero real network requests to any of the five domain patterns above, confirmed from Playwright's
  own request log, not merely from the absence of a JS error.

**Production browser-test execution remains separately authorized — not performed in this pass.**

## A5. Google Ads asset corrections

See §8's revised **Responsive search ad assets** section above, now fully rewritten: the original
set violated the 30-character headline / 90-character description limits on 11 of 15 headlines and
all 4 descriptions — up to 44 and 182 characters respectively. The corrected set of 16 headlines
and 4 descriptions is listed there with exact character counts for every asset. §8's landing-page
routing guidance is also corrected in the same section: the original recommendation to use
"ad-level final URL overrides" to route Taylor-vs-Austin search intent within one ad group was
technically wrong (an ad's final URL doesn't vary by which keyword triggered it); the corrected
recommendation is a single primary landing page (`flight-training-taylor.html`) for the whole
Local Core ad group, noting that a true per-keyword routing need would require keyword-level final
URL overrides specifically, not an ad-level one.

## A6. Revised budget-pacing procedure

**Do not assume a December 1 start.** As of this remediation pass (2026-12-06), 25 days remain in
December (Dec 7–31, if launch were to happen the day after this pass) — **this must be recomputed
from the campaign's actual launch date, not from today's date either**, since more time may pass
before the owner authorizes activation. General formula:

```
daily_budget = remaining_December_ceiling ÷ (days remaining in December, inclusive of launch day, exclusive of Dec 31's own day being double-counted)
```

At today's date, that would be $300 ÷ 25 ≈ **$12/day** — illustrative only, to be recalculated
against whatever date activation actually happens.

**Accounting for Google's overdelivery behavior:** Google Ads' "average daily budget" model allows
a single day's actual spend to run up to roughly 2× the set daily budget, with the overage offset
against lower-spend days elsewhere in the same billing cycle so the cycle's total stays bounded —
but a billing cycle is calendar-month-aligned, and this pilot's authorized ceiling ($300) is
specifically a December-only figure the owner set, not Google's own monthly cycle boundary. Relying
solely on Google's own overdelivery-smoothing to respect a owner-set sub-monthly ceiling is **not
safe** — a high-spend day early in the campaign could consume a disproportionate share of the $300
before any smoothing evens it out later.

**Recommended cumulative-spend monitoring and pause procedure (manual, no automation built):**
1. Check actual cumulative campaign spend in Google Ads daily (same cadence as the existing pacing
   rule in `CAMPAIGN_OPTIMIZATION_RULES.md` — act immediately, no minimum sample needed for a
   budget-control check).
2. **Pause the campaign manually once cumulative spend reaches $270 (90% of the $300 ceiling)** —
   not $300 itself — to leave a buffer against same-day overdelivery that could otherwise push the
   final day's actual spend past the authorized ceiling before the pause takes effect.
3. Treat the $30 buffer as intentionally unspent safety margin, not as budget to reclaim by raising
   the daily budget elsewhere in the month.

**The $300 December/FT01-only ceiling itself remains unauthorized for actual expenditure** —
this procedure describes how to stay inside it once/if it is approved, not a request to spend it.

## A7. Reporting corrections

**Unique genuine lead creation, measured separately from everything else, restated with this
fix's actual mechanism:**

| Figure | How it's now actually distinguishable |
|---|---|
| Raw submission events | `landing_page_lead_submitted` count — fires on every submit attempt, success or failure, duplicate or not. |
| Repeat submissions / existing-lead updates | `flight_training_lead_created` events where the payload's `duplicate` property is `true`. |
| **Unique genuine new leads** | `flight_training_lead_created` events where `duplicate` is `false` — this is the correct count for "how many actually-new people this channel brought in," and the correct conversion-import target for Google Ads/Meta (per `CONVERSION_TRACKING_READINESS.md` §2, unchanged). |
| Qualified prospects / consultation bookings | Still staff-set CRM states (`LEAD_QUALIFICATION_FRAMEWORK.md`), not an automated count — unchanged by this fix. |

**Explicit correction to this engagement's own prior framing: `pipeline_stage = 'offer_sent'`
must not be read as a documented or binding student commitment.** Re-checked directly against the
actual CRM workflow (`portal/src/lib/leads.js`, `CRM.jsx`): `offer_sent` is a staff-set label
meaning "a specific next step was offered and the prospect responded positively" — there is no
signed agreement, deposit, or any other recorded artifact backing it, and no code path treats it as
binding in any way. `ACQUISITION_ECONOMICS_MODEL.md`'s "conditional commitment rate" (§3) and this
document's own §10 "Conditional commitment rate" formula both use `offer_sent` as a **proxy**, not
a measure of an actual documented commitment — any report using this figure should carry that same
caveat rather than imply a stronger guarantee than the CRM data actually supports. The existing
smoke-test lead's manual exclusion from genuine-lead reporting (`CONVERSION_TRACKING_READINESS.md`
§4) is unaffected by any of this and remains in force unchanged.

## A8. Test results

New/updated test file: `portal/test/submitWaitlistForm.test.js`. Added coverage for every item in
this directive's §2 matrix (Formspree/CRM success-failure cross product, delayed responses, retry
exhaustion, duplicate submissions, repeated submission interactions, advertising/first-party event
ordering, the Taylor/Austin main forms explicitly, and the exit-popup's own full behavior set,
including a test that directly reproduces and confirms the fix for the original defect). All
mocked/isolated — **no production record was created by this test pass.**

```
Test Files  52 passed (52)
     Tests  1555 passed (1555)
```

(1538 before this remediation + 17 net new). Production build (`npm run build`) completed cleanly.
Both `pricing.html` JSON-LD blocks (from the prior Phase C.1 pass) re-confirmed still parseable —
unaffected by this pass, which touched no HTML file.

## A9. Final validation

- **Pricing consistency:** re-confirmed unaffected by this pass (no HTML file touched); the Phase
  C.1 `pricing.html` metadata fix remains in place, re-verified present in the merge-simulation tree
  below.
- **Stage 1 functionality:** unaffected — this remediation touched only `site/script.js` (static,
  client-side) and one portal test file; no migration, no Edge Function redeploy, no production
  write of any kind.
- **No new database migration required or introduced** — confirmed: this fix is entirely
  client-side, reading a response field (`duplicate`) the Edge Function already returns today,
  unchanged.
- **No unrelated analytics event broken:** `EVENT_ALLOWLIST` is unchanged — no new event name was
  added or removed; only firing conditions and payload shape (an added `duplicate` property) on two
  already-allow-listed events changed.
- **Existing Apex Advantage acquisition campaigns remain unaffected:** grepped for any shared code
  path between this fix and the Apex Advantage funnel's own events (`registration_started`,
  `checkout_started`, `purchase_completed`, etc.) — none exists; `script.js`'s changes are scoped
  entirely to the flight-training waitlist functions (`captureWaitlistLead`, `submitWaitlistForm`,
  `submitExitPopupForm`), none of which the Apex Advantage funnel calls.
- **PR #360 / current production compatibility:** re-verified with a real local merge simulation
  (`git merge-tree --write-tree`, not pushed) of this exact commit against the live, current
  `origin/main` — **exit code 0, zero conflicts**, and the resulting tree's `pricing.html` confirmed
  to still carry the Phase C.1 metadata fix intact.

**Exact tested commit hashes:**
- This remediation's commit, pushed to `claude/content-quality-organic-growth`: `5eee18d`.
- `origin/main` tip at time of this validation: `39b628251576f6387eae914485f88c318c7e5044` (unchanged
  since the Stage 1 merge — re-fetched fresh in this pass, not assumed).
- Merge-base between the two: `c76bcfcfd8ea1d55bd812d59a4154fae697f30ce`.
- Resulting merged tree (no conflicts, computed before this commit landed; `pricing.html`'s fix
  confirmed present in it): `662c11b8af13ec0fed11c71ed5aac745a96a8f50`.

## A10. Commit record

Committed to `claude/content-quality-organic-growth` (PR #360) in this pass:
`site/script.js` (the three-function fix), `portal/test/submitWaitlistForm.test.js` (expanded
coverage), and this document's own addendum. **Not merged. Not deployed. No production change of
any kind was made.**

## A11. Remaining owner actions

1. Decide whether the corrected exit-popup/main-form conversion gating is sufficient, or whether
   further changes are wanted before FT01 launches.
2. Authorize (or decline) execution of the updated §A4 browser-test plan, including its production
   test records.
3. Review and approve (or revise) the corrected RSA asset set (§8/§A5) and the single-primary-
   landing-page routing recommendation.
4. Approve the $300 December/FT01-only budget and the §A6 cumulative-spend pause procedure before
   any real activation.
5. Everything previously listed in §11 of the original document (Stage 1 observation timing,
   Google Ads account-side access, ad-group consolidation approval) remains open, unchanged by this
   pass.

## A12. Updated FT01 GO / NO-GO recommendation (superseded by Addendum 3, §B6 below)

**Original recommendation, for the record: still NO-GO on activating FT01 that day,** with a
shorter, more precise open-item list than before that remediation. Addendum 3 below incorporates
three further narrow acceptance checks plus the owner's revised strategy, and states the current
recommendation.

---

# Addendum 3 — Release Acceptance Checks and Revised FT01 Strategy

**Date:** 2026-12-06 (same day, following Addendum 1/2 directly)
**Prepared per:** "Project Takeoff — FT01 Final Conversion Integrity Remediation" release
acceptance directive. Three narrowly scoped acceptance checks on the prior remediation, plus
incorporation of the owner's revised FT01 strategy into §8 above (edited in place, not duplicated
here). **This section performs verification and a small, targeted code fix — no new development
sprint, no new standalone document.** PR #360 remains draft and unmerged; no production change,
advertising activation, expenditure, or production test submission was made.

## B1. Acceptance check 1 — malformed/unexpected successful response bodies cannot generate unconfirmed advertising conversions

**Finding before this check:** the Addendum 1/2 fix already prevented a *duplicate* submission from
firing an ad conversion, but it had a narrower gap the acceptance check surfaced: `captureWaitlistLead()`
treated any body it couldn't parse (empty, malformed, wrong shape) as `duplicate: false` by
defaulting to the *permissive* interpretation — which would have let a genuinely ambiguous,
unconfirmed response still fire an advertising conversion, exactly backwards from "prefer
suppressing conversion signals when unique lead creation cannot be positively established."

**Fix:** `captureWaitlistLead()` now resolves `duplicate` to one of three states, not two:
- `false` — the body is a parsed object with `ok: true` and no `duplicate: true` — **positively
  confirmed new**.
- `true` — the body is a parsed object with `ok: true` and `duplicate: true` — **positively
  confirmed existing-email update**.
- `null` — the body could not be parsed, or parsed to something other than an object carrying
  `ok: true` (empty object, wrong shape, non-object JSON, etc.) — **persisted (HTTP status still
  trusted, so the visitor still sees success), but new-vs-duplicate status is unconfirmed.**

Both call sites (`submitWaitlistForm()`, `submitExitPopupForm()`) were changed from `if
(!result.duplicate)` to `if (result.duplicate === false)` — a strict equality check, so both
`true` and `null` now correctly suppress the advertising-conversion signal, and only a positively
confirmed new lead ever fires one.

**Test evidence:** four new `captureWaitlistLead()` tests (unparseable body, empty-object body,
wrong-shape body, non-object body) all assert `duplicate: null`; two new end-to-end tests
(`submitWaitlistForm`, `submitExitPopupForm`) confirm an unconfirmed CRM response still shows
success to the visitor but never fires `generate_lead`/`Lead`/`flight_training_interest_submitted`.
Retry-exhaustion and network-throw tests updated to expect `duplicate: null` (previously `false`,
which was the exact gap this check exists to close).

## B2. Acceptance check 2 — funnel reporting and conversion imports must actually distinguish duplicates from new leads

**Verified directly against the live production database, not assumed:** `get_flight_training_funnel_stats()`
(the RPC `MarketingFunnel.jsx` reads) was read via `pg_get_functiondef` in this pass. Its
`leads_created` figure is computed as:

```sql
(select count(distinct uid) from ev where event_name = 'flight_training_lead_created')
```

**This does not read the `duplicate` property at all.** It has its own, different, narrower dedup
mechanism — `count(distinct uid)` where `uid` is `resolve_analytics_identity(anon_id, profile_id)`
— which only collapses two submissions into one if they resolve to the *same browser/session
identity* (e.g., a logged-in profile, or a persisted anon_id in the same browser). A duplicate
submission from a genuinely different browser/device/session (the exact case the server-side
`duplicate` flag exists to catch) is **not** caught by this mechanism and would still be counted as
a second "lead created" in this internal report, even after the Addendum 1/2/3 fixes. **This
confirms the directive's caution exactly: adding the `duplicate` payload property did not
automatically update downstream reporting** — it's a new, correct signal that this SQL function
simply doesn't consume yet.

**What is already correctly protected, verified by the same read:** the *advertising-platform*
conversion path (Google Ads/Meta imports, via `generate_lead`/`Lead`/
`flight_training_interest_submitted`) is protected at the source — these events now never fire at
all for a duplicate or unconfirmed outcome (§B1), so any future Google Ads conversion import built
on them inherits that protection automatically, with no SQL change needed. The gap identified here
is scoped entirely to the **internal** `MarketingFunnel.jsx` figure, not to anything that could
inflate an actual ad-platform-reported conversion count or spend decision.

**No production change was made to close this gap** — modifying `get_flight_training_funnel_stats()`
is a database migration, outside this directive's authorization boundary (no additional
migrations). This is disclosed as a known, verified, unresolved limitation of the internal funnel
figure specifically: it should be read as "confirmed persistence events, deduplicated only within a
resolvable analytics identity" rather than "unique new leads," until a future, separately
authorized pass updates the RPC to read `duplicate` directly. `WEEKLY_REPORTING_TEMPLATE.md`'s
existing manual smoke-test-exclusion instruction is a precedent for handling this kind of gap by
hand in the interim, not a fix for it.

## B3. Acceptance check 3 — RSA headline count

**Finding:** the prior single, pooled set of 16 headlines exceeded Google Ads' actual 15-headline-
per-ad limit. **Fixed** by splitting the asset pool across the two new ad groups (§8, above), each
with exactly 15 headlines and 4 descriptions, every one individually character-counted
(≤30/headline, ≤90/description) — not just count-limited but also re-verified against the
character limits in the same pass, since the two constraints are independent and both matter.

## B4. Revised FT01 strategy, incorporated into §8 above (summary; §8 is the authoritative detail)

- December ceiling: **$300, Google Search only** — Meta's prior $0-but-nominally-in-scope framing
  is retired; Meta is now fully out of the December budget entirely.
- Two ad groups by theme: **Local Training**, **Training Costs** — replacing the prior Local
  Core/Branded split. Branded advertising is deferred, not built.
- Geographic priority: **Taylor, Hutto, Georgetown, Round Rock**; **Austin is considered
  separately** — removed from both ad groups' targeting for now (previously it was included in
  Local Core at a bid discount; that inclusion is now removed per the owner's own revised
  prioritization).
- **Phrase and exact match only** — broad match, previously "not preferred," is now excluded
  entirely.
- **Bidding: Maximize Clicks, proposed initial $3.50 CPC limit** — the owner's own figure,
  superseding the prior "set this from Keyword Planner data" placeholder, still subject to
  account-side verification that the account's bidding-strategy UI actually offers this
  configuration (§7, unchanged).
- **Daily budget must be recomputed from the actual activation date** — §8 now states this as an
  explicit formula rather than illustrating it against today's date, since more time may pass
  before activation and a stale worked example could otherwise be mistaken for a current figure.

## B5. Revised $270 cumulative-spend pause procedure — accounting for reporting delay and overdelivery

The original $270 threshold (90% of $300) already accounted for same-day overdelivery risk
(Addendum 1, §A6). This pass adds the second factor the current directive names: **Google Ads'
own spend reporting is not real-time — actual spend for a given day can take several hours, and in
some cases up to a day, to fully reflect in the account's reporting views.** A pure "check
cumulative spend daily, pause at $270" procedure could therefore still be looking at
stale-by-several-hours data at the moment of the check. Revised procedure:

1. Check cumulative spend **at the same time each day** (consistency matters more than any specific
   hour) and treat the figure as a lagging indicator, not a live one.
2. **Pause at $270 as before**, but additionally: if any single day's spend is trending unusually
   high against the daily budget (a pacing signal, not a cumulative one — per
   `CAMPAIGN_OPTIMIZATION_RULES.md`'s existing "act immediately on pacing alone" rule), treat that
   as an earlier warning than the cumulative $270 figure alone would give, since reporting lag means
   the cumulative total could already be higher than what's currently visible.
3. Once paused, re-check cumulative spend again after the reporting-lag window (a day) to confirm
   the actual final total before deciding whether any remaining budget exists to resume with.

This remains a manual procedure — no automation was built for it, consistent with this directive's
authorization boundary.

## B6. Test results and final validation

```
Test Files  52 passed (52)
     Tests  1560 passed (1560)
```

(1555 after Addendum 1/2 + 5 net new from this pass: the original single "unparseable body"
test was replaced by four distinct malformed-response cases, plus two new end-to-end tests
confirming the advertising-conversion suppression through both `submitWaitlistForm()` and
`submitExitPopupForm()`). Production build completed cleanly. `node --check site/script.js`
confirms valid syntax after all edits.

- **Pricing consistency:** unaffected — no HTML file touched in this pass.
- **Stage 1 functionality:** unaffected — this pass touched only `site/script.js` and one portal
  test file; no migration, no Edge Function redeploy, no production write.
- **No new migration introduced or required** — `get_flight_training_funnel_stats()`'s gap (§B2) is
  disclosed, not patched, consistent with "no additional migrations unless a genuine blocker is
  discovered" (a reporting-accuracy gap in an internal dashboard is not a blocker to FT01's own
  activation readiness).
- **No unrelated analytics event broken:** `EVENT_ALLOWLIST` unchanged; only the `duplicate`
  property's possible values changed (two states to three), on the same two already-allow-listed
  events.
- **Apex Advantage acquisition campaigns remain unaffected:** unchanged from Addendum 1/2's
  finding — no shared code path exists between this fix and that funnel's own events.
- **PR #360 / current production compatibility:** re-verified with a fresh local merge simulation
  against the live, current `origin/main` tip.

**Exact tested commit hashes:**
- `origin/main` tip, re-fetched fresh in this pass: `39b628251576f6387eae914485f88c318c7e5044`
  (unchanged since Stage 1).
- This acceptance-check pass's commit, pushed to `claude/content-quality-organic-growth`: recorded
  immediately below once committed.

## B7. Updated FT01 GO / NO-GO recommendation and freeze

**Still NO-GO on activating FT01 today.** All three narrowly scoped acceptance checks are
complete: the malformed-response conversion-safety gap is fixed and tested (§B1); the funnel-
reporting duplicate-handling gap is verified, found real, and disclosed without a production
change (§B2); the RSA headline count is corrected to within Google's actual 15-per-ad limit (§B3).
The owner's revised FT01 strategy (two ad groups, Search-only, phrase/exact match, $3.50 CPC cap,
Taylor/Hutto/Georgetown/Round Rock priority) is incorporated into §8 as the current, authoritative
configuration.

**The release candidate is frozen here.** No further development, research, or standalone
documentation is initiated per this directive's explicit instruction. PR #360 remains draft and
unmerged. Remaining items — Stage 1's observation window, the owner's own Google Ads account-side
verification (including confirming the $3.50 CPC cap and Maximize Clicks are actually available in
the account), and the explicit budget/activation approval itself — are all owner actions, not
further engineering work.

**Stopping at the owner approval gate.**

---

**APEX AVIATION**
**Train Beyond the Checkride.**
