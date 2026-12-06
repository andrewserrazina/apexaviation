# Apex Advantage Systems Lab — Public Marketing Landing Page Assessment

**Date:** 2026-12-06
**Scope:** Supporting assessment for `site/apex-advantage-systems-lab.html`, built per "Apex Advantage
Systems Lab / Public Marketing Landing Page v1.0." Developed on a separate review branch
(`claude/systems-lab-marketing-page`), branched from current `main` — not from, and without
modifying, Project Takeoff PR #360 (already merged) or Systems Lab v0.2 PR #362 (still open/draft).
**No production deployment, merge, database change, content promotion, or pricing/entitlement
change was made.**

---

## 1. What already exists — reconciled against the live codebase, not assumed

Before writing any copy, the actual current state of Systems Lab was verified directly:

| Capability | Status found | Evidence |
|---|---|---|
| Lab 001 — Pitot-Static System (Explore/Learn/Check) | **Released**, live in production today | `site/systems-lab/pitot-static.html` + `app.js` + `lib/lesson.js` already exist on `main`; linked from the portal nav (`portal.html`) with a "NEW" badge; free for every signed-in member (migration v168's own header comment). |
| Lab 001 — Diagnose | **Not released** | `diagnose.js` and `pitot-static-diagnose.json` exist only on the still-open `claude/systems-lab-v0.2` branch (PR #362), not on `main`. |
| Lab 002 — Inside the Engine (o360-engine) | **Exists in code, not publicly promoted** — "in technical review" | `o360-engine.html`/`o360-app.js` exist on `main` but are **not linked anywhere in the portal nav**; reachable only via direct URL or `portal-login.html?dest=systems-lab-o360-engine`. Its own package manifest (`packages/o360-engine/0.1.1/manifest.json`) states explicitly: `"status": "instructor technical review pending"`, `"asset_label": "CANDIDATE: not instructor-approved"`. |
| Lab 003 — Carburetion | **Not implemented**, planning only | No code anywhere; PR #362 contains only a planning document (`SYSTEMS_LAB_003_CARBURETION_PLAN.md`). |
| Hub/catalog page, release-gating (`lib/release.js`), Diagnose framework | **Only in PR #362**, not merged | Confirmed via `git diff --name-status main...claude/systems-lab-v0.2` — these files don't exist on `main` at all. |

**Cross-checked against PR #362's own release registry** (`content/labs.json`, read-only, not
modified): its `status` fields for `pitot-static` (`released`; `explore`/`learn`/`check` released,
`diagnose` draft) and `o360-four-stroke` (`candidate`) match this page's claims exactly, and its own
note confirms planned labs are "listed for orientation only and are not accessible." This gives
independent confirmation that the page's "released vs. in review vs. planned" labeling is accurate
against both today's production state and the registry PR #362 will eventually ship.

## 2. Keyword and search-intent assessment

**No search volume, CPC, or ranking data was invented.** This session has no Google Search
Console or Keyword Planner connector; the assessment below is based on search-intent reasoning
from the terms themselves, not fabricated metrics.

| Term | Intent read | How the page addresses it |
|---|---|---|
| Aircraft systems training | Broad, informational/commercial | Title tag, H1, and body copy all use this framing directly. |
| Interactive aircraft systems | Specific, high product-fit | Primary differentiator stated in the hero and framework section. |
| Aviation systems simulator | Adjacent; visitors may expect a flight simulator | FAQ and disclaimers are explicit that this is an educational model, not a certified simulator — avoids over-promising to this query's likely expectation. |
| Pitot-static system simulator | Exact-match to Lab 001 | Dedicated lab card, hero screenshot, and FAQ answer on aircraft-specificity directly address this. |
| Aircraft systems for student pilots | Audience-intent | "Who is Systems Lab designed for?" FAQ answers this directly. |
| Aircraft systems checkride preparation | Audience + outcome intent | Addressed in both the value-proposition section and FAQ, with the required qualification that it supplements, not replaces, ground school/CFI/ACS. |
| Interactive pilot training tools | Broad category | Addressed by the overall framing and the "Discover Apex Advantage" secondary path into the rest of the product. |

## 3. On-page SEO implementation

- **Title:** "Interactive Aircraft Systems Lab | Apex Advantage" (as specified).
- **Meta description:** as specified, verbatim.
- **Canonical:** `https://apexaviationtx.com/apex-advantage-systems-lab`.
- **Open Graph / Twitter:** title, description, type, url, site_name, and an **approved, real
  product screenshot** (not stock photography) as the share image — see §5.
- **Structured data:** `FAQPage` only, built from the page's own real FAQ content. **Deliberately
  no `Course`/`Product`/`Offer`/`AggregateRating` schema** — Systems Lab has no standalone price,
  rating, or availability state of its own to declare (it's a feature of the free Apex Advantage
  account), and inventing one would risk exactly the misleading schema the directive prohibits.
- **Headings:** single H1, logically nested H2/H3 sections — verified programmatically (Playwright
  heading-order dump), no skipped levels.
- **Image alt text:** both uses of the product screenshot have descriptive, specific alt text (not
  "image" or the filename) — verified programmatically, zero images found missing alt text.
- **Sitemap:** entry added to `site/sitemap.xml` (priority 0.8, monthly changefreq, consistent with
  comparable existing product pages).

## 4. Internal link recommendations (not applied to any other page in this pass)

Per the directive's "evaluate... do not modify frozen release branches to introduce these links"
instruction, this is a **recommendation list**, not a set of edits — no other existing page was
modified in this branch, keeping this PR scoped to the new page itself. None of the pages below
are touched by PR #362, so none of these edits would conflict with it if applied in a future,
separately authorized pass:

| From page | Suggested placement | Anchor text |
|---|---|---|
| `apex-advantage.html` | New "What's included" tile, or the dropdown nav (already added to this page's own nav/footer; the same dropdown entry could be added to other pages' nav in a future pass) | "Systems Lab" |
| `instrument-rating-training.html` | A sidebar/body mention near instrument-systems content | "Explore our interactive Pitot-Static System lab" |
| `private-pilot-training.html` | Near ground-school/systems-knowledge content | "Try Apex Advantage Systems Lab" |
| `blog-pitot-static-system-failures-airspeed-indicator.html` | End-of-article CTA — this post's own topic is a near-exact match for Lab 001 | "See it in 3-D in Apex Advantage Systems Lab" |
| `blog-instrument-currency-vs-instrument-proficiency.html` | End-of-article CTA | "Build systems understanding in Apex Advantage Systems Lab" |

## 5. Approved visuals — provenance

**The hero and Lab 001 card screenshot is a real, freshly captured screenshot of the actual
production `site/systems-lab/pitot-static.html` page** — not reused from PR #362's own screenshot
folder (which depicts the unreleased v0.2 hub/Diagnose UI) and not stock photography. It was
captured by serving `site/` locally and loading the real page; `app.js`'s own existing
`requireSession()` gate already skips authentication specifically on `localhost`/`127.0.0.1` "so
the page can be tested without credentials" (its own code comment) — **no production account was
created, and no production database write occurred** to obtain this screenshot. The image was
resized and compressed to 1600px/111KB for web delivery.

Lab 002 and Lab 003 show a plain placeholder panel ("Preview not yet available" / "Planned")
instead of any screenshot — per the directive's explicit instruction not to expose any restricted
Lab 002 asset, and because Lab 003 has no visual to show at all.

## 6. Conversion tracking assessment

**Existing analytics architecture is sufficient; no new event was introduced.**

| Need | Mechanism used | Why it's adequate |
|---|---|---|
| Marketing page visits | `landing_page_viewed` (`landing_page: 'systems-lab-marketing'`) | Already an allow-listed event (`site/analytics-events.js` `EVENT_ALLOWLIST`), same pattern used by every other marketing page. |
| Systems Lab CTA interactions | `registration_started` with a `location` property (`systems_lab_hero_primary`, `systems_lab_card_001`, `systems_lab_final_cta`, etc.) | Reuses the exact `data-apx-cta`/`data-apx-cta-location` mechanism already live on `apex-advantage.html` — copied verbatim, not reinvented. |
| Account registrations attributable to the page | `registration_started` → `registration_completed` funnel, with UTM parameters auto-forwarded from the page's own query string onto every `data-apx-cta` link (existing script, reused verbatim) | `portal-login.html`'s own `dest=` resolution already forwards `utm_*` params through the login/signup redirect chain — confirmed by reading that code, not assumed. |
| Subsequent Systems Lab engagement | `systems_lab_quiz_completed` (already fired by `site/systems-lab/app.js`, first-party, scoped inside the lab itself) | This is Systems Lab's own existing, separate analytics boundary — the marketing page does not duplicate, read, or forward any of it. |

**Consent dependency:** none new. GA4/Meta Pixel are already loaded sitewide (same as every other
marketing page); this page introduces no new third-party script and no new consent requirement
beyond what already exists across the site.

## 7. Conversion architecture

Primary CTA → `portal-login.html?view=signup&dest=systems-lab-pitot-static`. This reuses
`portal-login.html`'s **existing** `dest=` resolution (confirmed by reading `portalDestUrl()`
directly), which already special-cases `systems-lab-pitot-static` to redirect a newly
authenticated (or already signed-in) visitor straight to the real lab — **no new registration
flow, database, or redirect mechanism was created.** Secondary CTA → `apex-advantage.html`,
unchanged, no auth required.

## 8. Testing performed

- **Desktop (1440×900), mobile (390×844, iPhone-15-class viewport), and tablet (768×1024,
  iPad-class viewport)** renders captured via Playwright device **emulation** — not a physical
  device test; that distinction is stated explicitly here per the directive's own instruction.
- **Console/page errors:** zero, at all three viewports.
- **CTA destinations:** verified programmatically — all five CTAs resolve to the correct, expected
  `href` (confirmed via a DOM query, not visual inspection alone).
- **Accessibility (manual + scripted, no `axe-core` available in this environment):** single H1
  with correctly nested H2/H3 hierarchy; zero images missing alt text; skip-link is the first tab
  stop and targets `#main-content`; the FAQ accordion is keyboard-operable (`Enter` toggles
  `aria-expanded`, verified programmatically).
- **Reduced motion:** the sitewide `prefers-reduced-motion` check in `script.js` already governs
  this page's `.program-card` reveal-in animation (the same shared mechanism every other page
  uses) — not a new implementation.
- **Performance:** 9 requests, ~349 KB total page weight, ~1s to network-idle when served locally
  — no WebGL, no autoplay media, and the interactive simulation itself is never loaded on this page
  (only a static screenshot represents it), per the directive's explicit instruction.
- **Regression suite:** full `portal` vitest suite — **52 files / 1570 tests passing** (up from
  1560 before this page existed; the increase reflects an existing parametrized sitewide
  page-metadata check that now also covers this new page, all passing). Production build
  (`npm run build`) completed cleanly.
- **Release compatibility:** `git merge-tree` simulations (not pushed) against both
  `origin/main` and `origin/claude/systems-lab-v0.2` (PR #362) — **zero conflicts against either**,
  confirmed by exit code and tree-hash output, not assumed. This branch touches no file PR #362
  touches (`site/systems-lab/*`, `site/portal.html`, `site/portal-login.html`,
  `site/analytics-events.js` were all deliberately left untouched).

## 9. What this assessment does not do

- Does not apply any of the §4 internal-link recommendations to any other existing page.
- Does not claim a search ranking, volume, or CPC figure anywhere.
- Does not represent Lab 002 or Lab 003 as currently available, and does not link to or expose any
  Lab 002 asset, manifest, or instructional content.
- Does not deploy, merge, or promote anything — this branch and its draft PR are for owner review
  only.

---

**Train Beyond the Checkride.**
