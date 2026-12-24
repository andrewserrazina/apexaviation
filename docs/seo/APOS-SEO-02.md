# APOS-SEO-02: SEO conversion sprint (2026-12-24)

Data: Search Console export of 2026-12-24 (web search, 2026-09-23 to 2026-12-22). The export has separate query and page
tables with **no query-to-page join**, so every pairing below is a judgment from intent and page content, not a measurement.

## A. Opportunity report

### Baseline
19,041 impressions, 201 clicks, 1.06% CTR, average position 18.7. By month: Sep (from 23rd) 423, Oct 1,632,
Nov 7,115, Dec (to 22nd) 9,871. Desktop 11,878 impressions at position 23; mobile 6,894 at 11.5.

The query table lists 776 queries with 8,741 impressions and 41 clicks (the rest are withheld by Google). Queries
containing "apex" account for 38 of those 41 clicks, so **listed non-branded queries produced 3 clicks**. Several "apex"
queries are for other businesses.

### Priority pages
| Page | Impressions | Clicks | Position |
|---|---:|---:|---:|
| `/blog-when-to-go-around-pilot-landing-decisions` | 950 | 1 | 8.32 |
| `/blog-what-is-scenario-based-training` | 787 | 2 | 15.14 |
| `/private-pilot-training` | 734 | 2 | 34.82 |
| `/blog-instrument-rating-hours-that-count-austin` | 625 | 0 | 15.07 |
| `/instrument-rating-training` | 546 | 0 | 17.45 |
| `/blog-general-aviation-airports-austin-texas` | 410 | 1 | 9.28 |
| `/flight-time-building-austin` | 248 | 0 | 11.97 |
| `/flight-training-taylor` | 134 | 9 | 12.31 |

### Query-to-page map
| Query | Impressions | Clicks | Position | Target | Action |
|---|---:|---:|---:|---|---|
| private pilot license austin | 44 | 0 | 38.3 | /private-pilot-training | title, H1, resources block |
| private pilot training near austin | 48 | 0 | 35.71 | /private-pilot-training | same |
| how to become a private pilot austin | 45 | 0 | 35.73 | /private-pilot-training | resources block |
| instrument rating austin | 83 | 0 | 15.94 | /instrument-rating-training | description, guides block |
| instrument ground training austin | 91 | 0 | 18.27 | /instrument-rating-training | description, heading |
| instrument instructor austin | 94 | 0 | 22.49 | /instrument-rating-training | description names a CFII |
| instrument rating training near round rock | 122 | 0 | 23.45 | /instrument-rating-training (linked from the Round Rock page) | internal link |
| instrument checkride preparation austin | 106 | 0 | 17.58 | /instrument-checkride-prep-austin | two more internal links |
| build pic hours austin | 195 | 0 | 15.76 | /flight-time-building-austin | title, description, link |
| when is a go around appropriate | 21 | 0 | 10.33 | go-around article | title, H1, short list |
| scenario based training | 309 | 0 | 21.99 | scenario-based training article | title, H1, H2 |
| how much simulated instrument time for instrument rating | 25 | 0 | 5.6 | simulator hours article | already ranks about 6; left alone |
| airports in texas near austin | 16 | 0 | 19.19 | airports article | title, H1 |
| small airports near austin | 4 | 0 | 14 | airports article | title, H1 |
| private pilot training cedar park | 93 | 0 | 19.97 | none | no Cedar Park page; a thin city page is not recommended |
| complex aircraft checkout austin | 180 | 0 | 19.53 | none | not an offered service; no page |
| high performance aircraft checkout texas | 117 | 0 | 29.79 | none | not an offered service; no page |

### Findings
- The private pilot page had no "Austin" in its title or H1 while Austin-intent queries sat around positions 28 to 46.
- The go-around page ranks about 8 with 950 impressions and 1 click. Only 31 of those impressions show as go-around
  queries, so the cause of the low CTR is **not established**. The change is a test, not a fix with a known cause.
- The hours article ranks about 15 with no clicks; its title did not use the "hour requirements" wording searchers use.
- The first-flight article had one inbound link (the blog index).
- Taylor converts well for its size (9 clicks from 134 impressions), so its title and description are unchanged.
- Complex, high-performance and multi-engine checkout searches are sizeable but not services the site offers.

## B. Implemented improvements

### Titles and descriptions

**private-pilot-training.html**
- title before: Private Pilot Certificate Training: Part 61 Curriculum | Apex Aviation
- title after: Private Pilot Training near Austin, TX | Apex Aviation
- desc before: What Part 61 requires for a private pilot certificate and how Apex's four-stage curriculum gets you there. Start ground training online today at $55/hr.
- desc after: Part 61 private pilot training planned near Austin at Taylor (T74), targeting March 2027. Start online ground instruction now at $55/hr.

**instrument-rating-training.html**
- desc before: Begin instrument rating ground training now with live 1-on-1 CFII sessions -- in-aircraft Austin training targets March 2027.
- desc after: Instrument rating training for Austin-area pilots. Start 1-on-1 online instrument ground lessons with a CFII now; IFR flights at Taylor target March 2027.

**blog-when-to-go-around-pilot-landing-decisions.html**
- title before: When Should a Pilot Go Around? Stabilized Approach Guide
- title after: When Is a Go-Around Appropriate? Stabilized Approach Guide
- desc before: When should a pilot go around? Learn the stabilized-approach cues, go-around decision points, and practical runway scenarios grounded in FAA guidance.
- desc after: A go-around is appropriate whenever a safe landing is in doubt. See the stabilized-approach cues, decision points and practical runway scenarios.

**blog-what-is-scenario-based-training.html**
- title before: What Is Scenario-Based Training? | Apex Aviation
- title after: Scenario-Based Training in Aviation: Examples | Apex Aviation
- desc before: Why every current ACS task is graded on Knowledge, Risk Management, and Skills -- with two original worked scenarios showing what that looks like in training.
- desc after: Scenario-based training in aviation explained: how it differs from maneuver-based training, worked flight scenarios, and how the ACS grades judgment.

**blog-instrument-rating-hours-that-count-austin.html**
- title before: Instrument Rating in Austin: Which Flight Hours Actually Count? | Apex Aviation
- title after: Instrument Rating Hour Requirements (Part 61) | Apex Aviation
- desc before: Learn which cross-country PIC, instrument, instructor, and simulator hours count toward your FAA instrument rating -- and how to audit your logbook.
- desc after: Part 61 instrument rating hours: 50 cross-country PIC and 40 instrument, including 15 with a CFII. See what counts and how to audit your logbook.

**blog-general-aviation-airports-austin-texas.html**
- title before: Austin GA Airports Compared | Taylor, Georgetown and More
- title after: Small Airports Near Austin, TX Compared | Apex Aviation
- desc before: Compare Austin-area general aviation airports by location, runway, tower and approach options. See where Taylor Municipal (T74) fits your training plans.
- desc after: Compare general aviation airports near Austin, TX by location, runway, tower and approaches, including Georgetown, San Marcos and Taylor (T74).

**flight-time-building-austin.html**
- title before: Flight Time Building in Austin, TX | Apex Aviation
- title after: Build PIC Hours in Austin, TX: Time Building | Apex Aviation
- desc before: Planned independent or paired flight time building for instrument and commercial students in the Austin/Taylor, TX area -- not yet available.
- desc after: Build PIC hours near Austin: planned solo or paired time building for instrument and commercial students at Taylor. Not yet available; join the list.

### Headings and content
- Private pilot: H1 now "Private Pilot Training near Austin, Texas"; new planning block (cost, timeline, first lesson, school choice).
- Instrument: new "Instrument ground training and checkride preparation" block; stat label corrected from "Hours Required" to "XC PIC Hours Required" (50 is only the cross-country PIC figure).
- Go-around: H1 now asks the searched question; short list of reasons drawn from the article's own text.
- Scenario-based training: H1 says "in Aviation"; the examples section is headed "Scenario-Based Training Examples".
- Hours and airports: H1 reworded to the searched phrasing.

### Internal links added
- To the first-flight article from private pilot training, Taylor, Austin flight training and the school-choice article.
- To instrument checkride prep from the hours and simulator articles and the instrument page.
- To flight time building from the hours article; to instrument rating training from Round Rock.
- From the instrument page to the hours and simulator articles.

### Calls to action
One added: a waitlist link in the hours article. No button, form, event or payment flow changed.

### Structured data and technical
- Article JSON-LD headline, description and `dateModified` updated on the four retitled articles.
- Sitemap `lastmod` updated for the 12 changed pages. Canonicals, robots and URLs unchanged.

### First-flight article check
Live on 2026-12-24 with its canonical, sitemap entry, `datePublished`, waitlist link and planned-availability wording;
no noindex. Not rewritten.

## C. Validation
Ran: portal suite 2158/2158 (includes the public-site SEO and tracking tests); `vite build`; lint (exit 0); training cost
test 12/12; JSON-LD parses on every changed page; tracking calls and form markup counts unchanged; tag balance unchanged;
internal link, sitemap, duplicate-title and noindex scan (only hit is a JavaScript string template in the airspace page);
browser check of the 12 changed pages at 1440 and 390 px with external requests blocked: one H1, no horizontal overflow, no
new errors or missing files compared with `main`.

Not run: Core Web Vitals or Lighthouse, Google's rich-results test, real analytics events, and any ranking effect. Hero
images on the three landing pages are about 185 to 236 KB and were not changed.

## D. Measurement plan
Compare the 28 days before merge with 28 days starting 14 days after merge (to allow recrawl). Holiday weeks fall in the
first window, so also compare January with February.

| Measure | Source | Note |
|---|---|---|
| Organic impressions and clicks | Search Console | by page for the 12 changed pages |
| Non-branded clicks | Search Console queries | exclude queries containing "apex aviation" |
| Position and CTR for the mapped queries | Search Console | the table above is the baseline |
| Query-to-page pairs | Search Console API or the UI's page filter | not in this export; capture before merge |
| Organic inquiries | GA4 `generate_lead`, `flight_training_interest_submitted`, `contact_form_submitted`, segmented by organic and landing page | do not use `registration_completed` |
| Inquiry to enrollment | waitlist and lead records | enrollment has not started, so not yet measurable |

## Next candidates, not done here
`/weight-balance` (1,049 impressions, 11 clicks), `/programs` (774, position 36), the timeline article (593) and the
school-choice article (492).
