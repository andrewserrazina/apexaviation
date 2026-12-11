# Phase C — Acquisition Economics Model

**Date:** 2026-12-06
**Scope:** Phase 9 of the Marketing Activation directive. Budget ceilings, channel allocation, and
acquisition scenarios. **Every dollar figure below is a proposed planning ceiling, not authorized
expenditure.** No budget has been set, approved, or spent in any ad account.

---

## 1. Budget ceilings (proposed maximum spend for planning purposes only)

| Month | Proposed ceiling |
|---|---|
| December | $300 |
| January | $700 |
| February | $1,500 |
| **Total** | **$2,500** |

These figures are planning ceilings carried from the directive itself, not derived from any new
evidence in this pass — restated here for completeness, not independently re-justified.

## 2. December channel allocation — recommending a change from the earlier even split, with reasoning

**The directive's own earlier planning document proposed FT01 $210 / FT02 $90 for December. This
model recommends concentrating the full December ceiling into FT01 (Google Search) instead, and
deferring FT02 spend to January**, per the directive's own instruction to deviate from an arbitrary
split where the evidence supports it. The evidence:

1. **FT02's creative is not actually ready to spend money behind.** Per `CREATIVE_PRODUCTION_BRIEFS.md`
   §0, every concept requires a privacy/consent/aircraft-identification/audio review of footage that
   has not been supplied to this session — meaning FT02 cannot responsibly launch on December 1
   regardless of budget, while FT01's ad copy (text-only, no video) has no equivalent production
   dependency.
2. **A $300 monthly budget split two ways produces two statistically meaningless samples instead of
   one marginally-meaningful one.** At any plausible CPC, $90 in a month buys too few clicks to learn
   anything about Meta performance specifically — concentrating the same dollars into one channel at
   least gives FT01 a slightly better chance of generating an interpretable result before February's
   larger ceiling arrives.
3. **Search captures existing intent; a brand-new, unreviewed local flight school has no existing
   brand awareness for an interruptive placement (Meta) to build on yet.** Someone already typing
   "flight school taylor tx" is a qualitatively different, more immediately actionable signal than
   someone scrolling past a feed ad for a program that doesn't operate anywhere yet.

**Recommended December allocation: FT01 $300 / FT02 $0.** FT02 begins in January once creative
review (Phase 4 §0) is actually complete, at a split to be set once FT01's own December performance
gives at least some real signal to inform it, rather than guessing a January split now.

## 3. Acquisition scenarios — conservative / base / optimistic

**Explicit framing, restated before any numbers:** this engagement has essentially zero historical
paid-channel conversion data (5 leads ever, none attributable to a paid campaign — see
`CURRENT_STATE_RECONCILIATION.md` §4). Every rate below is a **labeled assumption**, not a measured
input, constructed from the structural facts that *are* known (keyword/audience candidates, the
single-aircraft capacity ceiling from `COMPETITOR_ASSESSMENT.md` §5) rather than from any real CPC
or conversion-rate figure, because none exists to use.

| Input | Conservative | Base | Optimistic | Status |
|---|---|---|---|---|
| Monthly ad spend (Dec, FT01 only) | $300 | $300 | $300 | Measured (proposed ceiling) |
| Assumed CPC (illustrative only — no real data) | $4.00 | $2.50 | $1.50 | **Assumption, not measured** — flight-training/local-service CPCs vary widely and this session has no Keyword Planner access to pull a real figure |
| Resulting clicks | ~75 | ~120 | ~200 | Derived from the above assumption, inherits its uncertainty |
| Assumed click→confirmed-lead rate | 2% | 4% | 7% | **Assumption** — no comparable local flight-training landing-page conversion rate exists to measure from |
| Resulting confirmed leads (`flight_training_lead_created`) | ~1–2 | ~5 | ~14 | Derived |
| Assumed lead→enrollment rate | 5% | 10% | 20% | **Assumption** — this engagement has exactly one historical enrollment ever (`CURRENT_STATE_RECONCILIATION.md` §4), not a rate large enough to extrapolate from |
| Resulting December-cohort enrollments (eventual, not immediate — enrollment would follow months after a December lead, once the location actually opens) | 0 | 0–1 | 1–2 |

**Single-aircraft capacity ceiling, disclosed rather than ignored:** even the optimistic scenario's
1–2 incremental December-cohort enrollments must be read against the fact that Apex's plan is one
aircraft and one primary instructor (`COMPETITOR_ASSESSMENT.md` §5) — a hard ceiling on concurrent
students regardless of how many leads any campaign generates. A materially stronger-than-optimistic
result would not translate into proportionally more trained students without first solving a
capacity problem this model does not attempt to solve. This is relevant to Phase 10's scale/pause
conditions, not ignored there either.

## 4. On "operating contribution" vs. net profit — explicit distinction

Any revenue figure implied by the enrollment estimates above (hours × $255/hr combined rate) is, at
most, an **estimated operating contribution** — revenue less the direct, marginal cost of flying
those specific hours (fuel already included in the $185/hr aircraft rate; instructor time is the
$70/hr figure already charged to the student, not a separate cost born here). **This is explicitly
not net profit.** It excludes aircraft ownership/lease fixed costs, insurance, hangar/tie-down fees,
administrative and marketing time (including the ad spend itself), and any other fixed overhead.
No net-profit figure is calculated or implied anywhere in this document.

## 5. On student retention — explicitly not assumed

This model does not assume any multi-course, repeat-purchase, or referral-driven lifetime value
beyond the single certificate course a lead is modeled as pursuing. No evidence exists in this
engagement (one historical enrollment, status unknown beyond `pipeline_stage = 'won'`) to support a
retention or repeat-business assumption, so none is made.

## 6. What this document does not do

- Does not authorize any spend — every figure is a planning ceiling or a labeled assumption.
- Does not claim any CPC, conversion rate, or enrollment rate as measured fact.
- Does not calculate or imply a net-profit figure.
- Does not assume student retention beyond one modeled course.

---

**Train Beyond the Checkride.**
