# SEO-01 release report

Review against main 3d1dc878. [Before and after metadata](metadata.md) · [Mobile captures](mobile.jpg) · [Desktop captures](desktop.jpg)

## Verified baseline and URL policy

The supplied Search Console summary spans September 16 through December 15, 2026. Google web search produced 16,902 impressions and 183 clicks, with 1.08% CTR and a weighted average position of 18.71. The 1,759 generative AI impressions and 26 clicks are already included. The most recent complete 30 days had 12,402 impressions and 94 clicks (0.76% CTR). These periods overlap. They do not establish a trend on their own.

The brief reports 70 historical clean/HTML pairs. The raw pair export was unavailable. The repository scan found 84 HTML files under site. Of these, 64 are in the sitemap, 19 declare noindex and one is an admin handoff to the operations host. All 64 entries are unique HTTPS URLs on apexaviationtx.com, with a slash at root and extensionless, slashless page paths elsewhere. Every listed page has a matching canonical and og:url. Robots allows crawling and references this sitemap. The navigation and JSON-LD scan found no .html references to mapped public pages. Authentication and private app paths use separate routing. The Systems Lab directory retains its slash.

| Page | Historical alternative | Source evidence |
|---|---|---|
| /private-pilot-acs-study-guide | /private-pilot-acs-study-guide.html | One document, clean canonical, OG and sitemap |
| /apex-advantage | /apex-advantage.html | Same |
| /private-pilot-training | /private-pilot-training.html | Same |
| /instrument-rating-training | /instrument-rating-training.html | Same |
| /programs | /programs.html | Same |

Cloudflare Pages clean URLs are the existing convention. The repository records native 308 behavior. The home aliases use 301 rules, retired city pairs use permanent redirects and the final wildcard serves the 404 page. The legacy index.html rule has a nonstandard 301! suffix and relies on platform index normalization according to its comment. WWW handling is outside these static rules. No evidence justifies adding redirect layers, altering canonical paths or changing indexability. Sitemap changes update modification dates only.

All 45 production probes across the five examples (HTTPS apex, HTTPS WWW, HTTP apex, each with clean, .html and trailing-slash paths and a query marker) were blocked by the workspace network. These results cannot establish origin status, chains or Google-selected canonicals. A separate sitemap sweep stopped at the first blocked connection. Run `python3 scripts/check-search-urls.py > urls.jsonl` from a connected host. It reports all mapped URL pairs plus the variant matrix, flags loops, query loss, temporary or multi-hop redirects and unexpected final URLs. Confirm anomalies with GET, then inspect the selected canonical in Search Console. Consolidate only a demonstrated issue and preserve incoming queries. Live FAA, Apple, Cornell and Systems Lab checks also encountered proxy 403 responses.

## Intent, content and next steps

The six strongest opportunities below use the supplied impressions, clicks and average positions. Each priority page now has an intent-specific H1 and consistent search and social snippets. Existing article schema keeps its author and publication date. No new schema types or AI-specific tags.

| Page | Impressions / clicks / position | Reader question and action |
|---|---|---|
| Simulator credit | 1,167 / 12 / 6.21 | Compare BATD and AATD limits under §61.65, keep combined-limit examples and open the instrument calculator after credit review. |
| Go-around | 843 / 1 / 8.46 | Lead with an unsafe landing decision and runway example. Keep the stabilization guidance, point to the handbook instead of its index PDF and offer a readiness check. |
| Austin airports | 327 / 1 / 9.02 | Compare tower practice with non-towered operations, check routing before leaving KEDC and reach the Taylor waitlist directly. |
| Oral exam prep | 246 / 1 / 7.63 | Explain a passenger change and CG decision, then rehearse 23 follow-up questions. |
| Austin Class C | 241 / 1 / 6.95 | Explain two-way communication under §91.130. Distinguish equipment above Class C from a 30 NM Mode C veil in the diagram and text. Link to Airspace Mastery. |
| Apex Advantage | 168 / 1 / 8.39 | Distinguish the free account, paid practice and instructor booking. Offer the web lab and iPhone app without interrupting registration. |

The ACS guide connects systems study to account creation. Mock oral questions lead to instructor availability. Checkride Prep offers the actual product preview before checkout. The self-check leads to the readiness assessment. Weight and balance connects to the existing free calculator signup destination. The 30-day plan links knowledge report codes to the ACS guide and offers an optional iPhone study link. Existing App Store links use Apple ID 6813649836. No automatic app redirects or native lab promises.

The O-360 article and pitot-static cross-links shipped in #391 and remain in place. The released web registry and signed-out tests confirm /systems-lab/o360-engine and /systems-lab/ return through the existing login destination keys. No entitlement, payment, database or native changes.

## Local availability

The Taylor proposal links to the full-rate calculator. Instrument training links back to simulator credit guidance. Program introductions distinguish planned flights from online study. Commercial metadata no longer promises a specific IFR aircraft. No change to proposed $185 wet rental or $70 instruction. March 2027 depends on airport approval, aircraft arrangements and operational readiness. Confirm actual instructor openings through scheduling before accepting bookings.

Round Rock and Georgetown already distinguish nearby airports from Apex's proposed Taylor base. Cedar Park and its HTML alias already redirect to /service-areas, which links to Austin. Austin states the launch dependencies. Retain those pages and avoid town-by-town copies. Reconfirm all operating claims when agreements change.

## Measurement

Tagged links use the site's existing gtag path. The only added parameter is a fixed destination label. Use the built-in page path for source reporting. No form values, IDs, new cookies, SDKs or campaign tags were added. Existing campaign forwarding on signup links and the existing checkride checkout flow remain intact.

| Funnel step | Signal and interpretation |
|---|---|
| Educational referrals | study_resource_click with signup, checkride_prep, readiness, mock_oral, oral_questions, acs, instrument_budget, training_budget, taylor_interest, simulator_credit or airspace. Only tagged links are covered. |
| Portal | Existing registration_started on Apex Advantage signup links. The product exploration link formerly emitted this event and now records only a referral. Count successful registration_completed events separately. Do not sum GA sign_up with the same registrations. |
| Labs | systems_lab_cta_click for the pitot-static and Apex Advantage hub links. Keep engine_article_cta_click on the engine article. Compare with systems_lab_hub_viewed and systems_lab_opened after login. |
| Checkride Prep | Existing checkride_prep_secondary_cta_click for the hero preview. Compare checkout_started with purchase_completed filtered to checkride_prep. |
| Readiness | Compare readiness_assessment_started with readiness_assessment_completed and downstream practice clicks. |
| iPhone | app_store_click on home, Apex Advantage and the 30-day plan measures outbound intent only. |
| Training | Compare waitlist_form_started and backend-confirmed flight_training_lead_created by landing page. Exclude duplicates and review qualified inquiry outcomes in the CRM. |

Expect a break in historical registration-start counts after correcting the product link. Validate event visibility under the site's consent settings in a nonproduction analytics property. No real lead, purchase or signup was generated.

## Editorial queue

| Priority | Topic | Existing coverage and recommendation |
|---|---|---|
| 1 | Instrument hours | Refresh the simulator credit and instrument-hours-that-count articles together. Separate device caps from logbook eligibility. |
| 2 | Private oral prep | Expand /private-pilot-oral-exam-prep with a complete examiner follow-up sequence linking to existing mock questions. |
| 3 | Weight and balance examples | Extend /weight-balance with a checked passenger swap and fuel-burn example using the same sample aircraft. |
| 4 | Maneuvering speed and weight | The calculator covers Va. Consider a dedicated explanation only after confirming distinct query demand. Use approved aircraft data. |
| 5 | Common checkride mistakes | Build on /blog-private-pilot-checkride-readiness and the existing self-check. Audit overlap before splitting a new page. |
| 6 | Magnetos and electrical failures | Expand the existing O-360 question with a conventional versus electrically dependent ignition comparison. |
| 7 | Stalls and spin awareness | Use /spin-awareness and mock oral material for recognition and prevention scenarios. Require instructor review and aircraft-specific limitations. |
| 8 | Piston engines and four strokes | Already published in #391. Monitor the article and lab handoff before adding content. |

## Release checks and monitoring

Local validation passed on December 16 Austin time.

- Portal lint exited successfully with existing warnings in untouched files. Build passed. All 2,023 tests across 78 suites passed after correcting the Taylor waitlist label.
- All 105 Systems Lab and estimator Node tests passed. The production package included 210 files and excluded four unreleased lab files.
- Chromium verified 18 pages at 320, 375, 768 and 1440 pixels, including CTA destinations, event isolation, preview navigation and registration tracking. The engine regression separately verified diagrams, keyboard access and signed-out lab return paths. No horizontal page overflow was observed.
- Scanned the 64 sitemap documents for static links, fragments and parseable JSON-LD. Portal fragments for mock oral and private instruction are app routes. Internal technical checks passed. Live URL behavior remains unverified.

To reproduce, run the portal lint, build and test scripts, Node lab and estimator suites, and production packager. With SITE_DIR pointing at the package, run test/seo01_browser.py and test/piston_engine_article.py via Python Playwright. The browser harness intercepts requests and uses a signed-out stub. Screenshots use locally intercepted copies of the site's font families. Review the PR for CI status.

After owner-approved release, inspect the five URL pairs and the six high-impression pages. Check rendered HTML, mobile usability, status, declared and selected canonical, query retention, sitemap discovery and any snippet rewrites. Submit the existing sitemap only if it needs refreshing. Record the release date and any simultaneous campaigns.

At days 7, 14 and 28, then monthly, compare complete periods of equal length by landing page, query, country, device and position band. Start with the go-around page's 1 click on 843 impressions. Track impressions, clicks, CTR and position alongside organic referrals, successful registrations, lab opens, prep purchases and qualified leads. Break out generative AI as a subset. Investigate wrong canonical selection, index loss or funnel breaks immediately. Reassess snippets after 28 complete days at comparable positions. Avoid attributing low-volume changes to copy alone.
