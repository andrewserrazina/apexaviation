# Phase C — Campaign Optimization Decision Rules

**Date:** 2026-12-06
**Scope:** Phase 10 of the Marketing Activation directive. Decision rules for once a campaign is
actually running — **none of these rules are being applied to a live campaign now; nothing is
running yet.** Every rule below explicitly guards against the directive's own stated risk: making a
material decision on a tiny, noisy sample.

---

## 1. The governing constraint, stated once, applied throughout

Per `ACQUISITION_ECONOMICS_MODEL.md` §3, a plausible December result is on the order of **1–14
confirmed leads for the entire month.** At that volume, a single day's data, or even a single
week's, is not a sample size any rule below should trigger a material decision from. Every rule
that follows specifies a minimum observation window precisely to prevent that mistake — this is the
central discipline this document exists to enforce, not an afterthought.

## 2. Decision rules

| Area | Rule | Minimum sample/window before acting |
|---|---|---|
| **Pacing** | If daily spend is tracking to blow through the monthly ceiling, pause the campaign's own daily budget (not the account) immediately — this is a budget-control rule, not a performance judgment, so no minimum sample applies. | None — act immediately on pacing alone. |
| **Search-term review** (FT01 only) | Review the actual search terms report and add negatives for clearly irrelevant queries. | After the campaign has accumulated enough impressions to have a search-terms report at all — typically the first full week, not the first day. |
| **Negative-keyword expansion** | Add a new negative only for a term that has actually appeared and is clearly mismatched (see `FT01_KEYWORD_AND_NEGATIVE_REGISTER.md` categories) — do not add a negative speculatively for a term that merely sounds risky but hasn't shown up. | Evidence-driven, not calendar-driven — act whenever a real mismatched term appears, however early. |
| **Geo review** | Reassess whether a tier-3 (Austin) or untargeted (Pflugerville/Elgin) area should move tiers, based on where confirmed leads are actually coming from. | At least 4 weeks and at least 10 confirmed leads — fewer than that, geographic performance differences are indistinguishable from noise. |
| **Creative comparison** (FT02, once running) | Compare Concept A/B/C performance against each other. | At least 2 weeks of concurrent run time per creative, and enough spend for each to have accumulated a meaningful number of clicks — do not call a winner from one strong day. |
| **Lead quality review** | Cross-reference paid-channel leads against `LEAD_QUALIFICATION_FRAMEWORK.md`'s stages — are FT01/FT02 leads reaching "qualified local prospect," or stalling at "raw inquiry"? | At least 4 weeks, since qualification itself requires a staff conversation that takes its own time to happen. |
| **Consultation conversion** | Once `SCHED-01` exists and consultations are actually happening, track what share of consultations lead to `pipeline_stage = 'offer_sent'` or further. | At least 10 completed consultations — fewer than that, a single unusually good or bad call will swing the rate dramatically and misleadingly. |
| **Attribution reconciliation** | Periodically cross-check `leads.source_campaign`/`source_content` (or the future UTM columns, once `LEADS-05` lands) against what the ad platforms themselves report, to catch tracking drift early. | Monthly — frequent enough to catch drift, infrequent enough not to over-index on day-to-day noise. |
| **Budget redistribution between FT01/FT02** | Shift budget toward whichever channel shows a meaningfully lower cost-per-confirmed-lead. | At least 4 weeks of concurrent spend on both channels, and at least 5 confirmed leads attributable to each — below that, a redistribution decision is a coin flip dressed as data. |
| **Pause conditions** | Pause a channel if it produces zero confirmed leads after a full month of spend at its planned budget, *and* the search-term/creative review (above) found no clear fixable cause. | A full month — not a bad week. |
| **Scale conditions** | Only scale spend beyond the existing monthly ceilings once (a) a channel shows a cost-per-confirmed-lead the owner judges sustainable, sustained for at least 4 weeks, **and** (b) capacity exists to actually serve the resulting demand — per `ACQUISITION_ECONOMICS_MODEL.md` §3's single-aircraft ceiling, generating more leads than one aircraft/instructor can train is not a win. | 4+ weeks of sustained performance, plus an explicit capacity check — both conditions, not either alone. |

## 3. What this document explicitly refuses to do

- **No universal benchmark is stated anywhere in this document** (e.g., no claim like "a good
  flight-school landing page converts at X%") — every threshold above is a sample-size/time-window
  rule, not a performance-target number, because no verified industry benchmark was available to
  cite honestly (`COMPETITOR_ASSESSMENT.md` found no competitor conversion-rate data at all).
- **No rule in this document authorizes a budget increase past the Phase 9 ceilings** — the scale
  condition above describes when scaling *would* be justified, it does not itself approve any new
  spend.

---

**Train Beyond the Checkride.**
