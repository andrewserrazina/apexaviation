# SEO-01B release review

## Final release record — CONDITIONAL GO

Merged [1948ce832d3733a01ba664ea94450a5ee93b02ab](https://github.com/andrewserrazina/apexaviation/commit/1948ce832d3733a01ba664ea94450a5ee93b02ab) on December 18, 2026 at 03:18 UTC. The deployed tree matches PR head 4aef81f26268fe2ead0894d300c0a090b3685c2a. Six active PR checks passed before merge. Supabase Preview was skipped on the PR. The [portal](https://github.com/andrewserrazina/apexaviation/actions/runs/50216080518), [estimator](https://github.com/andrewserrazina/apexaviation/actions/runs/50216080443) and [Systems Lab](https://github.com/andrewserrazina/apexaviation/actions/runs/50216080459) checks passed again on main.

Cloudflare reported success on the merge commit for [Apex Aviation Pages](https://github.com/andrewserrazina/apexaviation/runs/154872087074) (15c862f0), [Apex Advantage Pages](https://github.com/andrewserrazina/apexaviation/runs/154872223350) (86dfc88d) and [Apex Aviation Group Worker](https://github.com/andrewserrazina/apexaviation/runs/154872056974) (2ffb7964-c548-4743-a9e6-0be1d6473ea1).

[Supabase Preview on main](https://github.com/andrewserrazina/apexaviation/runs/154872241875) failed with “Remote migration versions not found in local migrations directory.” The previous main commit 3d1dc87 reported the same failure. No migration or Supabase function changes were in this release. Reconcile separately with the database owner. No repair was attempted.

Both read-only attempts against 32 destinations failed at proxy CONNECT (403) before reaching the origins. Coverage included all 12 priority URLs, variants, sitemap, robots, lab routes, booking and registration pages, checkout entry, calculator, scripts, both Pages deployments and Apple. Live response codes, canonical behavior, assets, console, analytics delivery and conversion journeys remain unverified. Repeat smoke checks on an unrestricted network without submitting forms. Deployment success and isolated tests support release with this limitation.

Use December 25, January 1 and January 15 as the Day 7, 14 and 28 checkpoints in UTC. Allow for Search Console reporting lag.

## Conversion integrity

| Signal | Previous behavior | Release behavior |
|---|---|---|
| Guest booking | Form submit could emit a registration and mock oral checkout even for rejected requests | A selected slot, valid email and nonblank name start private_instruction_booking_started or mock_oral_booking_started. Repeated in-flight submits are ignored. |
| Checkout | Prep landing clicks and some portal attempts counted before Stripe session creation | Landing clicks count only as clicks. Guest checkout_started, product-specific checkout events and InitiateCheckout require a successful session response with a URL. |
| Registration | Guest submit counted existing emails and failed requests | Both guest purposes reject existing profiles with 409, stop on admin.createUser failure and require created.user.id before session creation. Only a successful response from these signup-only branches emits registration_completed. Abandoning Stripe leaves the created account intact. |
| Purchase | Return parameters, quoted values and hardcoded prices could generate unverified or mislabeled purchases. Private instruction could appear as Checkride Prep. | Checkride Prep guest returns use get_checkout_session_amount. Member returns require a matching paid invoice or paid ground registration for that member and Stripe session. Retain separate provider dedupe keys and use recorded cents. No URL fallback. |

The audit covered site HTML, portal-stable.js, analytics-events.js, portal/src and the checkout, signup and webhook functions. Free login signup and readiness signup require create-free-account success. The guest Prep instant-access purpose also requires account creation. Retired group signup returns 410. First portal login is a separate activation signal. No provider, account, payment, database or native changes.

### Historical impact and limits

- Treat historical guest registrations, checkout starts and conversion ratios as potentially inflated. Checkride Prep could count both a navigation click and a session. Unverified return events and quoted prices could distort product mix and revenue. Compare unique profiles and verified purchases against the original periods. No historical events were changed. Magnitude is unknown.
- Count product-specific events and generic events separately. Do not add GA sign_up, Meta CompleteRegistration or product events to funnel registrations or purchases.
- A created account followed by Stripe failure or a lost response can be missed. The browser cannot prove that signup. Guest booking returns retain a session reference per product for up to 24 hours of eligibility. Confirmation requires sign-in in that browser. Blocked storage, device changes, overwritten pending references or delayed webhooks may undercount. Browser deduplication is per storage context. Server payment records remain authoritative.

## Local validation

- Portal lint passed with 20 warnings, build passed and 2,023 tests passed in 78 files. All 105 Systems Lab and calculator Node tests and 18 estimator browser cases passed.
- test/seo01_booking_browser.py exercised both real guest forms with isolated calls. Invalid inputs, failed requests, network loss, missing URL, unavailable slot, existing account rejection, duplicate submission, retry, signup-only success and abandonment passed. Exact event sequence, attribution inputs, unpaid returns, verified amounts and replay were checked. Isolated callbacks covered all eight signed-in return paths.
- Production packaging copied 210 files and excluded four unreleased files. Chromium passed 18 responsive pages at 320, 375, 768 and 1440 px, resource and signup intent separation, Prep preview and CTA checks, engine article keyboard and signed-out lab routing. No live accounts, payments or reservations.
- All 64 sitemap URLs are unique and match canonical and Open Graph URLs. Robots includes the sitemap. JSON-LD parsed. Static exceptions were one generated href and two portal fragment routes. The lab hub uses /systems-lab/ and iOS links use https://apps.apple.com/us/app/6813649836.
- Prior read-only probes failed at proxy CONNECT with 403. Recheck the 12 pages below, sitemap, robots, variants, registration, checkout entry, calculator, lab, Apple links, assets, console and analytics from a connected network if still inaccessible after deployment.

## Proposed training pricing

Wet rental stays $185/h, in-person instruction increases from $70 to $75/h and dual becomes $260/h. Online private instruction remains $55/h. The site distinguishes current online services from the March 2027 target subject to operational readiness, airport approvals and aircraft availability. Updated program and local pages, pricing, metadata, shared estimator and exports, private and instrument guide examples, SVG charts and social images. No changes to training assumptions, specialty exclusions or zero expense defaults.

| Syllabus | Rental hours | Instruction including ground | Proposed subtotal |
|---|---:|---:|---:|
| Private | 61.5 | 89.25 | $18,071.25 |
| Instrument | 49 | 77 | $14,840.00 |
| Commercial excluding ten specialty dual hours | 57.5 | 78.5 | $16,525.00 |

Reprice any unpublished guides before publication.

## Ordered indexing and monitoring backlog

Check live status and selected canonical before requesting indexing in this order on apexaviationtx.com. Skip already current pages.

1. /blog-how-many-simulator-hours-count-toward-instrument-rating
2. /blog-when-to-go-around-pilot-landing-decisions
3. /blog-general-aviation-airports-austin-texas
4. /private-pilot-oral-exam-prep
5. /blog-flying-austin-class-c-airspace-guide
6. /apex-advantage
7. /private-pilot-acs-study-guide
8. /private-pilot-mock-oral-questions
9. /checkride-prep
10. /am-i-checkride-ready
11. /weight-balance
12. /30-days-before-checkride

Preserve the September 16–December 15 baseline in README.md. For each checkpoint compare complete equal-length windows before and after deployment by landing page and device. Split Apex Aviation and Apex Advantage queries from non-branded queries. Track organic impressions, clicks, CTR, average position, indexed pages, canonical conflicts, flight training inquiries, confirmed Advantage registrations and deduplicated organic conversions. Exclude resource clicks and booking attempts from completed conversions.

1. Day 7 — prioritize index loss, unexpected canonicals and broken funnels. Check the release annotation and analytics classification.
2. Day 14 — revisit missing pages, inspect query mix and conversion differences and prioritize internal link gaps.
3. Day 28 — compare CTR at similar positions, review high-impression snippets and prioritize content improvements using qualified conversions.
