# Phase C — FT01 Keyword and Negative Keyword Register

> **Partially superseded:** the positive-keyword table below was organized against the original
> four/two-ad-group structure. The current, authoritative ad-group split is **Local Training** and
> **Training Costs** (`FT01_ACTIVATION_READINESS.md` §8, Addendum 3) — re-map each keyword below to
> whichever of those two themes it actually fits (location/waitlist intent → Local Training;
> cost/rate intent → Training Costs) when building the real campaign. The negative-keyword register
> in §2 below is unaffected by the ad-group change and still applies as-is.

**Date:** 2026-12-06
**Companion to:** `FT01_GOOGLE_SEARCH_CAMPAIGN.md`. **No keyword or negative is added to any live
Google Ads account by this document** — this is a reviewable register for whenever the owner builds
the actual campaign in their own account, informed by real Keyword Planner data this session
cannot access.

---

## 1. Positive keyword candidates, by ad group

| Ad group | Keyword | Suggested match type | Why included |
|---|---|---|---|
| Taylor/Hutto | flight school taylor tx | Phrase | Direct city + category match |
| Taylor/Hutto | flight training taylor texas | Phrase | Variant phrasing |
| Taylor/Hutto | learn to fly hutto | Phrase | Adjacent city, highest-confidence close commute per research |
| Taylor/Hutto | private pilot lessons taylor tx | Phrase | Certificate-specific intent |
| Taylor/Hutto | flight instructor taylor municipal airport | Exact | Airport-name-specific, very high intent, likely very low volume |
| Georgetown/Round Rock | flight school round rock tx | Phrase | City + category |
| Georgetown/Round Rock | flight lessons georgetown tx | Phrase | City + category |
| Georgetown/Round Rock | private pilot training round rock | Phrase | Certificate-specific |
| Austin (lower bid tier) | flight school austin tx | Phrase | High volume likely, but longer commute per research — bid lower, don't exclude |
| Austin (lower bid tier) | learn to fly austin texas | Phrase | Same reasoning |
| Austin (lower bid tier) | private pilot lessons austin | Phrase | Same reasoning |
| Branded | apex aviation taylor | Exact | Branded defense |
| Branded | apex aviation flight training | Exact | Branded defense |

**No volume, CPC, or competition-level figure is attached to any row above.** Per
`FT01_GOOGLE_SEARCH_CAMPAIGN.md` §2, that data does not exist in this session and must come from
the owner's own Keyword Planner access before any bid is actually set.

## 2. Negative keyword register

Organized by the reason each negative exists, so the register stays maintainable rather than a
flat undifferentiated list:

**Career-track / Part 141 confusion** (Apex is Part 61 only; per `COMPETITOR_ASSESSMENT.md`, ATP,
AeroGuard, and US Aviation Academy are real, distinct Part 141 career-pipeline competitors in the
same catchment, and their searchers are not Apex's target):
- airline pilot school
- part 141 flight school
- zero to airline
- flight school financing (Apex has no financing program to offer — see `CONSULTATION_PLAYBOOK.md`
  objection #5; a click from this term would be actively misleading to serve)

**Wrong product entirely:**
- flight simulator for sale
- flight attendant school / flight attendant training
- drone pilot license
- flight tickets / flights to taylor tx (literal airline-ticket search leakage, a known risk for
  any "flight" + city-name keyword set)

**Wrong geography** (per `LOCAL_MARKET_RESEARCH.md`'s own disclosed gap — Pflugerville/Elgin drive
time to T74 specifically is unverified, so these are held out of *positive* targeting; as
negatives, they prevent accidental broad-match bleed from the Austin ad group reaching searchers in
cities materially farther from T74 than Austin itself):
- flight school houston
- flight school san antonio
- flight school dallas

**Free/low-cost intent mismatch** (Apex's model is a paid, founding-member waitlist, not a free
program):
- free flight lessons
- flight school scholarship

**Job-seeker intent, not student intent:**
- flight instructor jobs
- hiring flight instructor

## 3. Maintenance note

This register is a starting point, not a final list — in any real Google Ads account, the search
terms report after even one week of real spend will surface negatives this desk-research pass
cannot anticipate (per `CAMPAIGN_OPTIMIZATION_RULES.md`, Phase 10, which covers the ongoing review
cadence). Nothing here should be treated as a one-time, complete negative list.

---

**Train Beyond the Checkride.**
