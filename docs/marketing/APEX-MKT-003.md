# APEX-MKT-003: Apex Advantage platform campaign — landing page

Status: **draft for owner review. Not deployed, not published, no ad spend.** Route: `/apex-advantage-training`.
Companion video work (outside this repo): `C:\Users\andre\apex-video-002\` (`docs/platform/`). The commercial is **NOT READY FOR PUBLICATION** (scratch narration), so this page ships with a labelled placeholder and no commercial.
PR #456 (`/apex-advantage-checkride`, assessment-focused) is untouched and still valid for readiness-assessment traffic.

## 1. Verified feature inventory (checked 2026-12-24/25)

Method: fetched each live production page (all HTTP 200), read the page copy and structured data, read the repository code, rendered the signup form and the readiness assessment in a headless browser, and ran the released Systems Lab locally. No account was created, nothing was purchased, no form was submitted.

| Feature | Released | Needs free account | Standalone purchase | Delivery | Works today (evidence) | Authentic footage | Advertise without qualification? |
|---|---|---|---|---|---|---|---|
| Free Apex Advantage account | Yes | n/a | No | Self-serve | Signup form renders at `portal-login.html?view=signup` (Full name, Email). Submission not tested (sends email). | Page capture | Yes: "free, no credit card" |
| Free pilot resources, checkride countdown | Yes | Yes | No | Self-serve | Described on live `/apex-advantage`; not opened (login) | None | Only as described on `/apex-advantage` |
| Readiness assessment (20 Qs, 9 ACS areas) | Yes | No to start and see score; yes for full report | No | Self-serve | Live. Started and advanced through questions in a browser. Results step not run (needs signup). | Yes (live captures) | Yes, with "study diagnostic, no guarantee" |
| Systems Lab, Lab 001 Pitot-Static | Yes (Explore, Learn, Check live per product page) | Yes | No | Self-serve | Product page says live. Lab code run locally: 3-D aircraft, instruments and system states all work. Production-hosted lab not opened (login). | Yes (local run of the repo's released lab) | Yes, as "free with an account"; only Pitot-Static |
| Systems Lab Diagnose mode | **No**: approved, awaiting deployment | n/a | n/a | n/a | Not available | Not used | **No** |
| Systems Lab Lab 002 "Inside the Engine" (O-360) | **No**: "in technical review" | n/a | n/a | n/a | Not available | Not used | **No** (see discrepancy B) |
| Checkride Prep (Private Pilot): question bank, model answers, scenarios, AI DPE Practice, Binder Builder, progress | Yes | Yes (to unlock) | **Yes, $29 one time**, 7-day money-back | Self-serve | Product page live. Inside the portal not opened (needs purchase). | Marketing screenshots only; no live footage | Only as a paid add-on |
| Practice questions / explanations / scenario training / progress tools | Part of Checkride Prep | Yes | Yes (above) | Self-serve | As above | Screenshots | As above |
| Airspace Mastery | Yes | Yes | **Yes, $19 one time** | Self-serve | Product page live | None of the product itself | Only as a paid add-on |
| Private Pilot Mock Oral | Yes | Created at booking | **Yes, priced at booking** | Instructor-delivered | Product page live | None | Only as a live paid session |
| Private Instruction | Yes | Created at booking | **Yes, $55/hour** | Instructor-delivered, any certificate level | Product page live | None | Only as a live paid session |
| Instrument / Commercial prep | No ("in development") | n/a | n/a | n/a | n/a | None | **No** |
| Group ground school | Discontinued | n/a | n/a | n/a | Old URL redirects | None | **No** |
| All-Access Membership ($19.99/month) | **Not launched** | n/a | n/a | n/a | n/a | None | **Not mentioned anywhere** |
| Community / Success Wall ("real checkride pass results") | Per `/apex-advantage` | Yes | No | Self-serve | Not opened | None | **Not used** (outcome claims) |
| iPhone app (linked on `/apex-advantage`) | Not audited | n/a | n/a | n/a | Not audited | None | Not used |

### Discrepancies for the owner
A. **Question count:** product pages say "300+" while the question-library screenshot says "256". Neither number is used here, and the commercial crops the screenshot.
B. **O-360 lab:** `/apex-advantage` says Systems Lab includes "the Pitot-Static and O-360 Engine labs on the web", but `/apex-advantage-systems-lab` and the packaging config say the engine lab is in technical review and excluded from production. Needs correcting on `/apex-advantage`.
C. **Outcome language:** `/apex-advantage` promotes "real checkride pass results" on the Success Wall. Not used in this campaign.
D. `ModelAnswer.png` lists a medical certificate among certificate requirements; still pending CFI review (raised in PR #456) and not used.
E. PR #456 uses gold `#F2C230`; this page uses the site token `#F4B400` as briefed for this campaign.

## 2. Ad and landing page continuity
| Commercial | Landing page |
|---|---|
| "Would you pass your checkride today?" then "Meet Apex Advantage." | Hero: "Train Beyond the Checkride." with the free-account CTA |
| "Practice with purpose." (paid add-on chip) | "Explore the platform" badges: paid tools are "One-time purchase" |
| "Understand the systems behind the answers." (free with an account) | Systems Lab figure and silent screen recording |
| "Find your knowledge gaps." (free assessment) | Readiness Assessment card, "Free" |
| "Train Beyond the Checkride™ / Explore Apex Advantage" | Final section repeats the headline and both CTAs |

The ad CTA is "Explore Apex Advantage"; the page's primary action is "Create Your Free Account" and its secondary is "Explore Training Tools", as briefed.

## 3. Page
Sections: hero, commercial (placeholder), why understanding beats memorizing, explore the platform (4 real screenshots, each badged), "See it working" (real sample question plus a silent Systems Lab recording), how it works, training options (6 offerings with price/type badges), instructor and FAQ (9), final conversion.
- Prices: `$29`, `$19`, `$55` are shown because the product pages publish them (a unit test checks they still appear on those pages). Mock Oral is "Priced at booking" because its prices are database-managed. No membership price anywhere.
- Structured data: WebPage, BreadcrumbList, ItemList of the four paid offerings, FAQPage (kept identical to the visible FAQ by a test). No ratings, reviews or testimonials.
- Reuse from PR #456: the section/accessibility/analytics architecture and the five product screenshots (byte-identical files, so both PRs can merge). The CSS was copied under a new `aat-` prefix so this PR does not depend on #456; if both land, consolidating the two stylesheets is a good follow-up.
- Merge note: both PRs add the same two allowlist lines in `analytics-events.js` (identical, merges cleanly) and each adds a `sitemap.xml` entry at the same spot (trivial conflict).
- Nothing else in the site was modified; `/apex-advantage` is unchanged.

## 4. Analytics and attribution
| Event | Fires when | Properties |
|---|---|---|
| `landing_page_viewed` | Script runs | `landing_page=apex_advantage_training` + UTM props |
| `apex_landing_cta_clicked` | A tracked link is clicked | `cta_location` (hero, catalog, final), `destination` (free_account, training_tools, systems_lab, readiness_assessment, checkride_prep, airspace_mastery, mock_oral, private_instruction) |
| `product_preview_viewed` | Sample answer first opened | `preview=sample_question` |
| `apex_landing_video_played` | A video really starts playing | `video=commercial` or `systems_lab_demo` |

- Conversions are **not** emitted here. `registration_started` (first field interaction) and `registration_completed` (only after the account function succeeds) already fire from `portal-login.html`; purchases stay on the existing checkout flows. A unit test fails if this page's code mentions them.
- UTMs: `analytics-events.js` records first and last touch in localStorage on landing and attaches them to every event, so the page does not rewrite links (no duplicate or invented tags).
- Verified locally with tracking scripts enabled and the first-party insert intercepted: view, preview (fires once on reopen), CTA click events, and UTM properties (`traffic_source`, `traffic_medium`, `campaign`, `traffic_content`) on each; the hero CTA lands on the signup form. GA4 shows `page_view` and the CTA click. Not verified: Meta event delivery and a real GA4/Meta dashboard row (not possible here).
- Synthetic traffic: QA and capture sessions were tagged `utm_source=internal` with `utm_medium=qa` or `capture`. A few of the earliest QA page loads (about a dozen `landing_page_viewed`/baseline rows) reached the production analytics table before interception was added. Exclude `traffic_source = internal` in reporting.

UTM plan (use the same on all links to `/apex-advantage-training`):
| Channel | utm_source | utm_medium | utm_campaign | utm_content |
|---|---|---|---|---|
| Meta paid | `meta` | `paid_social` | `apex_advantage_platform` | `video_a` (main), `video_a_short`, `video_b` (future hook B) |
| TikTok paid | `tiktok` | `paid_social` | `apex_advantage_platform` | same |
| YouTube | `youtube` | `paid_video` | `apex_advantage_platform` | same |
Example: `https://apexaviationtx.com/apex-advantage-training?utm_source=meta&utm_medium=paid_social&utm_campaign=apex_advantage_platform&utm_content=video_a`
Optimize on `registration_completed`; Meta has no standard event on this funnel yet (custom conversion, as noted in PR #456).

## 5. Commercial placement (prepared, not enabled)
The commercial section (`#aatWatch`) is **hidden** until a video source is configured, so the page reads correctly with no video and shows no placeholder text. Files for later are in the video project (`out/platform/final/`): `apex-advantage-platform_web-720p.mp4` (3.3 MB), `apex-advantage-platform-poster.webp`, `captions_main.vtt`. They are deliberately **not committed** here, because merging would publish the scratch-narration cut. After approval with final narration: copy the three files into `site/media/`, set `data-video-src` and `data-video-captions` on `#aatVideo`, replace the poster `<img>`, and add `VideoObject` JSON-LD (name, description, thumbnailUrl, uploadDate, duration `PT34S`, contentUrl). The script then unhides the section. Tested locally with the real file (temporary route, not committed): section appears, no autoplay, controls present, captions attached and showing, play event fires once with `video=commercial`, poster returns when the file 404s.

## 6. QA
| Check | Result |
|---|---|
| Portal suite | 98 files, 2334 tests passed (18 new) |
| `oxlint` on the new test | clean |
| Production packaging (`scripts/systems-lab/package-site.mjs`) | page, CSS, JS and images are included; the three excluded Systems Lab files remain excluded |
| axe-core (WCAG 2.0/2.1 A and AA, best practice) at 1280, 768, 390, 320 px | 0 violations |
| Lighthouse (local server, real third-party tags) | Mobile: performance 83, accessibility 100, best practices 77, SEO 100; LCP 2.0 s, CLS 0. Desktop: 100 / 100 / 77 / 100. For comparison the existing `/apex-advantage` scores 67 / 96 / 77 / 100 on mobile. Best practices is 77 for both pages (third-party cookies from existing tags). Lab numbers, not field data. |
| Horizontal overflow, broken images | none at all four widths |
| Layout shift | 0.0004 at 390 px; 0.0102 at 1280 px |
| Keyboard | skip link first; FAQ and sample answer open with Enter/Space; 3 px focus outline |
| Reduced motion | entrance animation and transitions off |
| Media failure | poster restored when the video 404s |
| Mobile menu | opens (aria-expanded true) |
| Console errors | none at any width |
| Signup flow | hero CTA reaches the working signup form |

Not verified: Safari and Firefox, physical devices, screen-reader testing, field Core Web Vitals, Meta/GA4 delivery in the vendors' dashboards, a successful signup (would send email), the production-hosted Systems Lab, and the Cloudflare preview beyond the checks listed in the PR.

## 7. Release gates (nothing below is done)
1. Final narration (ElevenLabs could not be reached; the current voice is scratch). 2. Final video approval, licensing sign-off and Remotion licence check. 3. Owner approval of landing copy, prices and the badges. 4. Fix discrepancies A and B on the live site (separate change). 5. Confirm production serves the same Systems Lab build as the captured one. 6. Decide how the two landing pages (this one and PR #456) relate in navigation and ad routing. 7. Explicit owner authorization to merge/deploy. The All-Access Membership, Stripe, billing, webhooks and secrets were not touched.

Screenshots: `docs/marketing/apex-mkt-003/landing-{desktop,mobile}-{top,full}.jpg`.

## 8. R2 cross-browser results (2026-12-25, against the Cloudflare preview)
Chromium 159, Firefox 144.0.2, WebKit 26.0 (Playwright builds on Windows), at 1280x900 and 390x844 (mobile emulation; touch emulation in Chromium and WebKit only):
H1 correct; no horizontal overflow; no broken images; Playfair Display applied; hero CTA targets `portal-login.html?view=signup`; commercial section hidden (no video configured); FAQ opens on click; the silent Systems Lab recording plays (H.264); `landing_page_viewed` and `apex_landing_video_played` events fire; no page errors. Not tested: Safari on macOS or iOS (Playwright WebKit on Windows is not Safari), real devices, screen readers, captions in Firefox/WebKit (no captioned video is enabled yet), and the full-length commercial.
Lighthouse best-practices 77: caused by third-party cookies from Microsoft Clarity and Meta; with those tags blocked the score is 100, and `/apex-advantage` scores the same 77.

## 9. R3 results (2026-12-25)
**Signup test (one controlled production free signup, `aserrazina101+aatqa@gmail.com`; confirmed absent beforehand; tagged `utm_source=internal&utm_medium=qa&utm_campaign=apex_advantage_platform&utm_content=signup_test`).** Flow: preview landing page, hero CTA, signup form, submit. The `create-free-account` call returned 200 about 2.2 s after submit and the form showed "Check your email."
- First-party events, in order: `landing_page_viewed` (0.9 s), `apex_landing_cta_clicked` (4.6 s), `registration_started` (7.6 s, once, on first field focus), `registration_completed` (11.06 s, once, after the 200 response). No other registration or purchase event, no duplicates. UTM source, medium, campaign and content were present on every event.
- GA4 beacons observed: `page_view` (landing and signup), `scroll`, `registration_started`, `form_start`. A `sign_up`/`registration_completed` beacon was **not observed**; GA4 batches events and my capture only read the event name in each request URL, so absence is inconclusive. **GA4 delivery of the conversion is unverified.**
- Meta: the pixel loads and initialises (id 1049117198055794, `fbq` ready), but headless Chromium sent **no** `facebook.com/tr` request, not even PageView, so **Meta delivery is unverified** and the Lead/conversion configuration was not checked.
- Pending the owner: confirm the email, set a password. Not deleted (needs separate approval). Exclude `traffic_source=internal` and this email from reporting.

**Final captioned video:** the real 34 s web cut plus captions play in Chromium and Firefox through the page integration (section unhides, no autoplay, controls, caption track, correct cue text at 8 timestamps) and in WebKit as a standalone captioned video. Page-level WebKit integration with the real file was not run.
