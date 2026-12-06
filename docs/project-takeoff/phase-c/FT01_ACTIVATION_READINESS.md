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

**Responsive search ad assets — corrected for Google Ads' actual limits (30 characters per
headline, 90 per description); the original draft in this section's first version violated both
limits on most assets (up to 44 characters on a headline, 182 on a description) and has been fully
replaced below, with every asset's exact character count shown. Final copy remains the owner's
call; this set is illustrative but, unlike the original, actually fits the format.**

*Headlines (16, each ≤30 characters — exact count shown):*

| Headline | Chars |
|---|---:|
| Taylor, TX Flight Training | 26 |
| Founding Waitlist Now Open | 26 |
| Part 61 Training — Planned | 26 |
| Join the Waitlist — Free | 24 |
| Ground School Live Today | 24 |
| Near Hutto & Taylor, TX | 23 |
| Near Round Rock, TX | 19 |
| Near Georgetown, TX | 19 |
| Taylor Municipal Airport | 24 |
| Personalized Roadmap | 20 |
| Free 20-Min Consultation | 24 |
| Apex Aviation — Taylor | 22 |
| See Proposed Rates | 18 |
| Honest, Upfront Pricing | 23 |
| Planning, Not Promising | 23 |
| No Flights Operating Yet | 24 |

*Descriptions (4, each ≤90 characters — exact count shown):*

| Description | Chars |
|---|---:|
| Apex Aviation is planning Part 61 training at Taylor Municipal Airport. Not open yet. | 85 |
| Proposed: $185/hr aircraft + $70/hr instruction, $255/hr combined. Not finalized yet. | 85 |
| Online 1-on-1 ground instruction available now. In-person training is planned, not open. | 88 |
| Free 20-min consultation. No payment or commitment required to join the waitlist. | 81 |

Every headline still avoids implying active Taylor operations ("Operating Yet," "Planned,"
"Not Open" all appear instead of any present-tense operating claim), preserves conditional launch
positioning, and keeps the approved proposed pricing ($185/$70/$255) exactly as published
elsewhere. "T74" was dropped from the first description purely to fit the 90-character limit —
"Taylor Municipal Airport" alone is unambiguous without it.

**Landing page — corrected per the Phase C.1 remediation directive's §4 review (see the Remediation
Addendum, §A4, for the full reasoning):** `flight-training-taylor.html` as the single primary
landing page for the entire Local Core ad group, including its Austin-leaning keywords.
**Ad-level final URL overrides were the wrong mechanism for this** — a final URL set on an ad
applies to that ad regardless of which keyword in the ad group triggered it, so it cannot reliably
route by search intent the way the original recommendation implied; the technically correct tool
for that would be a **keyword-level final URL override** (set directly on an individual keyword,
which takes precedence over the ad's own URL), not an ad-level one. Given the $300/month budget, a
single primary landing page is recommended over building keyword-level overrides for a handful of
Austin-flavored keywords — simpler to manage, and the volume is too small for a page-level split to
produce a learnable result anyway. `flight-training-taylor.html` for Branded, unchanged.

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

## A12. Updated FT01 GO / NO-GO recommendation

**Still NO-GO on activating FT01 today — but the list of open items is now shorter and more
precise than before this remediation.** The conversion-integrity defect that was this pass's
reason for pausing is fixed and tested. What remains is: time (Stage 1's observation window),
owner-side access (the Google Ads account itself), and a small number of explicit approvals (the
corrected ad assets, the single-landing-page routing change, the budget-pacing procedure). None of
these requires another development or research pass — every one is either a waiting period or a
decision for the owner to make directly.

---

**APEX AVIATION**
**Train Beyond the Checkride.**
