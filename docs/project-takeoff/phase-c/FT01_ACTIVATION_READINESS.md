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

## 8. Recommended FT01 configuration

**Campaign name:** `FT01 | Flight Training | Taylor-Austin | Search`

**Daily budget:** ~$10/day (from the $300 December ceiling ÷ ~30 days) — set as an actual daily
budget cap in-platform, not just a mental target.

**Campaign duration:** Continuous within December, re-evaluated at month-end against
`ACQUISITION_ECONOMICS_MODEL.md`'s criteria for whether to continue into January's $700 ceiling.

**Geographic targeting (consolidated from the earlier four-tier proposal, reasoned below):**
Radius targeting centered on Taylor Municipal Airport (T74), covering Taylor/Hutto/Round
Rock/Georgetown at full bid, Austin included at a **location bid adjustment of roughly −20 to −30%**
rather than a separate ad group (see ad-group consolidation below) — reflecting the longer commute
found in `LOCAL_MARKET_RESEARCH.md` without excluding real existing Austin-page traffic. Pflugerville
and Elgin remain excluded from paid targeting until their drive time to T74 is independently
confirmed.

**Location presence setting:** "Presence" (people physically in the targeted area), not "Presence
or interest" — appropriate for a genuinely local service business, and avoids paying for clicks
from people merely searching about the area from elsewhere.

**Ad groups — consolidated from the earlier four-group proposal to two:**

| Ad group | Rationale for consolidation |
|---|---|
| **Local Core** (Taylor/Hutto/Round Rock/Georgetown/Austin keywords together, Austin bid-adjusted as above) | At ~$10/day, four ad groups fragment the budget into samples too small for any of them to generate a usable signal in a month. One combined ad group concentrates impressions, giving Quality Score and ad-strength signals a real chance to develop before February's larger budget arrives. The city-tier distinction is preserved through location bid adjustments instead of separate ad groups — same targeting precision, less fragmentation. |
| **Branded** (`apex aviation taylor`, `apex aviation flight training`) | Kept separate — branded traffic has fundamentally different intent and should never compete against or dilute the Local Core group's learning. |

**Keywords and match types:** As listed in `FT01_KEYWORD_AND_NEGATIVE_REGISTER.md` §1, phrase/exact
match preferred over broad given the tiny expected volume — unchanged from that document, now
consolidated into the two ad groups above rather than four.

**Negative keywords:** The full register in `FT01_KEYWORD_AND_NEGATIVE_REGISTER.md` §2, unchanged.

**Bidding strategy — one explicit recommendation, not presented as interchangeable:**
**"Maximize Clicks" with a manual max-CPC cap**, the cap set from the owner's own Keyword Planner
CPC data (§7) rather than guessed here. Reasoning: Target CPA/ROAS strategies need meaningful
conversion volume to learn from, and this program's entire historical conversion count is
effectively zero (`ACQUISITION_ECONOMICS_MODEL.md` §3) — an automated-to-a-conversion-goal strategy
would be optimizing blind. Pure, uncapped Manual CPC demands active, frequent bid management that
isn't a reasonable ask for a $10/day campaign nobody is going to adjust hourly. Maximize Clicks with
a hard CPC ceiling is the middle path: automated execution within a bound the owner sets, generating
the volume needed to actually learn something before committing to a smarter strategy in January.
**This is based on general current Google Ads platform capability, not a live check of this
specific account — confirm against the account's actual bidding-strategy options during setup
(§7).**

**Conversion objective:** `flight_training_lead_created` (once a matching conversion action is
confirmed or created in the account, per §7) — not clicks, not Formspree submissions, not the
exit-popup path flagged in §5 as having its own integrity issue.

**Responsive search ad assets (compliant, illustrative — final copy is the owner's call):**

*Headlines (15):*
"Flight Training Planned for Taylor" · "Founding Member Waitlist — Taylor, TX" · "Part 61 Training
Coming to Taylor" · "Join the Waitlist — No Cost" · "No Commitment to Join the List" · "Online
Ground School Available Today" · "Flight Training Near Hutto & Taylor" · "Flight Training Near
Round Rock, TX" · "Flight Training Near Georgetown, TX" · "Planned Training at Taylor Municipal
Airport" · "Personalized Training Roadmap" · "Free 20-Min Consultation Available" · "Apex Aviation
— Taylor, TX" · "See Proposed Flight Training Rates" · "Transparent, Honest Pricing Plan"

*Descriptions (4):*
"Apex Aviation is planning Part 61 flight training at Taylor Municipal Airport (T74), subject to
airport authorization. Join the founding waitlist — no payment or commitment required." · "Proposed
rates: $185/hr aircraft + $70/hr instruction, $255/hr combined — not finalized. See what's planned
and what's already live today." · "Online 1-on-1 ground instruction is available now. In-person
training is planned, targeting March 2027, pending airport and aircraft arrangements." · "Founding
members get a complimentary 20-minute consultation and a personalized training roadmap. Join the
waitlist to stay updated."

**Landing page:** `flight-training-taylor.html` for the Local Core ad group's Taylor/Hutto-leaning
keywords; `flight-training-austin.html` for its Austin-leaning keywords within the same ad group
(via ad-level final URL overrides, not a separate ad group); `flight-training-taylor.html` for
Branded.

**UTM conventions:** `utm_source=google&utm_medium=cpc&utm_campaign=FT01&utm_content={adgroupid}&utm_term={keyword}`
— standard, auto-tagging-compatible, consistent with `CAMPAIGN_ATTRIBUTION_SPEC.md`'s existing
FT01 convention.

**Initial monitoring rules:** Daily pacing check for the first week (per
`CAMPAIGN_OPTIMIZATION_RULES.md`'s pacing rule — act immediately on pacing alone, no minimum
sample), first search-terms review after the first full week, everything else per that document's
existing table — unchanged, not re-specified here.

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

## 12. FT01 GO / NO-GO recommendation

**NO-GO on activating FT01 today.** Two items cannot be closed from this session at all (Stage 1's
remaining observation time; the owner's own Google Ads account access), and one newly-found
conversion-integrity defect (§5) deserves an explicit owner decision before real ad spend starts
driving traffic through the page that carries it. **GO on proceeding directly to closing those
specific items** — this is a substantially shorter list than before this directive, and nothing
remaining requires another broad research or development pass. The next real milestone, per this
directive's own framing, is a genuine qualified local prospect — not another document.

---

**APEX AVIATION**
**Train Beyond the Checkride.**
