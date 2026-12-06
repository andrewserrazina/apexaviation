# Phase C — Final Owner Review Package

**Date:** 2026-12-06
**Prepared per:** Marketing Activation & Sales Enablement / Development and Operational
Preparation Directive v1.0. This is the capstone synthesis of all 12 phases; it draws on, but does
not duplicate, the 17 other documents in this directory. **This package makes a readiness
recommendation only — it is explicitly not an activation decision, and activates nothing.**

---

## 1. Executive summary

Phase C delivered a complete planning-and-preparation pass for activating two initial ad channels
(FT01 Google Search, FT02 Meta) in support of Apex's planned Taylor Municipal Airport (T74) flight
school. The underlying lead-capture and CRM infrastructure (Stage 1, deployed earlier today) is
working correctly and already production-tested at the API level. The campaign specs, keyword/
negative registers, creative briefs, qualification framework, consultation playbook, follow-up
templates, acquisition-economics model, optimization rules, and reporting template are all
complete and internally consistent with each other and with the live site.

**However, this package's own checklist (`MARKETING_ACTIVATION_CHECKLIST.md`) found 8 of 14
activation-gate items not fully met** — most materially: the Stage 1 observation window was barely
begun at the time of this reconciliation, no browser-form end-to-end test has been run, no creative
footage has been reviewed, no automated follow-up sequence is built, and no real ad-platform account
data (keyword volume, CPC) exists to finalize bids against. **The recommendation below is: the
planning and preparation work is complete and ready for owner review; the campaigns themselves are
not yet ready to activate.** This is a readiness recommendation, not a decision — the owner decides
when and whether to activate.

## 2. Infrastructure readiness

- Stage 1 (PR #361) is deployed and verified: migrations v169–171 applied, `capture-waitlist-lead`
  v24 active, smoke test passed at the API level (`CURRENT_STATE_RECONCILIATION.md` §2).
- The Stage 1 production observation window (24–48 hours) was only ~33 minutes elapsed at last
  check — **this will resolve with time alone, and should be re-confirmed, not re-timed from this
  document's own timestamp, before activation.**
- A true browser-form end-to-end test remains unexecuted; a concrete, ad-pixel-safe plan for one
  exists (`CONVERSION_TRACKING_READINESS.md` §3) but running it — even in its local/isolated form —
  requires separate authorization, since it still writes one production CRM row.
- `LEADS-04` (rate-limiting) and `LEADS-05` (UTM/click-id columns on `leads`) remain unbuilt,
  unchanged since Phase B — campaigns can launch without them, with coarser attribution than ideal.

## 3. Market evidence

- `LOCAL_MARKET_RESEARCH.md`: Taylor/Hutto/Round Rock sit within a plausible ~20–30 minute commute
  of T74; Austin is a real but materially longer commute (43–60+ min); Pflugerville/Elgin's exact
  drive time to T74 could not be verified and are recommended held out of paid geo-targeting until
  resolved.
- `COMPETITOR_ASSESSMENT.md`: no competitor operates directly from Taylor Municipal Airport itself —
  a genuine, verified local-market gap — but every direct Part 61 competitor found operates a
  materially larger fleet (12–15 aircraft) than Apex's planned single Cherokee, and every competitor
  found has at least some public review history, which Apex does not yet have.
- Both documents disclose real data gaps (exact drive times, competitor fleet-count discrepancies,
  no search-volume/CPC data) rather than filling them with invented figures.

## 4. Channel strategy and exact campaign configuration

- **FT01 (Google Search):** `FT01 | Flight Training | Taylor-Austin | Search`, four ad groups
  (Taylor/Hutto, Georgetown/Round Rock, Austin, Branded), tiered geo-bidding, manual CPC/Maximize
  Clicks recommended over automated bidding given near-zero historical conversion volume
  (`FT01_GOOGLE_SEARCH_CAMPAIGN.md`). Full keyword/negative register in
  `FT01_KEYWORD_AND_NEGATIVE_REGISTER.md`.
- **FT02 (Meta):** Leads objective, geo-tiered to match FT01, broad age targeting, no lookalike
  audience yet (insufficient seed data), identical ad-copy compliance rules to FT01
  (`FT02_META_CAMPAIGN.md`).
- **Recommended December allocation: FT01 $300 / FT02 $0** — a deliberate deviation from the
  earlier $210/$90 split, reasoned in `ACQUISITION_ECONOMICS_MODEL.md` §2 from FT02's creative not
  yet being ready and the statistical case for concentrating a very small initial budget.

## 5. Creative requirements

Three concepts specified (`FT02_META_CAMPAIGN.md` §4, full briefs in
`CREATIVE_PRODUCTION_BRIEFS.md`): Concept A (daytime IMC footage), Concept B (night-flight footage),
Concept C (direct-response with pricing). **None of the owner's footage has been supplied to or
reviewed by this session.** A mandatory privacy/consent/aircraft-identification/audio review
(`CREATIVE_PRODUCTION_BRIEFS.md` §0) must happen before any of this footage is published, regardless
of how complete the shot lists and editing briefs are on paper.

## 6. Budget and scenarios

Proposed ceilings: December $300, January $700, February $1,500 (total $2,500) — planning figures,
not authorized spend. Conservative/base/optimistic acquisition scenarios are modeled in
`ACQUISITION_ECONOMICS_MODEL.md` with every rate explicitly labeled as an assumption, not measured
data (this engagement has 5 leads, ever, and one historical enrollment — not enough to measure a
real conversion rate from). The single-aircraft capacity ceiling is flagged as a real constraint on
how much the optimistic scenario can actually be served, independent of ad performance.

## 7. Qualification criteria and sales process

`LEAD_QUALIFICATION_FRAMEWORK.md` maps a five-stage model (Raw inquiry → Qualified local prospect →
High-intent prospect → Conditionally committed student → Enrolled student) entirely onto existing
CRM fields, introducing no new column or pipeline stage. `CONSULTATION_PLAYBOOK.md` provides a
~20-minute structure and nine scripted objection responses, each checked against the directive's
prohibition on promising financing, accelerated completion, aircraft availability, or checkride
outcomes.

## 8. Reporting methodology

`WEEKLY_REPORTING_TEMPLATE.md` reuses `MarketingFunnel.jsx` and `CRM.jsx` entirely — no new
dashboard. Explicitly instructs excluding the smoke-test lead from any "genuine leads" figure by
hand, since no schema-level exclusion mechanism exists or is proposed.

## 9. Activation dependencies (what must happen before FT01/FT02 could responsibly go live)

1. Stage 1's 24–48 hour observation window must actually complete (time-based, not a task).
2. The browser-form E2E test (`CONVERSION_TRACKING_READINESS.md` §3) should run, under separate
   authorization, before trusting conversion numbers at scale.
3. `pricing.html`'s meta/og-description defect (`LANDING_PAGE_ALIGNMENT.md` §1) should be fixed,
   at least if any ad or share destination touches that specific page.
4. Real footage must be supplied and reviewed (`CREATIVE_PRODUCTION_BRIEFS.md` §0) before FT02
   creative is finalized.
5. Real Keyword Planner data should inform final FT01 keyword/bid decisions
   (`FT01_KEYWORD_AND_NEGATIVE_REGISTER.md`).
6. A Meta Ads and Google Ads account connection (owner-side) is needed to actually build either
   campaign — nothing in this session can create one.
7. The follow-up nurture sequence should at minimum be built in dry-run mode before leads start
   arriving with no automated follow-up at all (`LEAD_FOLLOW_UP_TEMPLATES.md` §3).

## 10. Remaining owner decisions

- Whether/when to treat the Stage 1 observation window as satisfied.
- Whether to authorize the browser-form E2E test, and accept its one-production-row cost.
- Whether to approve the recommended FT01-only December allocation over the original 50/50-ish
  split.
- Which footage to supply for creative production, and sign-off on the privacy/consent review once
  footage exists.
- Whether/when to actually connect and fund real Google Ads / Meta Ads accounts.
- Whether to build the follow-up nurture sequence (even dry-run) before or after first campaign
  launch.
- Ultimately: whether and when to activate FT01/FT02 at all — this package does not make that
  decision.

## 11. GO / NO-GO recommendation — on readiness only

**NO-GO on immediate activation; GO on proceeding to the next stage of owner review and the
specific dependency-closing steps in §9.** The planning and documentation work itself is complete
and internally consistent. The eight unmet checklist items in `MARKETING_ACTIVATION_CHECKLIST.md`
are not cosmetic — they include a safety-relevant observation window still in progress, an untested
E2E path, and creative that cannot legally/ethically be published until reviewed. None of them is
unusually hard to close, but none should be skipped to launch sooner. This recommendation addresses
**readiness of the plan**, not whether or when the owner should actually spend money — that
activation decision is explicitly reserved to the owner, per the directive's own repeated
instruction.

---

**Train Beyond the Checkride.**
