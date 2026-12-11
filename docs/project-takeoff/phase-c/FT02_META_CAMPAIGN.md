# Phase C — FT02 Meta Ads Campaign Specification

**Date:** 2026-12-06
**Scope:** Phase 4 of the Marketing Activation directive. Campaign objective and audience strategy
for Meta (Facebook/Instagram). **No campaign is created, activated, or modified in any Meta Ads
account — this session has no Meta Ads connector** (`CURRENT_STATE_RECONCILIATION.md` §3). Creative
concepts and footage-integrity handling are covered in `CREATIVE_PRODUCTION_BRIEFS.md`; this
document covers campaign structure, objective, audience, and ad-copy compliance only.

---

## 1. Campaign objective

**Recommend: Leads objective (on-platform or website-conversion lead generation), not Awareness or
Traffic.** Reasoning: per `CONVERSION_TRACKING_READINESS.md` §2, the primary outcome Apex actually
needs is a confirmed CRM lead (`flight_training_lead_created`), not a click or an impression. A
Leads-objective campaign, pointed at the same `flight-training-taylor.html`/`-austin.html` pages
the Google campaign uses, keeps both channels optimizing toward the same real outcome rather than
toward a vanity metric. **No server-side Meta Conversions API exists today** (confirmed in
`CONVERSION_TRACKING_READINESS.md` §1) — meaning Meta's own optimization will be working from
client-side pixel signal only, with the known reliability caveats (ad blockers, browser privacy
restrictions) that implies. This is disclosed as a real limitation on how well Meta's algorithm can
actually optimize, not glossed over.

## 2. Audience strategy

| Dimension | Recommendation | Reasoning |
|---|---|---|
| Geography | Radius targeting centered on Taylor Municipal Airport (T74), tiered the same way as `FT01_GOOGLE_SEARCH_CAMPAIGN.md` §3 (Taylor/Hutto tightest, Round Rock/Georgetown standard, Austin included at a lower share of spend) | Consistency with the Google campaign's own geo logic, built from the same `LOCAL_MARKET_RESEARCH.md` drive-time findings — avoid diverging geo strategies across channels for no reason |
| Age | Adult pilots-in-training skew older than a typical social-platform core demographic — recommend a broad adult range (e.g., 25–65) rather than narrowing aggressively on age alone, since flight training attracts career-changers and retirees as well as young adults, and this engagement has no data suggesting which sub-segment is more likely to convert | No conversion-volume data exists yet to justify narrowing further |
| Interest/behavior targeting | Aviation-adjacent interests (general aviation, private pilot certification, local airports) as a *starting* signal, not a hard filter — Meta's own broad/Advantage+ targeting often outperforms narrow interest-stacking once some real conversion data exists to learn from | Consistent with the "don't over-narrow before there's data" reasoning already applied to Google's bidding strategy |
| Lookalike/retargeting audiences | **Not recommended yet.** A lookalike audience needs a seed list of real converters; today's entire lead history is 5 rows (`CURRENT_STATE_RECONCILIATION.md` §4), one of which is the smoke-test lead that must be excluded from any such seed list per `CONVERSION_TRACKING_READINESS.md` §4. This maps directly to FT03 (local retargeting), which `CAMPAIGN_ATTRIBUTION_SPEC.md` already defers until sufficient local audience volume exists — unchanged here. |

## 3. Ad copy compliance — identical constraints to FT01

Carried forward unchanged from `FT01_GOOGLE_SEARCH_CAMPAIGN.md` §4 and the landing pages'
own standing rules: no implied current operation, no date/price/aircraft/checkride-outcome
guarantees, every Taylor-location reference hedged as planned/proposed. Meta's own ad-review
policy additionally restricts certain claims in "personal finance"/"employment" adjacent verticals
(not squarely this one, but close enough that overclaiming career-outcome language — e.g., implying
a guaranteed path to an airline career, which isn't even Apex's actual program — risks ad
rejection independent of this engagement's own compliance rules).

## 4. Creative concepts — overview (full briefs in `CREATIVE_PRODUCTION_BRIEFS.md`)

Per the directive, three concepts:
- **Concept A — "The experience of flight"**: emotive, uses the owner's own daytime IMC
  (instrument meteorological conditions) cockpit footage.
- **Concept B — "Your journey starts here"**: emotive, uses the owner's own night-flight footage.
- **Concept C — "Flight training is coming to Taylor"**: direct-response, includes pricing,
  states the founding-waitlist offer plainly.

**Footage-integrity constraint, stated once here and governing every one of the above:** this
document and `CREATIVE_PRODUCTION_BRIEFS.md` do not claim to have reviewed, edited, or incorporated
any footage that has not actually been supplied to this session. No video file has been provided in
this conversation. Both documents are written as **shot lists and editing briefs** — instructions
for what to do once the owner's actual footage is reviewed — not as a claim that editing has
happened. Neither this document nor the creative briefs imply that the owner's personal flight
footage depicts a currently-operating Apex aircraft or active Apex flight-school operations; the
footage is the owner's own personal flying, used illustratively, and every brief says so explicitly
rather than leaving that ambiguous.

## 5. What this document does not do

- Does not create, activate, or modify any Meta Ads campaign, ad set, or audience.
- Does not claim any footage has been reviewed, edited, or incorporated — see §4 and
  `CREATIVE_PRODUCTION_BRIEFS.md`.
- Does not recommend a budget figure (Phase 9's job).

---

**Train Beyond the Checkride.**
