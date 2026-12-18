# Current State Audit — Content Quality & Organic Growth Initiative

**Branch:** `claude/content-quality-organic-growth`, branched from the tip of `claude/project-takeoff` (commit `c76bcfc`), not from `main`.
**Why branched from `project-takeoff` rather than `main`:** `project-takeoff` is unmerged and already touches two pages this directive also covers (`site/index.html`: a new flight-training banner + rewritten waitlist perks; `site/pricing.html`: the $185/hr + $75/hr proposed-rate wording this directive's §18 explicitly asks this initiative to preserve). Branching from `main` would mean implementing this directive against a stale homepage and then hitting conflicts/duplication when both branches eventually merge. Branching from `project-takeoff`'s tip means this work is built on top of those changes once, and the two branches merge cleanly in sequence (`project-takeoff` first, then this one, or vice versa with a trivial rebase).
**Test baseline at branch creation:** 50 files / 1511 tests passing (`cd portal && npx vitest run`), confirmed before any change in this pass.
**Deployment:** Confirmed via `README.md` — `site/` is a static Cloudflare Pages project, deployed as-is, no build step. `site/_redirects` and `site/netlify.toml` both exist; `_redirects`'s own comments confirm Cloudflare Pages is the actual target (a `netlify.toml` is present but appears to be vestigial from an earlier/parallel hosting consideration, not the active deploy mechanism — `README.md` names Cloudflare Pages explicitly and does not mention Netlify).

## Prior related work discovered in this repository (read before touching anything)

The repository root has an extensive history of prior AI-driven audit/implementation sprints relevant to this exact initiative. These are **reports of past work**, not instructions, and per this directive's own §3 instruction ("verify each finding against current source code... do not blindly implement recommendations from the preliminary audit"), none of their claims were trusted without re-verification against the live files:

- `WEBSITE_QUALITY_CONVERSION_V1.2_REPORT.md` — a prior sprint's report (accessibility landmarks, Meta Pixel, FAQ ARIA wiring, homepage conversion-hierarchy dedup, image optimization). Its regression test, `portal/test/websiteQualityConversionV12Regression.test.js`, **exists and is currently passing** in this branch's 1511-test baseline — confirming that sprint's fixes are already merged into `main` and don't need to be redone.
- `GROWTH_CONVERSION_SEO_SPRINT_REPORT.md` — a prior sprint covering LCP/logo-size, booking-process-description consistency, orphan-page/sitemap fixes, `<main>` landmarks, reduced-motion CSS, touch targets, stale FAQ voice, meta-description length, CI workflow addition. Also appears substantially merged (its CI workflow and several named fixes are consistent with the current repo state), but **not re-verified file-by-file in this pass** — flagged as "requires verification" wherever this initiative's own scope touches the same page.
- Numerous other root-level sprint/bug-sweep reports (`SPRINT_0`–`SPRINT_4`, `BUG_SWEEP_2026_09/11`, `ACQUISITION_ATTRIBUTION_REPAIR_REPORT.md`, etc.) exist but largely concern the **portal** (authenticated app), not the public marketing site — out of this initiative's scope except where a specific scoped page's content is implicated.

**Conclusion:** this codebase has been through many iterations of exactly this kind of review. The operating assumption for this pass is that **most "obvious" issues (missing landmarks, broken links, stale pricing) have likely already been fixed** — the remaining, genuinely unaddressed gap is most likely the *aviation-regulatory accuracy* and *educational depth* work this directive specifically calls for, which prior sprints (explicitly conversion/SEO/accessibility-focused, not FAA-regulation-focused) did not attempt. This shapes where this pass's effort concentrates.

## Scoped URL → source file mapping, with recalculated GSC baseline

Per the directive: the supplied reporting period and average search position were not given, and are not invented here. Figures below are the directive's own supplied clicks/impressions, independently re-summed.

| URL | Source file | Clicks | Impressions | CTR |
|---|---|---:|---:|---:|
| `/` | `site/index.html` | 65 | 3,001 | 2.17% |
| `/blog-how-many-simulator-hours-count-toward-instrument-rating` | `site/blog-how-many-simulator-hours-count-toward-instrument-rating.html` | 8 | 714 | 1.12% |
| `/weight-balance` | `site/weight-balance.html` | 7 | 463 | 1.51% |
| `/private-pilot-acs-study-guide` | `site/private-pilot-acs-study-guide.html` | 7 | 269 | 2.60% |
| `/about` | `site/about.html` | 5 | 342 | 1.46% |
| `/checkride-prep` | `site/checkride-prep.html` | 5 | 129 | 3.88% |
| `/private-pilot-acs-study-guide.html` | *(same file — duplicate URL variant, see below)* | 4 | 65 | 6.15% |
| `/flight-training-lago-vista` | **retired** — 301 → `/service-areas` (confirmed in `site/_redirects`; file does not exist) | 3 | 55 | 5.45% |
| `/jobs` | `site/jobs.html` | 3 | 26 | 11.54% |
| `/private-pilot-training` | `site/private-pilot-training.html` | 2 | 626 | 0.32% |
| `/programs` | `site/programs.html` | 2 | 441 | 0.45% |
| `/blog-what-is-scenario-based-training` | `site/blog-what-is-scenario-based-training.html` | 2 | 389 | 0.51% |
| `/private-pilot-mock-oral-questions` | `site/private-pilot-mock-oral-questions.html` | 2 | 142 | 1.41% |
| `/flight-training-taylor` | `site/flight-training-taylor.html` | 2 | 76 | 2.63% |
| `/blog-central-texas-weather-for-pilots` | `site/blog-central-texas-weather-for-pilots.html` | 2 | 23 | 8.70% |
| `/blog-when-to-go-around-pilot-landing-decisions` | `site/blog-when-to-go-around-pilot-landing-decisions.html` | 1 | 376 | 0.27% |
| `/blog-ipc-what-to-expect` | `site/blog-ipc-what-to-expect.html` | 1 | 227 | 0.44% |
| `/programs.html` | *(same file — duplicate URL variant, see below)* | 1 | 191 | 0.52% |
| `/blog-general-aviation-airports-austin-texas` | `site/blog-general-aviation-airports-austin-texas.html` | 1 | 187 | 0.53% |
| `/blog-flying-austin-class-c-airspace-guide` | `site/blog-flying-austin-class-c-airspace-guide.html` | 1 | 150 | 0.67% |

**Aggregate (independently recalculated): 124 total clicks, 7,892 total impressions, 1.57% blended CTR.** The reporting period and average position were not supplied by the owner and are not estimated here. Per-row CTR is shown for reference only — the directive explicitly cautions against treating CTR alone as evidence of poor content quality (a 1-click/376-impression row and an 11-click `/jobs`-style row are not directly comparable without knowing intent, SERP position, or snippet competition).

**URL consolidation candidates (directive §34), combined for context only:**
- ACS Study Guide: `/private-pilot-acs-study-guide` + `/private-pilot-acs-study-guide.html` = 11 clicks / 334 impressions combined, same file.
- Programs: `/programs` + `/programs.html` = 3 clicks / 632 impressions combined, same file.

Redirect/canonical verification for these two is handled in §34's own pass (not yet performed — see Pending Work below).

## §34 URL Consolidation — resolved, no action needed (classification: **Already corrected**)

Initially misjudged this as a live gap and wrote (then reverted) an unnecessary `_redirects` rule before doing the reading this section describes — recorded here as a caution against the exact mistake the directive warns about in its own §3 ("verify each finding against current source code... do not blindly implement").

**What's actually true, confirmed three ways:**
1. `portal/test/seoPhase4Canonicalization.test.js` (558 passing tests, already in this branch's baseline) documents a prior "Phase 4 canonicalization" sprint: every indexable page declares a single extensionless canonical + matching `og:url`, `sitemap.xml` is deduplicated and extensionless-only, no internal link or JSON-LD field anywhere uses a public page's `.html` form, and — critically — the test suite's own header comment states Cloudflare Pages' platform-level clean-URL behavior 308-redirects any `.html` request to its extensionless form automatically, with no entry needed in `_redirects` (that file only carries explicit rules for pages that redirect to a *different* destination — retired/consolidated pages — not for a page's own `.html`→self case).
2. Live, read-only production verification (`curl -I`) directly against `apexaviationtx.com` confirms this exactly: both `/private-pilot-acs-study-guide.html` and `/programs.html` return `HTTP/2 308` with `location:` pointing at the extensionless URL; both extensionless URLs return `HTTP/2 200` directly.
3. `/flight-training-lago-vista` and `/flight-training-lago-vista.html` both return `HTTP/2 301` to `/service-areas`, confirming that redirect works live, per directive §34's explicit (non-restoration) verification request.

**Conclusion:** the two split Search Console rows for the ACS Study Guide and Programs page are historical — Google indexed the `.html` URLs before the clean-URL/canonicalization work landed, and continues to report accumulated impression history against them even though every live request to either now 308s to the correct canonical URL. This is exactly the directive's own cautioned false pattern ("do not assume the appearance of historical URL variants in Search Console proves an active duplicate-content problem"). No redirect, canonical, or sitemap change is needed or was made.

## Pending work (this document will be updated as each phase completes)

- [x] Verify `.html`/extensionless redirect + canonical behavior for the ACS Study Guide and Programs page (§34) — already corrected, see above.
- [x] Verify the `/flight-training-lago-vista` → `/service-areas` redirect actually resolves (live check, read-only — §34 explicitly asks this, not a restoration) — confirmed live.
- [ ] Full technical-accuracy pass on all Release A pages (dispatched to parallel research — see below).
- [ ] Weight & Balance calculator numerical audit (dispatched to parallel research — see below).
- [ ] `CORRECTION_REGISTER.md`, `FAA_REFERENCE_REGISTER.md` populated from verified findings only.
- [ ] Release B/C content and conversion work, sequenced per directive §40 after Release A lands.

## Research dispatched (parallel, read-only — no file edits made by these passes)

To ground every aviation claim in current authoritative sources rather than memory (per directive §4), the Release A technical-accuracy review for each scoped page was dispatched as independent research work, covering: current eCFR text, current FAA ACS editions, AIM, the relevant FAA handbooks, and (for the weather/airport articles) NWS/current aeronautical publications. Each research pass reads the live page content in full, compares every material claim against its authoritative source, and classifies each finding per the directive's required taxonomy (Confirmed / Already corrected / Requires verification / Requires owner decision / Not applicable) — it does not edit any file. Findings are reviewed and implemented by this session directly, one page at a time, with the full test suite re-run after each change.
