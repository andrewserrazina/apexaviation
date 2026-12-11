# SEO03 — Measurement Plan

## Supplied baseline (Google Search Console, 2026-09-08 to 2026-12-07, 90 days)

| Page | Impressions | Clicks | CTR | Avg. position |
|---|---:|---:|---:|---:|
| /blog-how-many-simulator-hours-count-toward-instrument-rating | 914 | 10 | 1.09% | 6.19 |
| /weight-balance | 660 | 9 | 1.36% | 16.70 |
| /blog-when-to-go-around-pilot-landing-decisions | 589 | 1 | 0.17% | 8.48 |
| /blog-what-is-scenario-based-training | 477 | 2 | 0.42% | 15.71 |
| /private-pilot-acs-study-guide | 364 | 7 | 1.92% | 12.56 |
| /private-pilot-oral-exam-prep | 188 | 0 | 0.00% | 7.72 |

These are historical page-level GSC metrics supplied for this task, not independently re-verified current rankings, and not a claim about any specific keyword, query volume, or competitor position.

## Evaluation window

- **Post-deployment window**: 28 settled days starting the day after this PR is merged and deployed to production (GSC data typically has a 2-3 day reporting lag; "settled" means using data only once it's no longer subject to revision).
- **Comparison baseline**: the immediately preceding 28-day period before deployment (not the 90-day table above, which is useful for prioritization only, per the brief's own instruction).

## Metrics to pull for each of the 6 pages, both periods

- Page impressions
- Organic clicks
- CTR
- Impression-weighted average position
- Where attribution is available: organic-sourced registrations (free portal signups), Mock Oral / Private Instruction bookings, and Checkride Prep purchases, attributed using GA4's **session default channel group / source-medium** (filtered to `organic search`) combined with the **landing page** dimension for one of these 6 URLs, then joined to the existing conversion events already fired on this site (`generate_lead`, `flight_training_interest_submitted`, `contact_form_submitted`, purchase/booking events where present).
- **Correction from the original SEO03 report**: a GA4 event's `page_path` property alone (the page a user was *on* when an event fired) does **not** establish that the originating session's acquisition channel was organic search, nor that the user's first-touch landing page was one of these 6 URLs — a session can land organically on one of these pages and convert several pages later, or land elsewhere and simply pass through one of them. Source/medium plus the landing-page dimension (both standard GA4 dimensions, no new tracking needed) are required to make this an actual organic-landing-page attribution, not just a same-page event correlation. No new analytics events were added in this PR.

## How to read the result

- An improvement in CTR with a stable or improved position is the strongest signal the metadata/snippet changes (Section 2-3) worked, since position is driven by many factors outside this PR's control.
- A position change in either direction within 28 days should **not** be treated as caused by this PR. Google's own re-crawl/re-rank timelines vary per page and per query, other sites' content changes continuously, and six pages is too small a sample to isolate causation from normal rank volatility.
- This document does not and cannot predict what the 28-day numbers will be. No projection, volume estimate, or ranking forecast is made here.

## What this PR does NOT include

- No Search Console API access exists in this session; this plan describes what to pull manually (or via whatever GSC access the owner already has) after the window closes, not a dashboard or automated export.
- No new analytics events were added. Existing GA4/Meta Pixel tracking on all 6 pages is unchanged from before this PR.
