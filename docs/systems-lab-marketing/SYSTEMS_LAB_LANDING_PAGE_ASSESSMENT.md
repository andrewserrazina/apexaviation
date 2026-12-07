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

# Acceptance Addendum — Final Acceptance Refinement

**Date:** 2026-12-07
**Prepared per:** "Apex Advantage Systems Lab / Marketing Landing Page — Final Acceptance
Refinement." Six targeted refinements to the already-accepted page, on the same branch
(`claude/systems-lab-marketing-page`), PR #363 kept **draft and unmerged** throughout. No
production deployment, billing activation, entitlement change, content promotion, or advertising
expenditure was made.

## A1. Subscription-compatible messaging

Revised the hero note, final-CTA copy, and two FAQ answers (visible text and matching `FAQPage`
JSON-LD, kept word-for-word identical to each other) to describe **current, present-tense free
access** rather than an implied permanent guarantee:

- Hero: now reads exactly "Start learning for free. Explore the Pitot-Static Systems Lab with your
  free Apex Advantage account." as specified.
- "How do I access Systems Lab?" now reads: "Create a free Apex Advantage account or sign in, and
  the Pitot-Static System lab is available today from your member portal at no cost." — scoped to
  Lab 001 specifically and to today, not "every Systems Lab module, forever."
- No subscription name, price, premium-tier label, or release date was added anywhere — none
  exists to name, and inventing one would violate the directive's own prohibition.
- Current free access is unchanged and unrestricted; nothing was gated.

## A2. Internal discoverability — implemented, not just recommended this time

| Page | Change |
|---|---|
| `apex-advantage.html` | New 5th tile in the existing "Everything you need to start is free" feature grid (reuses the exact existing `.apx-feature-card` pattern, same icon style); added to the Training dropdown (desktop nav), mobile nav, and footer Training column. |
| `blog-pitot-static-system-failures-airspeed-indicator.html` | Extended the article's existing `.article-cta` paragraph (not a new section) to lead with a Systems Lab link, keeping the original Apex Aviation mention after it. |
| `private-pilot-training.html` | One new line, matching the exact existing single-sentence cross-link pattern already used on that page (the adjacent "Also considering Austin proper?" line). |
| `instrument-rating-training.html` | One new line in the same pattern, placed right after the existing Apex Advantage callout — this page is the most topically relevant of the two, since pitot-static instrument failures are core instrument-rating material. |

All four files were confirmed, again, to be untouched by PR #362 (which only touches
`site/systems-lab/*`, `site/portal.html`, `site/portal-login.html`, and `site/analytics-events.js`)
before editing any of them. No nav, blog, or training page received more than one new link/line —
deliberately narrow, not a sitewide promotional sweep.

## A3. Analytics correctness — a real defect found, fixed, and verified both ways

**The suspected execution-order defect was real, and was verified empirically before any fix was
applied**, per the directive's explicit instruction not to rely on reasoning about script
semantics alone:

1. Instrumented `window.apexTrack` via `page.addInitScript` (installed before any page script runs)
   to record every call, then loaded the page as originally shipped.
2. **Result: zero calls recorded.** `landing_page_viewed` never fired. Root cause: `script.js` and
   `analytics-events.js` both carried a `defer` attribute, which postpones external-script execution
   until after the document finishes parsing — but the classic (non-deferred) inline script that
   calls `apexTrack('landing_page_viewed', ...)` still executes immediately at its position in the
   source, which is *before* either deferred script has run. `window.apexTrack` was therefore
   `undefined` at the moment the inline script's `if (window.apexTrack)` guard checked it, so the
   call silently never happened.
3. **Fix:** removed `defer` from both script tags, matching the exact, already-proven ordering every
   other marketing page on this site already uses (confirmed against `flight-training-taylor.html`,
   which fires its own `landing_page_viewed` call via the identical plain-blocking-script pattern).
4. **Re-verified with the same instrumentation after the fix:** `landing_page_viewed` now fires
   exactly once, with the correct `{ landing_page: 'systems-lab-marketing' }` payload.

**`data-apx-cta` misattribution, found and fixed:** the two "Discover Apex Advantage" secondary
links were marked `data-apx-cta`, which fires `registration_started` on click — correct for the
primary (signup-routing) CTAs, wrong for a plain navigation link to another marketing page.
Clicking through to browse `apex-advantage.html` is not starting registration, and counting it as
one would misattribute real registration-funnel data. Fixed by introducing `data-apx-utm-link` (UTM
query-param forwarding only, reusing the exact same forwarding logic — no new event, no duplicated
code) for the two secondary links, while `data-apx-cta` stays exactly as it already works sitewide
for the three genuine signup-routing CTAs. Verified empirically, both directions:
- Clicking the secondary link: **zero** `apexTrack` calls recorded.
- Clicking the primary link: `registration_started` fires with the correct `location`.
- With `?utm_source=test&utm_medium=email` on the page URL, **both** link types correctly carry the
  UTM pair through to their `href` — attribution is preserved for both, only the event differs.

**Event taxonomy, final mapping (no new event introduced anywhere in this pass):**

| Concept | Event |
|---|---|
| Landing page visit | `landing_page_viewed` (now confirmed actually firing) |
| Systems Lab CTA interaction that is a genuine registration start | `registration_started` (only on `data-apx-cta` links) |
| Plain navigation to another marketing page | No event — UTM-forwarded only, via `data-apx-utm-link` |
| Registration completion | `registration_completed` (existing, server-side, unaffected) |
| First meaningful Systems Lab engagement | `systems_lab_quiz_completed`, already fired inside the lab itself (`site/systems-lab/app.js`) — this page still does not read, duplicate, or forward any of Systems Lab's own first-party analytics, and no student instructional performance is sent to any advertising platform by this page or by the lab itself. |

No database migration was introduced or needed for any of this.

## A4. Release claim accuracy

- **Pitot-Static Diagnose:** now described as "instructor-approved and awaiting deployment" (hero
  card and framework footnote), replacing the previous generic "in active development" framing —
  this correctly reflects that content approval is complete and only release/promotion remains
  open, per the owner's confirmation. No candidate content, asset, or instructional text was
  exposed to make this change; the wording change is the only edit.
- **Inside the Engine:** unchanged — its own release gates (`instructor_technical_review`,
  `tcds_latest_compared`) are genuinely still open, so "in technical review" remains accurate as
  written. No link to it was added or exists anywhere on the page.
- **Mobile compatibility:** the FAQ answer and its matching structured-data text now explicitly
  state that testing to date has used browser emulation and that physical-device/Safari
  verification is still in progress — no longer an unqualified "yes, it works."

## A5. Accessibility — contrast audit

Built a small, self-contained automated contrast auditor (no `axe-core` or similar tool is
available in this environment) that walks every rendered text node on the live page, reads its
actual computed color and effective background, alpha-composites where needed, and computes the
real WCAG relative-luminance contrast ratio against the correct AA threshold for that text's size
and weight.

- **First run (before this pass's fixes): 5 confirmed failures** — every one of them was an ad hoc
  `rgba(255,255,255,0.3–0.45)` value used directly in inline styles, instead of the site's own
  already-vetted `--gray-2` token (0.52 alpha), which exists precisely because this exact class of
  problem was already found and fixed sitewide in an earlier pass of this project. All 5 instances
  were switched to `var(--gray-2)`.
- **Second run (after the fix): zero failures across all 32 unique color/background/size
  combinations found on the page.**
- This automated sweep is broader than, and supersedes, last time's manual/grep-based spot check —
  but it is still not a substitute for a full accessibility audit tool, and this document does not
  claim full WCAG conformance on that basis. Manual keyboard, heading-hierarchy, image-alt-text, and
  FAQ-toggle checks from the original assessment are preserved and were re-confirmed unaffected by
  this pass's changes.

## A6. Integration and regression — fresh verification

- **Re-fetched `origin/main` fresh:** `5a31c84ee26426f62de48714beb46a540164e8d2` — this is the same
  commit that merged PR #360 (Project Takeoff Stage 2), confirming the directive's "now including
  merged Project Takeoff Stage 2" instruction is already satisfied; no further movement of `main`
  has occurred since.
- **Re-fetched PR #362 (Systems Lab v0.2) fresh:** `17bf076ff294387539a88931b57464374561b718` —
  unchanged from the prior pass's read.
- **`git merge-tree` re-run against both, with this pass's own commit as the tip:** zero conflicts
  against `main` (resulting tree `76dcd2f42cf7b53660e5123cf49bb0eb5600b9cc`) and zero conflicts
  against PR #362 (resulting tree `fbd2dc90b7cc6e1f7653410621977f596c164123`) — both confirmed by
  exit code, not assumed.
- **Production release packaging / independent Pitot-Static Diagnose promotion:** unaffected either
  way — this branch touches no file the packager (`scripts/systems-lab/package-site.mjs`) or its
  allowlist (`content/labs.json`, both only on PR #362) reads from or writes to; a future promotion
  of Diagnose alone would not require any change to this marketing page, since its own copy already
  describes Diagnose as "awaiting deployment" without committing to when or alongside what else it
  ships.
- **Future native application integration boundaries:** checked for an iOS Universal Links /
  Android App Links configuration (`apple-app-site-association`, `assetlinks.json`) that this page's
  URL or links could collide with — **none exists anywhere in this repository**, confirmed by a
  direct search, not assumed. The existing iPhone app (linked from `apex-advantage.html`) does not
  currently claim any web URL as a deep link, so there is no boundary for this page to respect or
  violate.
- **Regression suite:** `portal` vitest suite — **52 files / 1570 tests passing**, unchanged count
  from before this pass (no new test added or removed; the page-metadata parametrized check already
  covered the new page as of the prior pass). Production build completed cleanly.
- **Exact tested commit hashes:** this pass's own commit on `claude/systems-lab-marketing-page`:
  `f899fa4`. Tested against `main` @ `5a31c84` and PR #362 @ `17bf076`, both re-fetched fresh in
  this same pass, not reused from the prior one.

## A7. Updated screenshots

Fresh desktop (1440×900), mobile (390×844), and tablet (768×1024) renders were captured after all
six refinements, via Playwright emulation (not physical-device testing) — attached to this PR's
conversation, not committed into the repository itself.

## A8. What this addendum does not do

- Does not merge or deploy anything — PR #363 remains draft, `main` and PR #362 are both untouched
  by this branch.
- Does not activate billing, name a subscription tier, or change any entitlement.
- Does not promote, link to, or expose any Lab 002 (Inside the Engine) asset.
- Does not claim full WCAG accessibility conformance — see §A5's explicit caveat.

---

# Final Deployment Preflight

**Date:** 2026-12-07
**Prepared per:** "Accept PR #363 as implementation-complete. Freeze the current release candidate
at 182f5d2." **This section is a preflight only. PR #363 has not been merged. Nothing below was
executed as a production action — merge is explicitly conditioned on separate owner authorization,
not granted by the directive that requested this preflight.**

## P1. Release candidate frozen

**Commit `182f5d2ac0af4d1ade2a89ce335d8a1489aacc4c`** on `claude/systems-lab-marketing-page` is the
frozen release candidate. No further commits will be added to this branch unless the owner asks for
another change — this preflight makes no code change of its own beyond the maintenance-requirement
comment in §P7 below, added and tested before this section was written.

## P2. Current production main and exact PR head

- `origin/main`: **`5a31c84ee26426f62de48714beb46a540164e8d2`** — re-fetched fresh in this pass, the
  same commit that merged PR #360 (Stage 2); unchanged since.
- PR #363 head: **`182f5d2ac0af4d1ade2a89ce335d8a1489aacc4c`** — confirmed via the GitHub API
  directly, matching the frozen candidate exactly.
- PR #363 base SHA (`5a31c84...`) matches current `main` exactly — **no drift, the PR is based on
  the actual current production tip, not a stale one.**

## P3. CI and mergeability

Checked directly against the frozen head commit, not inferred from an earlier run:

| Check | Result |
|---|---|
| `lint-test-build` | success |
| `Cloudflare Pages: apexaviation` | success |
| `Cloudflare Pages: apexadvantage` | success |
| `Workers Builds: apexaviationgroup` | success |
| `Supabase Preview` | skipped (expected in PR context — this check only runs, and only fails, on a direct push to `main`, per every prior observation in this project) |

`mergeable: true`, `mergeable_state: "clean"` (GitHub API, checked fresh).

## P4. Incremental change scope

`git diff origin/main...182f5d2` — **8 files changed, 837 insertions(+), 2 deletions(-):**

```
docs/systems-lab-marketing/SYSTEMS_LAB_LANDING_PAGE_ASSESSMENT.md  (new, this document)
site/apex-advantage-systems-lab.html                                (new page)
site/apex-advantage.html                                            (+8, internal links)
site/blog-pitot-static-system-failures-airspeed-indicator.html       (+1/-1, CTA text)
site/images/systems-lab-pitot-static-screenshot.jpg                  (new image)
site/instrument-rating-training.html                                 (+2, one line)
site/private-pilot-training.html                                     (+2/-1, one line)
site/sitemap.xml                                                     (+6, one entry)
```

Every file is static site content or documentation. **Confirmed by direct search, not assumed: zero
files matching any database migration, schema, Supabase function, portal application code,
pricing, entitlement, or billing path appear anywhere in this diff.**

## P5. Cloudflare deployment and rollback reference

Current production Cloudflare Pages deployments (both built from `main` @ `5a31c84`, confirmed via
the same check-run that would build PR #363's own preview):
- `apexaviation` project: deployment `c7346def-d492-48e8-ad65-6a4d620f5ccb`.
- `apexadvantage` project: deployment `f1296e88-515b-448f-bc53-94383f98dd60`.

**These are the rollback reference.** Because this change set is purely additive static content (no
migration, no Edge Function redeploy, no entitlement change), rollback — if ever needed — is
trivial and has zero data-integrity implications: either revert the merge commit and let CI
redeploy automatically, or roll back to the above deployment IDs directly in the Cloudflare
dashboard. No database state depends on this change in either direction.

## P6. Live Pitot-Static destination — confirmed available now, before merge

Fetched directly from production: `https://apexaviationtx.com/systems-lab/pitot-static` →
**HTTP 200**, page title confirmed (`Pitot-Static System · Systems Lab | Apex Advantage`). The
primary CTA this new page points every visitor toward is live and working right now, independent of
whether or when PR #363 itself merges.

## P7. Standing requirement: keep release-status copy current

**Recorded here, not as a page edit** — adding an in-page comment was considered, but would have
moved the page's own content past the exact frozen commit (`182f5d2`) the owner specified, so it was
deliberately left out of the frozen candidate rather than silently extending it. The requirement
itself: **whenever a new Systems Lab module or learning mode (Explore/Learn/Check/Diagnose) is
actually promoted to production, the Lab Collection section's status badges, descriptions, and
CTAs — and the framework-section footnote, and the FAQ answers/structured data — must all be
updated in the same change that promotes it**, verified against the real deployed state (and the
release registry, once PR #362 ships one), not assumed, the same way this page's original claims
were verified rather than assumed. This requirement should be applied as part of whatever future
change actually performs a promotion — at that point, adding it as an in-page comment too (not just
here) is reasonable and no longer conflicts with any frozen candidate.

## P8. Post-deployment verification procedure — PREPARED, NOT YET EXECUTED

This is the exact procedure to run once the owner gives separate authorization to merge. **Nothing
in this section has been run.** No synthetic production registration or advertising conversion will
be created as part of it without separate authorization, per the directive.

1. **Public landing page availability:** fetch `https://apexaviationtx.com/apex-advantage-systems-lab`
   directly, confirm HTTP 200 and that the served HTML matches what was committed (not a stale
   cache).
2. **Desktop and mobile rendering:** load the live URL in Playwright at the same three viewports
   used throughout this review (1440×900, 390×844, 768×1024) and screenshot each — emulation, same
   caveat as every prior screenshot in this engagement.
3. **Internal navigation and links:** click through (or programmatically verify `href`s of) every
   link added or changed in §P4 — the new page's own nav/footer, the `apex-advantage.html` feature
   tile/nav/footer entries, the blog CTA, and the one-line mentions on the two training pages —
   confirm each resolves to a real, live page.
4. **Registration/sign-in routing:** confirm the primary CTA's live `href`
   (`portal-login.html?view=signup&dest=systems-lab-pitot-static`) actually reaches the real sign-in/
   registration flow and that a successful sign-in returns to the Pitot-Static lab, per that page's
   existing `dest=` handling (read, not re-tested with a real account in this preflight).
5. **UTM forwarding:** load the live page with `?utm_source=...` present and confirm (via DOM
   inspection, not a real submitted lead) that the forwarded query string appears on both
   `data-apx-cta` and `data-apx-utm-link` hrefs, matching the local verification already performed
   in the Acceptance Addendum.
6. **Analytics initialization and actual event delivery:** repeat the `window.apexTrack`
   instrumentation approach from the Acceptance Addendum (§A3) against the **live** URL, confirming
   `landing_page_viewed` actually fires with the live page's real script loading order — this is the
   one check most worth re-running post-deploy specifically, since it was the exact class of defect
   found and fixed in this round.
7. **Canonical URL and sitemap:** confirm the live page's `<link rel="canonical">` matches its own
   URL exactly, and that `https://apexaviationtx.com/sitemap.xml` includes the new entry.
8. **Accurate released-vs-upcoming content claims:** re-confirm, against whatever is live in
   production *at deployment time* (not assumed to be unchanged from this preflight), that Lab 001's
   Explore/Learn/Check are still genuinely released and Diagnose still is not — i.e., re-run the same
   kind of direct verification §1 of the original assessment performed, not just trust that nothing
   changed.
9. **No links to candidate engine content:** confirm no href anywhere on the live page points to
   `/systems-lab/o360-engine` or exposes any Lab 002 asset path.
10. **No console errors:** load the live page with Playwright console/page-error listeners attached,
    same method used throughout this review, confirm zero errors.

## P9. What this preflight does not do

- Does not merge PR #363.
- Does not execute §P8 — that happens only after separate owner authorization, and this document
  will be updated with the actual results at that time, not before.
- Does not touch PR #362, apply migration v172, promote any instructional content, activate any
  subscription, or modify any advertising campaign.

---

# Production Deployment Record — PR #363 Merged

**Date:** 2026-12-07
**Authorization:** Explicit owner authorization for "the controlled production merge and deployment
of PR #363," received after the Final Deployment Preflight (§P1-P9) above, subject to the 8 numbered
safeguards in that authorization.

## D1. Pre-merge reconfirmation (safeguard 1)

- Production `main` immediately before merge: `5a31c84ee26426f62de48714beb46a540164e8d2` — unchanged
  from §P2, no drift.
- PR #363 head immediately before merge: `c3a009f518af0a5757e45c1c704c433b5e35d16b` (one commit past
  the frozen `182f5d2`, documentation-only — see §D2).
- CI on that head, all green: `lint-test-build` success, `Cloudflare Pages: apexadvantage` success,
  `Cloudflare Pages: apexaviation` success, `Workers Builds: apexaviationgroup` success, `Supabase
  Preview` skipped (expected — matches every prior PR-context observation in this project).
- `mergeable_state: clean`.

## D2. Frozen-implementation verification (safeguard 2)

- `git log 182f5d2..c3a009f --oneline`: exactly one commit, `c3a009f — Final deployment preflight for
  PR #363 (no merge)`.
- That commit's diffstat: `SYSTEMS_LAB_LANDING_PAGE_ASSESSMENT.md` only, 142 insertions, 0 deletions.
- `git diff 182f5d2..c3a009f -- site/apex-advantage-systems-lab.html`: empty — byte-identical to the
  frozen candidate.
- `git diff 182f5d2..c3a009f --name-only | grep -v '^docs/'`: no output — confirmed no non-documentation
  file changed between the frozen candidate and the merged head.

## D3. Cloudflare rollback reference confirmation (safeguard 3)

Re-checked against the pre-merge production commit `5a31c84`: both deployment IDs captured in the
preflight (§P5) were reconfirmed current and successful immediately before merge —
`apexaviation` → `c7346def-d492-48e8-ad65-6a4d620f5ccb`, `apexadvantage` →
`f1296e88-515b-448f-bc53-94383f98dd60`. Both remained valid rollback targets at merge time.

## D4. Merge execution and deployment monitoring (safeguard 4)

- PR #363 marked ready for review (`draft: false`), then merged via `merge` method (not
  squash/rebase, consistent with prior PR #360/#361 handling).
- **Merge commit: `2e4a75058355ed874c3e8af6326c034635e84a83`**
- Production `main` confirmed to point to this commit post-merge.
- New Cloudflare/CI check-runs on the merge commit, all completed:
  - `Cloudflare Pages: apexaviation` → success, deployment `daf591cb-0095-4a67-b9cb-b5f2ecb9b6ae`
  - `Cloudflare Pages: apexadvantage` → success, deployment `b8bddce8-7a57-48fb-9c36-f55e14d97f28`
  - `Workers Builds: apexaviationgroup` → success
  - `lint-test-build` → success
  - `Supabase Preview` → **failure** — investigated (see §D7); confirmed pre-existing drift
    ("Remote migration versions not found in local migrations directory"), present identically on
    the pre-merge production commit `5a31c84` as well, and unrelated to PR #363 (which touched zero
    migration files). Not a regression introduced by this deployment.

## D5. Post-deployment verification — all 10 checks (§P8) executed against live production

1. **Public landing page availability:** `https://apexaviationtx.com/apex-advantage-systems-lab` →
   HTTP 200. Served HTML diffed against the committed file: identical except for Cloudflare's own
   automatic email-obfuscation rewriting of the `mailto:` link (a standard Cloudflare feature, not a
   content discrepancy). **PASS.**
2. **Desktop and mobile rendering:** Playwright screenshots captured at 1440×900, 390×844, and
   768×1024. All three render correctly with intact Apex branding, layout, and content. **PASS.**
3. **Internal navigation and links:** all 26 unique internal links discovered on the live page
   (new page's own nav/footer/FAQ anchors, `apex-advantage.html`'s feature tile/nav/footer, the blog
   CTA, the two training-page one-liners, portal-login routes) returned HTTP 200. **PASS.**
4. **Registration/sign-in routing:** all three primary CTAs resolve to
   `portal-login.html?view=signup&dest=systems-lab-pitot-static`, confirmed live (HTTP 200). **PASS.**
5. **UTM forwarding:** loaded live page with `?utm_source=google&utm_medium=cpc&utm_campaign=ft01`;
   confirmed the query string is correctly appended to both `data-apx-cta` and `data-apx-utm-link`
   hrefs. **PASS.**
6. **Analytics initialization and actual event delivery:** `window.apexTrack` instrumentation against
   the live URL confirmed `landing_page_viewed` fires exactly once with the correct
   `{ landing_page: 'systems-lab-marketing' }` payload — the exact defect class fixed in the
   Acceptance Addendum is confirmed resolved in production. **PASS.**
7. **Canonical URL and sitemap:** live `<link rel="canonical">` matches
   `https://apexaviationtx.com/apex-advantage-systems-lab` exactly; live `sitemap.xml` includes the
   new entry. **PASS.**
8. **Accurate released-vs-upcoming content claims:** re-verified directly against current production
   main (not assumed unchanged) — Lab 001 Pitot-Static is `listed: true` in the live portal nav with
   Explore/Learn/Check live and no Diagnose mode present in the live `app.js`; Lab 002 (o360-engine)
   is `listed: false` with manifest status `"instructor technical review pending"`; Lab 003
   (Carburetion) has zero implementation on main. All three match the live marketing page's claims
   exactly. PR #362 (which holds the unreleased Diagnose mode) reconfirmed still open/draft/unmerged.
   **PASS.**
9. **No links to candidate engine content:** confirmed no href on the live page references
   `/systems-lab/o360-engine` or any Lab 002 asset path. **PASS.**
10. **No console errors:** Playwright console/page-error listeners attached to the live page recorded
    zero console errors and zero page errors. **PASS.**

**Methodological note:** an automated full-page screenshot initially appeared to show the Lab
Collection card grid as blank. Investigation found this was an artifact of Playwright's
`scrollIntoViewIfNeeded()` capturing the section mid-transition, immediately after it triggered the
site's existing scroll-reveal `IntersectionObserver` (defined in `site/script.js`, applied to
`.program-card` and other card classes sitewide, already used on the homepage — not something
introduced by this page). Re-checked after allowing the CSS transition to settle (~1.2s): all three
cards render fully opaque with correct content, matching the committed design exactly. Confirmed via
a settled element screenshot. This was a testing-timing artifact, not a production defect.

## D6. Existing functionality, authentication, attribution, and instructional access (safeguard 7)

- `apex-advantage.html`: HTTP 200, zero page errors, new Systems Lab feature tile present and linking
  correctly.
- Existing production Pitot-Static Systems Lab instructional experience
  (`/systems-lab/pitot-static`): HTTP 200, zero page errors — confirmed unaffected by this deployment.
- `portal-login.html` auth-entry routing: HTTP 200, `dest=systems-lab-pitot-static` parameter
  preserved through the route.
- UTM/attribution forwarding spot-checked on an existing, unrelated page (`/pricing`): confirmed still
  functioning.

## D7. Supabase Preview check — investigation detail

The `Supabase Preview` check's failure annotation reads: `"Remote migration versions not found in
local migrations directory."` This reflects a pre-existing drift between the remote database's
migration history and the repository's `supabase/migrations/` directory, unrelated to this PR. It was
confirmed present identically on the production commit immediately prior to this merge (`5a31c84`),
and PR #363's full diff contains zero changes to any migration file. No action was taken on this per
the explicit scope of this authorization (which covers only PR #363); it is recorded here for owner
awareness, not remediated.

## D8. Outstanding limitations

- The `Supabase Preview` CI check remains in a pre-existing failing state unrelated to this
  deployment (§D7). Not remediated under this authorization's scope.
- No synthetic production registrations or advertising conversions were generated, per the explicit
  prohibition in this authorization.
- PR #362, migration v172, instructional content promotion, subscription billing, entitlement
  changes, and advertising campaign activation remain untouched and unauthorized, consistent with
  every prior phase of this engagement.
- The standing requirement to update the marketing page's release-status copy whenever a new Systems
  Lab module or learning mode is promoted (recorded in the Acceptance Addendum, §A-adjacent) remains
  a documentation-only requirement, not yet implemented as an in-page mechanism, by deliberate choice
  to preserve the frozen candidate hash through the preflight and merge.

## D9. Summary

PR #363 (Apex Advantage Systems Lab Public Marketing Landing Page) merged to production at commit
`2e4a75058355ed874c3e8af6326c034635e84a83`. Both Cloudflare Pages deployments succeeded
(`apexaviation` → `daf591cb-0095-4a67-b9cb-b5f2ecb9b6ae`, `apexadvantage` →
`b8bddce8-7a57-48fb-9c36-f55e14d97f28`). All 10 post-deployment verification checks from §P8 passed.
Existing Apex Advantage functionality, authentication routing, attribution, and instructional access
confirmed unaffected. No material regression identified; no rollback required. Deployment and
verification complete.

---

**Train Beyond the Checkride.**
