# CRO03-R1 · Flight training cost calculator

[Desktop capture](cost-1440.png) · [Mobile capture](cost-375.png)

## Page and internal links

Canonical URL is https://apexaviationtx.com/flight-training-cost-calculator for every program. The title is “Flight Training Cost Calculator | Austin, TX | Apex Aviation”. The page has a static description, breadcrumb navigation and BreadcrumbList JSON-LD, Open Graph and Twitter large-image metadata using the existing ramp photo. Only the clean path is in the sitemap.

Desktop Training menus and mobile navigation link here from home, programs, Austin flight training, pricing and all three program pages. The four estimator embeds retain their defaults. Links beside the embeds open the standalone version.

## Reserved editorial paths

These slugs are reserved for future articles. No pages, redirects, public links to the articles or sitemap entries were created. Use the corresponding calculator link when each article is approved.

| Reserved article | Calculator destination |
|---|---|
| `/blog-private-pilot-cost-austin` | `/flight-training-cost-calculator?program=private` |
| `/blog-instrument-rating-cost-austin` | `/flight-training-cost-calculator?program=instrument` |
| `/blog-commercial-pilot-cost-austin` | `/flight-training-cost-calculator?program=commercial` |

## Calculation and conversion

The standalone layout uses the same training-estimator.js renderer and unchanged training-cost.mjs engine. The program query selects only known courses before initial render. An absent or unsupported value defaults to private. It generates no synthetic selection event. See [CRO02](../cro02/README.md) for the curriculum and logbook assumptions.

At the proposed $185 wet and $70 instruction rates, syllabus totals are $17,625 private, $14,455 instrument and $16,132.50 commercial before optional expenses. Commercial starts with 55 dual hours including 10 specialty hours. The engine bills 45 dual, 12.5 aircraft-only and 33.5 ground. Both Apex aircraft and flight instruction exclude the 10 specialty hours. With a $3,200 full specialty quote, the result is $19,332.50. The FAA illustration and personalized scenarios use existing presets and validation. March 2027 remains conditional on lease completion and airport authorization.

The CTA uses the existing waitlist and event handler. The homepage consumes the selected interest and a one-time calculator marker from sessionStorage. A fixed sourceLabel identifies the calculator for the existing lead function. Estimate amounts and logged hours are not submitted. If session storage is blocked the normal waitlist opens without preselection. Existing acquisition tracking handles UTM parameters.

## Verification

Run `node --test test/training-cost.test.mjs`. Serve `site/` with `python3 -m http.server 3012 --bind 127.0.0.1 --directory site` and run `python3 test/training_estimator_browser.py` with Playwright and Chromium installed. The browser tests intercept outbound requests, simulate clean URL serving for navigation, and verify the CRM request locally. No real lead, conversion beacon or email is sent. Screenshots use locally supplied Montserrat and Playfair Display to reproduce the site's Google Fonts offline. Mobile coverage uses Chromium viewport emulation.
