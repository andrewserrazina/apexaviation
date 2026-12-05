# Validation Report

Branch: `claude/content-quality-organic-growth`
Covers: Release A (Technical Integrity), Release B (Educational Value & Conversion), and Release C/D (Educational Authority Expansion & Final Integration) — see §8 for the Release C/D addendum
Validated: 2026-12-05

---

## 1. Automated test suite (regression baseline)

```
Test Files  52 passed (52)
     Tests  1538 passed (1538)
```

The Release A baseline was 51 test files / 1,525 tests. The growth to 52 files / 1,538 tests
reflects the new `portal/test/wbCalcCore.test.js` (13 unit tests for the shared W&B math
module extracted in Release B.6) plus incidental additions to `weightBalanceCalculator.test.js`
needed to wire the shared module into the existing sandbox-extraction harness. **No existing
test was deleted, skipped, or weakened to make the suite pass** — every test from the Release A
baseline still exists and still passes unmodified in behavior.

All tests run via `npx vitest run` from `/home/user/apexaviation/portal`.

## 2. Browser console / runtime error check

Every page with a material content or script change in Release A and Release B was loaded in a
real Chromium instance (Playwright, `/opt/pw-browsers/chromium`) at both a desktop (1440×900)
and a mobile (390×844) viewport, with `console.error` and `pageerror` listeners attached. Pages
checked this way: `index.html`, `private-pilot-training.html`, `flight-training-taylor.html`,
`private-pilot-acs-study-guide.html`, `private-pilot-mock-oral-questions.html`,
`weight-balance.html`, `portal.html` (W&B calculator), `checkride-prep.html`, `about.html`,
`jobs.html`, `programs.html`.

**Result: zero console errors or page errors on any checked page, at either viewport.**

## 3. Visual / mobile responsiveness check

Full-page and targeted-section screenshots were taken at both viewports above for each
materially changed page and visually reviewed, specifically checking:

- New sections/cards reflow to a single column at mobile width with no horizontal scroll or
  clipped text (confirmed on Programs, Private Pilot Training, Jobs, Checkride Prep)
- The Weight & Balance public demo's new input fields render with consistent dark styling
  across all rows, including the altitude mini-calculator (this specifically caught and fixed a
  CSS-selector scoping bug — see `CORRECTION_REGISTER.md` / conversation history — where the
  selector `.wb-demo-table .wb-demo-input` missed inputs outside the table element; broadened to
  bare `.wb-demo-input` and re-verified)
- The Programs page's new "Available Right Now" section groups correctly above "Learning to
  Fly" at both viewports, with the alternating light/dark section background pattern preserved

No visual regressions were found in any of the unchanged surrounding page content.

## 4. Accessibility validation

An automated WCAG 2.0 A/AA + best-practice scan (`axe-core` 4.14.1, via Playwright) was run
against the ten pages listed in §2. This is a genuine automated check, not a manual visual
impression — full methodology and raw results are in the session's scratch directory and
summarized below.

**Findings, classified by whether this release introduced them:**

| Violation | Pages | Introduced by Release A/B? | Disposition |
|---|---|---|---|
| `heading-order` (an `h4` skips a heading level) | All 10 pages checked, identically | **No** — traced to the shared sitewide footer component ("Training" / "Company" / "Contact" column headings), present on every page of the site before this branch existed | Pre-existing, sitewide. Recommend for a dedicated footer-markup fix outside this content-focused release |
| `color-contrast`, `link-in-text-block` on `private-pilot-training.html` and `flight-training-taylor.html` | Both pages | **No** — traced via diff to specific paragraphs/links that existed before this branch (e.g. the "Also considering Austin proper?" cross-link, external `target="_blank"` links) and were not touched by any Release A/B edit on these pages | Pre-existing. Out of scope for this release |
| `color-contrast`, `region`, `aria-prohibited-attr` on `weight-balance.html` and `checkride-prep.html` (`.social-proof-strip__*`, `#cpStickyCta`, `.cp-announce`, `.cp-final__brandline`, `.cp-footer__*`) | Both pages | **No** — confirmed via diff: zero of these class/id names appear in any line this branch added or changed on either page | Pre-existing shared components. Out of scope for this release |
| `color-contrast` on `jobs.html` (the "Type/Format/Schedule/Start date" metadata labels and the small mailto disclaimer paragraph, both at `rgba(255,255,255,0.4)`) | `jobs.html` | **Partially** — the violating *color value* is a pre-existing sitewide micro-copy convention already present on the page's existing Ground Instructor card (added before this branch); Release B.8a's new Taylor CFI card reused that same convention for consistency rather than introducing a new one | New instance of a pre-existing design-system contrast shortfall. See disposition below |

**Disposition on the one new instance:** The `rgba(255,255,255,0.4)` low-contrast label pattern
is a sitewide design-system convention (small uppercase metadata labels and fine-print
disclaimers on dark navy cards), not something unique to the page or card this release added. It
measures 3.34:1–3.48:1 against a 4.5:1 AA requirement for small text. AGENTS.md instructs this
project to "Follow Apex branding exactly" and not modify colors without authorization, and the
same color value is already used identically elsewhere on this exact page (and likely sitewide
on every dark card using this micro-copy style) — unilaterally darkening/lightening it on only
the one new card would create an *inconsistency* with the existing, unmodified card right above
it, rather than a fix. **Recommend as an owner-decision item**: either accept a sitewide token
change (e.g. `rgba(255,255,255,0.4)` → `rgba(255,255,255,0.55)` or higher for this specific
micro-copy role) as a Release D / dedicated accessibility pass, or confirm the current contrast
is an accepted tradeoff for the brand's visual weight hierarchy. Not changed in this pass to
avoid a one-off, page-level divergence from the established system.

**No new `heading-order`, `region`, `aria-prohibited-attr`, or `link-in-text-block` violations
were introduced by any Release A/B edit.**

*Limitation:* `axe-core` catches a meaningful, broad subset of WCAG issues (missing landmarks,
contrast, heading structure, common ARIA misuse) but is not a substitute for manual
screen-reader and keyboard-navigation testing, which was not performed this pass. Keyboard
focus order and screen-reader label quality on the newly interactive Weight & Balance demo
inputs specifically would benefit from a manual pass before launch.

## 5. Navigation / internal-link check

- Confirmed (via `grep` across all 38 site pages that link to `programs#...` anchors) that the
  Programs page reorganization (Release B.8c) preserved every existing section `id`
  (`#learning`, `#current-pilots`, `#recurrent`, `#proficiency`) referenced by the sitewide
  footer's "Quick Links" block — no inbound link anywhere on the site was broken by the
  reorganization. The new `#available-now` section is additive only.
- One pre-existing, sitewide labeling looseness was surfaced during this check (the footer's
  `programs#learning` link is labeled "Checkride Prep," a weaker match now that checkride-prep
  content has moved out of that section) and is logged as finding PROG-03 in
  `CORRECTION_REGISTER.md` for an owner decision rather than fixed unilaterally, since it would
  require a coordinated edit across ~38 files.
- Spot-checked each new/changed CTA link on Programs, Checkride Prep, Private Pilot Training,
  and Jobs resolves to its intended destination (`apex-advantage-private-instruction#book`,
  `checkride-prep`, `apex-advantage-mock-oral`, `/#waitlist`, the two `mailto:` application
  links) — all correct.

## 6. Production data verification (read-only, directive-authorized)

Three "requires verification" items carried over from the Release A correction register were
resolved this pass via direct, read-only Supabase queries against the live production project
(`wqzfhcjsfzwrimvsudxy`), per the directive's explicit read-only production verification
authorization:

- `dpe_questions` table: 464 total rows (400 Private Pilot, 64 Instrument) — confirms the
  Checkride Prep System's "every ACS area of operation" claim is substantively accurate.
- `checkride_prep_unlocked` column is a plain boolean with no expiry column — confirms the
  "lifetime access" framing used in existing copy is accurate.
- The real sample question added to `checkride-prep.html` (id `asp-11`, Class D airspace) was
  pulled directly from this table rather than written from scratch, so the "real question from
  the question bank" claim on that page is literally true.

No write operations were performed against production at any point in this session.

## 7. Release C/D addendum — expanded validation

Everything in §1–7 above was re-run (not just re-stated) after Release C and D's work, plus several
checks §1–7 didn't originally cover:

**Test suite**: still 52 files / 1,538 tests passing — Release C/D added documentation and content
only, no new application code, so the count is unchanged from the Release B figure.

**Production build**: `npm run build` (Vite) completes cleanly in ~1.3s, no errors or warnings.

**Lint**: `npm run lint` (oxlint) reports only pre-existing warnings (unused variables/parameters in
`supabase/functions/*`, `portal/test/*`, and a few `.jsx` files) — confirmed via `git diff
--name-only` that zero `.ts`/`.jsx` files outside `site/` or `portal/test/` were touched by this
branch at all, so none of these warnings are attributable to Release A–D's work.

**Lead capture / attribution / checkout / auth regression** (Release D §6's explicit ask, "in an
isolated environment"): ran the 8 existing test files that specifically cover this surface
(`captureWaitlistLead`, `submitWaitlistForm`, `acquisitionAttributionRepair`,
`attributionPersistence`, `abandonedCheckoutRecovery`, `checkoutObservability`,
`staticPortalAuth`, `stripeWebhookRetry`) — 122/122 passing. These tests run against mocked/stubbed
Supabase clients (the existing isolated-environment convention for this codebase), not live
production — no real customer records, payments, or production database writes were made or
needed.

**Internal link validation**: extracted every internal `href` from all 19 content pages plus
`fleet.html` (57 unique paths) and confirmed each resolves to a real file on disk, accounting for
this site's extensionless-URL convention. Zero broken links.

**Full accessibility re-sweep**: ran a fresh desktop+mobile Playwright pass (40 page loads total: 20
pages × 2 viewports) across every materially-revised page, with a fresh `axe-core` scan on each
desktop load. Result: zero console/page errors anywhere. The scan caught **two new** color-contrast
violations this session's own Release C content introduced — a diagram caption and a new dated
disclaimer, both reusing an existing low-contrast convention without checking it — fixed
immediately (see `CORRECTION_REGISTER.md`, A11Y-03). A further three instances of that same
convention were confirmed pre-existing (via diff) on other articles and deliberately left alone as
a separate, out-of-scope finding (A11Y-04), consistent with this report's existing disposition on
A11Y-02.

**SEO/structured-data**: see `SEO_STRUCTURED_DATA_AUDIT.md` for the full pass — sitemap `lastmod`
staleness and 13 over-length meta descriptions were found and fixed; canonical URLs, JSON-LD
validity, indexability, and robots.txt were all verified already correct.

**Branch integration**: see `PROJECT_TAKEOFF_INTEGRATION.md` — confirmed via `git merge-base` that
this branch is a strict linear superset of both `main` and `claude/project-takeoff`, so there is no
merge conflict to reconcile. Pricing consistency ($185/$75/$260, as it stood at the time this
section was written) re-verified directly across all five files that state it.

**Update (Final Owner Remediation Directive v1.0):** the owner has since approved a rate change to
$185/$70/$255; the public pricing figures referenced just above are from the Release D baseline and
are superseded — see `CORRECTION_REGISTER.md`'s pricing-audit entries and
`PROJECT_TAKEOFF_INTEGRATION.md` §8 for the current figures and the re-verified ancestry/pricing
consistency check performed as part of that later directive (branch ancestry finding unchanged;
Project Takeoff's own branch required a separate narrowly-scoped fix to match).

## 8. Overall verdict

No regressions found. All 1,538 automated tests pass. No new console/runtime errors on any
changed page. No new broken internal links. The one new accessibility finding is a consistent
reuse of an existing, pre-release sitewide convention rather than a newly-invented shortfall, and
is logged for an explicit owner decision rather than silently fixed or silently ignored.
**Consolidated owner technical review remains the gating step before any merge or deploy,** per
the directive's authorization boundary — nothing in this report should be read as self-certifying
production readiness.
