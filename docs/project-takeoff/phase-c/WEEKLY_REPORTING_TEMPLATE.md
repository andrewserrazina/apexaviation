# Phase C — Weekly Reporting Template

**Date:** 2026-12-06
**Scope:** Phase 11 of the Marketing Activation directive. A reusable weekly report format, built
entirely on existing tools (`portal/src/pages/MarketingFunnel.jsx`, `portal/src/pages/CRM.jsx`) —
**no new dashboard is proposed.** This is a template with instructions for filling it from existing
screens, not a new piece of software.

---

## 1. Why no new dashboard

Per the directive's own instruction, a new dashboard is built only if an essential reporting gap
cannot be addressed with existing tools. `MarketingFunnel.jsx`'s "Flight Training Lead Funnel"
section (added in Phase B, `ANALYTICS-05`) already reports landing-page views, waitlist
started/submitted, and confirmed leads created, plus pipeline-stage and location-segment
breakdowns, from the same date-range-picker architecture the rest of that page already uses.
`CRM.jsx` already has the Follow-Ups board and pipeline/geographic filters needed for the sales-
pipeline section below. Nothing in this template requires new code.

## 2. Report sections and where each figure comes from

### Section 1 — Advertising
| Metric | Source |
|---|---|
| Spend by channel (FT01/FT02) | The ad platform's own account reporting (Google Ads / Meta Ads Manager) — not this repository; no connector exists here to pull it automatically, so this is a manual entry each week. |
| Clicks, impressions, CTR | Same — ad-platform native reporting. |
| Cost-per-confirmed-lead | Spend ÷ confirmed leads attributable to that channel for the week (from Section 2 below) — computed by hand until `LEADS-05`'s attribution columns exist to automate the join. |

### Section 2 — First-party acquisition (from `MarketingFunnel.jsx`)
| Metric | Source |
|---|---|
| Landing-page views by page | Flight Training Lead Funnel section, this week's date range |
| Waitlist started / submitted | Same section |
| Confirmed leads created (`flight_training_lead_created`) | Same section — **this is the number that should be cross-checked against the ad platforms' own reported conversions, not assumed to match exactly, per `CONVERSION_TRACKING_READINESS.md`'s attribution-gap disclosure.** |
| **Genuine new leads this week** | Confirmed leads created, **minus** any row matching the known smoke-test lead ID (`0c7f2408-4712-4890-ae91-9e9aa3430e4e`) if it happens to fall in the reporting window — it will not recur week to week since it is a single historical row, but the rule is stated here so whoever fills this template never forgets to check. **The existing smoke-test record must never be counted as a genuine prospect in this or any other report.** |

### Section 3 — Sales pipeline (from `CRM.jsx`)
| Metric | Source |
|---|---|
| Leads by `pipeline_stage` | CRM pipeline board, filtered to this week's new/updated leads |
| Leads by `geographic_qualification` | CRM geographic filter |
| Overdue follow-ups | Existing Follow-Ups board, "overdue" column |
| Leads qualified this week (per `LEAD_QUALIFICATION_FRAMEWORK.md`'s stages) | Manual read of CRM notes/stage changes — this is a staff judgment call, not a system-computed figure, exactly as documented in that framework |

### Section 4 — Business performance
| Metric | Source |
|---|---|
| Cumulative enrollments (all time) | CRM, `pipeline_stage = 'won'` AND legacy `stage = 'enrolled'` (per `LEAD_QUALIFICATION_FRAMEWORK.md` §2) |
| Month-to-date spend vs. ceiling | Manual, against `ACQUISITION_ECONOMICS_MODEL.md`'s published ceilings |
| Any `waitlist_submission_failures` rows | Direct Supabase query (per `STAGE_1_POST_DEPLOYMENT_CLOSEOUT.md` §5's existing read-only monitoring procedure) — should be zero; any non-zero count is a data-integrity issue, not a marketing metric, and should be flagged separately from the rest of this report |

## 3. Template (copy this structure each week)

```
Week of: [date range]

ADVERTISING
  FT01 spend: $___   clicks: ___   CTR: ___%
  FT02 spend: $___   clicks: ___   CTR: ___%
  Cost per confirmed lead (FT01 / FT02): $___ / $___

FIRST-PARTY ACQUISITION
  Landing page views (by page): ___
  Waitlist started / submitted: ___ / ___
  Confirmed leads created: ___
  Genuine new leads (confirmed leads, smoke-test row excluded if present): ___

SALES PIPELINE
  New: ___  Contacted: ___  Qualified: ___  Offer sent: ___  Won: ___  Lost: ___  Nurture: ___
  Overdue follow-ups: ___
  Notable qualification-stage movement this week: [narrative]

BUSINESS PERFORMANCE
  Cumulative enrollments (all time): ___
  Month-to-date spend vs. ceiling: $___ / $___
  waitlist_submission_failures this week: ___ (should be 0)
```

## 4. What this document does not do

- Does not build, propose, or request a new dashboard, page, or RPC.
- Does not count the smoke-test lead as a genuine prospect under any circumstance.
- Does not populate a single real week's data — this is the template, not a filled report; no
  reporting period has actually occurred since no campaign is live yet.

---

**Train Beyond the Checkride.**
