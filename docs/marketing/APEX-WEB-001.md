# APEX-WEB-001: Apex Advantage checkride landing page

Status: draft for owner review. Not deployed to production.

## Audit and recommendation

| Page | Role today | Finding |
|---|---|---|
| `/apex-advantage` | Free portal and ecosystem page, in the global nav | Primary action is account signup. No link to the readiness assessment. |
| `/readiness-assessment` | Free 20-question assessment | Live (HTTP 200 on Dec 25, 2026). Score is shown without an account; full report needs a free account. |
| `/checkride-prep`, `/apex-advantage-mock-oral`, `/apex-advantage-airspace-mastery`, `/apex-advantage-private-instruction`, `/apex-advantage-systems-lab` | Product pages with their own purchase flows | Unchanged by this work. |

Decision: **new route `/apex-advantage-checkride`**. Reworking `/apex-advantage` would change an indexed, nav-linked
page whose job is free signup. The new page has one primary action, its own canonical and title, and takes no nav slot.
`/apex-advantage` gains one contextual link to it.

## Messaging for APEX-MKT-VIDEO-002

No script, cut or poster for that work item was found in the repository or Drive, so these need to be matched:

- Headline: "Your Checkride Starts Long Before Checkride Day."
- Question: "Would you pass your oral tomorrow?" (the assessment's own headline)
- Action: "Take the free readiness assessment"
- Scope: private pilot. No pass guarantee. No membership or subscription offer.

To place the video: set `data-video-src` (and `data-video-captions`, WebVTT) on `#aacVideo`, replace the poster
image with the approved one, and add `VideoObject` structured data. The video does not autoplay, and the poster
returns if the file fails to load.

## Analytics plan

| Event | Fires when | Properties |
|---|---|---|
| `landing_page_viewed` | Page script runs | `landing_page` |
| `apex_landing_cta_clicked` | A tracked link is clicked | `cta_location`, `destination` |
| `product_preview_viewed` | Sample answer first opened | `preview` |
| `apex_landing_video_played` | Video actually starts playing | `landing_page` |
| Meta `PageView`, `ViewContent` | Page load | |

The page emits no lead, signup or purchase conversion. Those stay on the pages that confirm success:
`readiness_assessment_completed`, then `readiness_signup_completed` and `registration_completed` (both only after the
account function returns success).

Audit findings, not changed here:

1. The assessment sends no standard Meta event (`Lead` or `CompleteRegistration`), only custom ones. To optimize Meta
   ads for signups, define a custom conversion on `registration_completed` or add the standard event to the assessment.
2. The assessment saves lead UTMs only from its own URL. The new page forwards incoming `utm_*` tags; a visitor who
   leaves and comes back later has a lead row without them (first-touch attribution is still stored).
3. Because of that forwarding, last-touch landing page is recorded as the assessment URL. First touch is unaffected.
4. A first-party click row can be lost if the browser navigates before the insert finishes. Use
   `source=apex_advantage_checkride` on the assessment as the reliable count of arrivals from this page.

## UTM plan

Tag only external links that point at the page. Never add `utm_*` to internal links.

| Channel | utm_source | utm_medium | utm_campaign | utm_content |
|---|---|---|---|---|
| Meta paid | `meta` | `paid_social` | `apex_checkride` | creative id, e.g. `video002_a` |
| TikTok paid | `tiktok` | `paid_social` | `apex_checkride` | creative id |
| YouTube | `youtube` | `video` | `apex_checkride` | video id |
| Organic social | platform | `organic_social` | `apex_checkride` | post slug |
| Email | `email` | `email` | `apex_checkride` | send name |

Example: `https://apexaviationtx.com/apex-advantage-checkride?utm_source=meta&utm_medium=paid_social&utm_campaign=apex_checkride&utm_content=video002_a`

## QA

| Check | Result |
|---|---|
| Portal test suite, including 13 new tests | 2329 passed |
| axe-core (WCAG 2.0/2.1 A and AA, best practice), 1280, 390 and 320 px | 0 violations |
| Horizontal overflow, broken images | none |
| Keyboard | skip link is first; sample answer opens with Enter |
| Reduced motion | entrance animation and hover movement off |
| Video failure | poster restored |
| Layout shift (local, third parties blocked) | 0 on desktop and mobile |
| First-party weight (local, third parties blocked) | about 95 KB desktop, 134 KB mobile |

Not verified: Lighthouse or field Core Web Vitals with the third-party tags loaded, screen reader testing, Safari and
Firefox, and a real event arriving in GA4, Meta or the analytics table.

## Owner decisions

1. **Video and poster: placeholder kept (owner, Dec 25, 2026).** The existing `CheckrideHero.webp`, brightened, stands in
   until the commercial is ready. Placing it later follows the steps under "Messaging" above.
2. **Gold.** This page uses `#F2C230` as briefed. The rest of the site and `AGENTS.md` use `#F4B400`.
3. **Question count.** Product pages say "300+" while the library screenshot says 256. The new page states neither,
   and the screenshot is cropped.
4. **One screenshot left out.** `ModelAnswer.png` lists a medical certificate among the requirements to apply for a
   private certificate. That is worth a CFI check, since it is also shown on `/checkride-prep`.
5. **Prices** shown: Checkride Prep $29, Airspace Mastery $19, Mock Oral $129 / $179, Private Instruction $55 per hour.
   Mock Oral prices are database-managed, so update this page if they change.

## Screenshots

Before (`/apex-advantage`, unchanged apart from one link):

![before desktop](apex-web-001/before-apex-advantage-desktop.jpg) ![before mobile](apex-web-001/before-apex-advantage-mobile.jpg)

After (new page, first screen):

![after desktop](apex-web-001/after-new-page-desktop.jpg) ![after mobile](apex-web-001/after-new-page-mobile.jpg)
