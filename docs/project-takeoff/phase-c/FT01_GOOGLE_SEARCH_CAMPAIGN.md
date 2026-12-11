# Phase C — FT01 Google Search Campaign Specification

> **Superseded:** the campaign structure, ad groups, bidding strategy, and RSA assets below reflect
> the original Phase 3 draft. `FT01_ACTIVATION_READINESS.md` §8 (as of its Addendum 3) is the
> current, authoritative FT01 configuration — two ad groups (Local Training, Training Costs),
> Google Search only, phrase/exact match, Maximize Clicks with a $3.50 CPC cap, and
> Taylor/Hutto/Georgetown/Round Rock geographic priority with Austin considered separately. This
> file is kept for its background reasoning (keyword-strategy rationale, ad-copy compliance
> constraints) and is not rewritten here — read `FT01_ACTIVATION_READINESS.md` for what to
> actually build.

**Date:** 2026-12-06
**Scope:** Phase 3 of the Marketing Activation directive. A campaign-structure, geo-targeting,
ad-copy, and bidding-strategy specification for a Google Search campaign, built from
`LOCAL_MARKET_RESEARCH.md`, `COMPETITOR_ASSESSMENT.md`, and `CONVERSION_TRACKING_READINESS.md`.
**No campaign is created, activated, or modified in any Google Ads account by this document — this
session has no Google Ads connector at all (`CURRENT_STATE_RECONCILIATION.md` §3), so there is
nothing here to activate even informally.** Every keyword-volume and CPC figure that would
ordinarily come from Keyword Planner or Search Console is explicitly marked as unavailable rather
than estimated from a generic national average, per the directive's instruction.

---

## 1. Campaign structure

```
FT01 | Flight Training | Taylor-Austin | Search
├── Ad Group: Taylor/Hutto — flight training (tightest geographic match, highest priority)
├── Ad Group: Georgetown/Round Rock — flight training
├── Ad Group: Austin — flight training (broader, lower bid priority — see §3)
└── Ad Group: Branded / near-exact ("apex aviation taylor", etc.)
```

Four ad groups, not one, so geographic intent signals (someone searching "flight school taylor tx"
vs. "flight school austin tx") can get differently-tuned copy and bids rather than one undifferentiated
message — directly informed by `LOCAL_MARKET_RESEARCH.md`'s finding that Austin is a meaningfully
longer commute than Hutto/Round Rock/Georgetown.

## 2. Keyword strategy

**No real search-volume or CPC data is available for this pass** (no Keyword Planner/Search
Console access). The keyword groupings below are structural candidates based on standard flight-
training search intent patterns and the city-tier findings in `LOCAL_MARKET_RESEARCH.md` — **every
number a real campaign would need (volume, CPC, competition level) must come from the owner's own
Google Ads account before this spec is finalized into an actual campaign build.** This is stated
here, not worked around with an invented placeholder number.

| Ad group | Candidate keyword themes (match type: phrase/exact preferred over broad, given tiny expected volume) |
|---|---|
| Taylor/Hutto | "flight school taylor tx", "flight training taylor texas", "learn to fly hutto", "private pilot lessons taylor tx", "flight instructor taylor municipal airport" |
| Georgetown/Round Rock | "flight school round rock tx", "flight lessons georgetown tx", "private pilot training round rock" |
| Austin (broader) | "flight school austin tx", "learn to fly austin texas", "private pilot lessons austin" — **lower priority/bid tier**, per the commute-distance finding in `LOCAL_MARKET_RESEARCH.md` §2 |
| Branded | "apex aviation taylor", "apex aviation flight training" |

**Full negative-keyword register is its own deliverable** — see
`FT01_KEYWORD_AND_NEGATIVE_REGISTER.md`.

## 3. Geographic targeting — avoid unnecessarily broad targeting

Per the directive's explicit instruction, targeting should not default to "Austin metro" or a
state-level radius. Recommended structure, built directly from `LOCAL_MARKET_RESEARCH.md` §2's
drive-time findings:

| Tier | Cities | Rationale | Bid priority |
|---|---|---|---|
| 1 (tightest) | Taylor, Hutto | ~15–20 min to T74, highest-confidence drive-time sources | Highest |
| 2 | Round Rock, Georgetown | ~20–30 min, Georgetown's exact figure unresolved (source disagreement, flagged in `LOCAL_MARKET_RESEARCH.md`) | Standard |
| 3 (widest, deliberately capped) | Austin proper | 43–45 min off-peak, "closer to an hour" at peak per the same research | Lower bid modifier, not excluded outright — Austin-specific landing pages already exist and already draw real traffic |
| Not targeted | Pflugerville, Elgin | Drive time to T74 specifically **could not be verified** in Phase 2 research — recommend holding these out of paid geo-targeting until a direct map check resolves the gap, rather than guessing they're commute-viable |

**Radius-based targeting**, centered on Taylor Municipal Airport (T74)'s coordinates rather than a
city-name list, is the more precise implementation once built in-platform — city-name targeting is
used here only because it maps cleanly to the research already done.

## 4. Compliant ad copy — constraints and example lines

**Hard constraints, carried directly from this engagement's own standing rules** (same ones
already enforced on the live landing pages, per `LANDING_PAGE_ALIGNMENT.md`):
- No headline or description may imply Apex currently operates in-person flight training at T74
  or anywhere else today.
- No guarantee of a specific opening date, price, aircraft availability, or checkride outcome.
- Every reference to the Taylor location must be hedged as planned/proposed, consistent with the
  landing pages it sends traffic to.

**Example compliant headlines (illustrative, not final ad copy pending the owner's own review):**
- "Flight Training Planned for Taylor, TX" / "Founding Member Waitlist — Taylor Municipal Airport"
- "Part 61 Flight School Coming to Taylor" / "Join the Waitlist — No Cost, No Commitment"
- "Online Ground School Available Today" (the one claim that's actually true right now, and a
  legitimate way to capture search intent from someone not ready to wait for T74 to open)

**Example non-compliant headline, named so it is not accidentally used:** "Learn to Fly in Taylor,
TX Today" — implies current operation; must not be used.

**Destination:** the ad group's matching landing page (`flight-training-taylor.html`,
`flight-training-austin.html`, etc.) — reusing existing pages per `CAMPAIGN_ATTRIBUTION_SPEC.md`'s
existing "no new pages needed" finding, carried forward unchanged here.

## 5. Bidding strategy recommendation, with reasoning

**Recommendation: start on manual CPC or "Maximize Clicks" with a hard daily budget cap, not an
automated Target CPA/Target ROAS strategy, for at least the first weeks of spend.**

Reasoning:
- Target CPA/ROAS strategies need a meaningful volume of the specific conversion event they're
  optimizing toward before Google's own algorithm has anything to learn from. Today's entire known
  conversion history is **5 leads, ever**, across the whole program's lifetime
  (`CURRENT_STATE_RECONCILIATION.md` §4) — effectively zero signal for an automated strategy to
  train on, and the smoke-test lead should not count toward even that small number
  (`CONVERSION_TRACKING_READINESS.md` §4).
- `flight_training_lead_created` is the correct conversion event to eventually import into Google
  Ads as a conversion action (per `CAMPAIGN_ATTRIBUTION_SPEC.md`'s Workstream 5 update) — but
  **no evidence exists that any Google Ads conversion action has actually been configured**, since
  this session cannot see the account at all. Confirming/creating that conversion action is a
  precondition for any automated bidding strategy, and is the owner's own action item, not
  something resolvable from this repository.
- A capped manual/Maximize-Clicks approach lets the campaign gather enough real `leads` volume with
  attribution (once `LEADS-05`'s UTM columns land — see `CONVERSION_TRACKING_READINESS.md` §5) to
  make a future switch to automated bidding a data-informed decision instead of a guess.

**Budget pacing is covered in `ACQUISITION_ECONOMICS_MODEL.md` (Phase 9), not here** — this
document specifies the bidding *mechanism*, not the dollar amount.

## 6. What this document does not do

- Does not create, enable, or modify any Google Ads campaign, ad group, keyword, or bid — there is
  no account access from this session to do so with.
- Does not state a specific CPC, search volume, or quality score for any keyword — every such
  figure is explicitly marked unavailable rather than invented.
- Does not recommend a specific budget number (Phase 9's job).

---

**Train Beyond the Checkride.**
