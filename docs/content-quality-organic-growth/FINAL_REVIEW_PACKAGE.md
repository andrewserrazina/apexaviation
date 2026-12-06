# Final Owner Review Package — Content Quality & Organic Growth Initiative

**Releases A–D, complete. Final remediation pass (below, §0) also complete. Pending consolidated
owner technical review and deployment authorization.**
**Branch: `claude/content-quality-organic-growth`. Not merged. Not deployed.**
**Draft PRs open: #360 (this branch → `main`) and #361 (Project Takeoff + pricing fix → `main`,
the Stage 1 release candidate). Neither is merged.**

This document is the executive entry point. Every claim below is backed by one of the detailed
documents in this same directory — this package summarizes and cross-references rather than
repeating their full content. Sections 1–13 are the original Release A–D package, preserved as
written; §0 below records what has happened since, per the directive's instruction to reconcile
documentation rather than rewrite history.

## 0. Final Owner Remediation Directive v1.0 (2026-12-05) — what changed after Release A–D

The owner reviewed the Release A–D package below, recorded a set of explicit decisions, and
authorized a bounded final remediation pass — "a bounded closeout pass, not authorization for
another broad development phase." Full detail in each area's own document; this is the summary.

- **Owner decisions recorded:** public aircraft rental $185/hour wet (unchanged); public flight
  instructor rate **$70/hour** (down from $75); combined dual rate **$255/hour** (down from $260);
  AGI credential unconfirmed — removed from every public page that claimed Andrew holds it; IPC
  article first-person anecdotes confirmed authentic by the owner (not independently verifiable,
  recorded as owner-confirmed); deployment strategy is **staged** — Project Takeoff released
  first (Stage 1), this initiative second (Stage 2).
- **Pricing**: updated to $185/$70/$255 across every file that states it, including a matching
  narrowly-scoped fix pushed to a new branch (`claude/project-takeoff-pricing-fix`, PR #361) so a
  standalone Stage 1 deployment doesn't publish the now-superseded $75/$260 figures. Full audit
  trail in `CORRECTION_REGISTER.md`'s pricing entries and `PROJECT_TAKEOFF_INTEGRATION.md` §8.2.
- **Correction register dispositions**: every item §11 below listed as "most worth the owner's
  attention" has been resolved, reverified, or given an explicit owner-confirmed disposition —
  see the updated §11 below and `CORRECTION_REGISTER.md` for the complete, current state of every
  finding (historical rows preserved, not rewritten; superseded rows marked as such).
- **Cross-search-engine indexing audit**: new document, `CROSS_SEARCH_ENGINE_INDEXING_AUDIT.md`.
  Traced the owner-reported stale Brave Search listing to an already-fixed legacy draft page (long
  since noindexed and redirected); concluded the remainder is Brave's own re-crawl lag with no
  self-service fix available; Google/Bing status could not be confirmed with this session's tools
  and is documented as an open limitation.
- **Staged Project Takeoff integration**: revalidated (not assumed) — branch ancestry unchanged,
  but the pricing gap above was a real finding this pass surfaced that Release D's analysis didn't
  need to address. Full detail, including Stage 1's standalone deployability and the squash/
  rebase-sensitive Stage 2 prep, in `PROJECT_TAKEOFF_INTEGRATION.md` §8.
- **Documentation reconciliation**: this section, plus addenda added to `RELEASE_NOTES.md`,
  `VALIDATION_REPORT.md`, `CONVERSION_AND_SEO_PLAN.md`, `DEPLOYMENT_AND_ROLLBACK_PLAN.md` (now
  carries a separate Stage 1 plan), and `SEO_STRUCTURED_DATA_AUDIT.md`.
- **Final validation and final remediation report**: tracked separately — see this directory's
  most recent work for current status; not yet complete as of this section being written.

**Authorization boundary unchanged and re-confirmed:** nothing in this remediation pass was merged,
deployed, or written to production. No real customer records, payments, or advertising spend were
created. Passing tests and completed documentation are not authorization to publish — consolidated
owner approval remains the gate.

---

## 1. Executive summary

Across four releases, this initiative corrected factual/regulatory errors, expanded educational
depth, improved conversion clarity, fixed accessibility issues, and validated the result — on the
20 highest-priority public pages (by recalculated Google Search Console performance: 124 clicks /
7,892 impressions / 1.57% blended CTR) plus several additional Release C articles reached through
internal links from that set.

- **Release A** (Technical Integrity): corrected regulatory, procedural, and factual errors across
  10 pages — §61.56/§61.57(d) conflation, a density-altitude formula bug, incorrect approach
  minima, obsolete runway numbering, an airspace-boundary error, and more.
- **Release B** (Educational Value & Conversion): rebuilt the local-funnel acquisition pages
  (homepage, Private Pilot Training, Flight Training Taylor) with transparent cost/timeline
  framing; expanded the ACS Study Guide and Mock Oral Questions into genuinely authoritative
  national-funnel resources; made the Weight & Balance demo actually interactive; reorganized
  Programs into clean available-now/planned groupings; fixed About and Jobs.
- **Release C** (Educational Authority Expansion): deepened 9 more articles across every focus area
  the directive named — instrument training, scenario-based ADM, cost/timeline guidance and
  misconceptions, and Central Texas weather/airspace/airports — each with verified primary-source
  citations, original worked examples, and (for Class C airspace) a new instructional diagram.
  Also executed the two shared-component corrections the owner explicitly authorized.
- **Release D** (Final Integration): established that this branch has no merge conflict with
  Project Takeoff (it's a strict superset of it), audited and fixed SEO/structured-data issues,
  and ran a full final validation pass that caught and fixed two accessibility regressions this
  session's own work had introduced.

**Nothing was merged or deployed. No production database writes were made.** (Public pricing *was*
later changed, under explicit owner authorization — see §0 above; it was unchanged throughout
Release A–D itself, as this sentence originally stated.)

## 2. Page-by-page change register

The complete, per-finding register — every confirmed error, every already-correct verification,
every backlog item, with source citations and implementation status — is in `CORRECTION_REGISTER.md`
(the single largest document in this package). It is organized by page/article, roughly in the
order each was worked. `RELEASE_NOTES.md` gives the condensed, per-release summary if the full
register is more detail than needed for a first pass.

## 3. Technical corrections and authoritative references

Every regulatory or procedural claim added or corrected across all four releases is backed by a
primary source — current eCFR text (via Cornell LII mirror or the eCFR API, since eCFR's own
human-facing pages blocked automated access), the current FAA-S-ACS-6C/8C, current AIM, the
Airplane Flying Handbook (FAA-H-8083-3C), and current aeronautical data. Every source, what it was
used for, the access method (several required a workaround since faa.gov PDFs returned HTTP 403 to
automated fetches), and the date checked is in `FAA_REFERENCE_REGISTER.md`.

Representative examples (full list in `CORRECTION_REGISTER.md`):
- The §61.65(h)/(i)/(j) device-credit rules for instrument training (BATD/AATD/FTD/FFS limits and
  the combined 20-hour cap most pilots don't realize applies).
- The exact FAA-S-ACS-8C Appendix 1 IPC task table and device-eligibility rule (a BATD cannot be
  used for any part of an IPC) — resolved a Release A backlog item left open pending this exact
  verification.
- The Airplane Flying Handbook's actual stabilized-approach criteria and three-cardinal-principles
  go-around sequence, replacing vague qualitative language with the FAA's own specific numbers.
- The §91.215/§91.225 Mode C veil (extends above the Class C shelf to 10,000 ft) and §91.117 speed
  limits for Austin's Class C airspace.

## 4. Conversion improvements

Full reasoning in `CONVERSION_AND_SEO_PLAN.md`. Summary: the national (Apex Advantage digital
products) and local (Austin/Taylor in-aircraft) funnels were kept deliberately separate throughout
— neither release implies the other's availability. Local-funnel pages now lead with transparent
training costs and an explicitly-illustrative budget table rather than no numbers at all. The
Programs page now separates what's bookable today from what's planned, instead of relying on small
per-card badges to carry that distinction.

## 5. Educational content improvements

Nine articles were substantively expanded in Release C, each gaining: a verified primary-source
citation it previously lacked, an original worked example or practical scenario, and (where
applicable) a comparison table or diagram. Full detail in `CORRECTION_REGISTER.md`'s Release C
sections and `RELEASE_NOTES.md`'s Release C summary.

## 6. Accessibility remediation results

Two sitewide corrections were explicitly authorized and executed:
- **PROG-03**: the footer "Checkride Prep" link, retargeted from a section that no longer contains
  checkride-prep content to the new `#available-now` section, across 36 pages.
- **Low-contrast micro-copy**: 87 instances of an under-4.5:1-contrast text color on dark cards,
  across 27 public pages, raised to a passing shade already defined in the site's own design
  tokens — verified via `axe-core` before and after, on every affected page.

The Release D final validation pass then caught **two new** contrast regressions this session's
own Release C content introduced (a diagram caption and a new disclaimer, both reusing an existing
low-contrast convention without checking it) — fixed immediately. Three further pre-existing
instances of that same convention were found on other articles and deliberately left alone,
logged as a separate, out-of-scope finding (see §9 below). Full detail, including what was
deliberately *not* touched and why (the gated member-portal application, `portal-stable.js`), in
`VALIDATION_REPORT.md` §4 and §7.

## 7. Before-and-after screenshots

Representative before/after comparisons for the most visually significant changes were captured by
checking out each file's pre-session version into an isolated directory and rendering both side by
side:

- **Programs page**: the "Available Right Now" section reorganization (available-now offerings
  consolidated and moved first, vs. the prior interleaved available-now/planned structure).
- **Austin Class C airspace guide**: the new instructional cross-section diagram (vs. prose-only
  before).

These, plus representative screenshots from each phase's own QA process (documented inline in
`VALIDATION_REPORT.md`), were sent directly to the owner alongside this package.

## 8. SEO improvements

Full detail in `SEO_STRUCTURED_DATA_AUDIT.md`. Summary: fixed stale `sitemap.xml` lastmod dates (20
pages) and 13 meta descriptions that ran past the point Google typically truncates search
snippets. Verified — with no changes needed — that canonical URLs, JSON-LD structured data,
indexability, and `robots.txt` were all already correct across every materially-revised page.
Flagged (not implemented) a `JobPosting` schema opportunity for `jobs.html` that would require a
`datePosted` field this session has no way to verify without fabricating it.

## 9. Project Takeoff integration and recommended merge sequence

Full detail in `PROJECT_TAKEOFF_INTEGRATION.md`. The original key finding: `git merge-base`
confirms this branch is a strict linear superset of both `main` and `claude/project-takeoff` —
neither has moved since this branch forked, so there is no divergence to reconcile and no merge
conflict possible between the two initiatives. This was re-verified fresh, not assumed, as of
2026-12-05 (§0 above), and still holds.

**The deployment sequence is no longer an open choice** — the owner has decided: **staged**,
Project Takeoff first (Stage 1), this initiative second (Stage 2). Stage 1's release candidate is
PR #361 (`claude/project-takeoff-pricing-fix` → `main`), which also closes the pricing-consistency
gap this pass found (Project Takeoff's own branch still stated the superseded $185/$75/$260
figures). `PROJECT_TAKEOFF_INTEGRATION.md` §8 covers Stage 1's standalone deployability, its
migration/Edge-Function/rollback profile, and what to re-check on PR #360 once Stage 1 actually
merges.

## 10. Regression and validation results

Full detail in `VALIDATION_REPORT.md`. Summary: 1,538/1,538 automated tests passing across 52
files (up from the 1,525/51 Release A baseline); production build clean; lint shows only
pre-existing warnings, none in any file this branch touched; the 8 lead-capture/attribution/
checkout/auth test files specifically re-run (122/122, against mocked/isolated clients — no real
customer records or payments); 57 internal links checked, zero broken; a full desktop+mobile
Playwright sweep (40 page loads) with zero console/page errors; a fresh accessibility scan on
every materially-revised page.

## 11. Outstanding owner decisions (as of Release D — see §0 for current status)

This section is preserved as originally written at the end of Release D. **Every item listed below
has since been resolved, reverified, or given an explicit owner-confirmed disposition** during the
Final Owner Remediation Directive v1.0 pass — see `CORRECTION_REGISTER.md` for the current,
authoritative state of each:

- ~~**PROG-05**: `programs.html`'s FAQ still describes "Checkride prep sessions" as a fixed
  "60–90 minutes"...~~ **Resolved.** Rewritten to describe the actual product (hourly-billed
  Private Instruction time), matching the "Checkride Prep Session" card's own copy exactly.
- ~~**A11Y-02 / A11Y-04**: ... Recommend a separate, dedicated accessibility pass...~~
  **Reconfirmed deferred**, per the owner's explicit instruction to defer these and preserve
  existing fixes. Not resolved in this pass by design — still awaiting a separate, dedicated
  accessibility initiative.
- ~~**`jobs.html` JobPosting schema**: would need a real `datePosted`...~~ **Reconfirmed deferred**
  — still no real `datePosted` available; nothing fabricated.
- ~~**PPT-02/04/05**: three regulatory sub-requirements... would extend the requirements stat
  grid — a layout change, so flagged for approval...~~ **Resolved** — owner approval granted; the
  stat grid was expanded from 6 to 10 items (adding PPT-02, PPT-03, PPT-04, PPT-05's content).
- ~~**`fleet.html`**: a pre-existing aircraft-model inconsistency noted in Release A but not
  resolved...~~ **Resolved** — direct inspection found the current file fully
  internally consistent (N3939K, 1967 Piper PA-28-140, Taylor Municipal), no N64W or conflicting
  tail number anywhere on the site. The underlying inconsistency this flag described is no longer
  present in the file (most likely fixed by an intervening commit before the flag was last carried
  forward — the same register-drift pattern caught earlier for PROG-03/PROG-13).
- ~~**IPC-09/10**: two tone/framing passages the author (Andrew) should confirm reflect his
  intended meaning...~~ **Resolved** — owner directive; both passages softened to acknowledge
  aircraft/avionics variation while preserving the author's point and voice.

No new "most worth the owner's attention" list is substituted here, since every item that
generated one has a recorded disposition now; the full current backlog (deliberately deferred
items, not blockers) is in `CORRECTION_REGISTER.md`.

## 12. Production deployment and rollback plan

See `DEPLOYMENT_AND_ROLLBACK_PLAN.md`. Summary: this is a pure content/static-site release with no
database migrations, no Edge Function changes, and no application-code changes outside
`portal/test/` — a narrow risk surface with a correspondingly simple rollback (Cloudflare Pages
deployment re-promotion, or a plain git revert).

## 13. Final pull request

**Update: created.** [PR #360](https://github.com/andrewserrazina/apexaviation/pull/360),
"Content Quality & Organic Growth: Release A–D (review only, do not merge)," draft, open, head
`claude/content-quality-organic-growth` → base `main`. A second draft PR,
[#361](https://github.com/andrewserrazina/apexaviation/pull/361), carries the Stage 1 release
candidate (Project Takeoff + the pricing fix described in §0). Per the directive, **consolidated
owner approval remains mandatory before any merge, deploy, or publish** — neither PR's existence,
nor its passing checks, is that approval.

---

## Documentation index (all in this directory)

| Document | Contents |
|---|---|
| `CURRENT_STATE_AUDIT.md` | Recalculated GSC baseline, scope, prior-sprint findings |
| `CORRECTION_REGISTER.md` | The complete per-finding register, Release A–D |
| `FAA_REFERENCE_REGISTER.md` | Every authoritative source used, access method, date checked |
| `CONVERSION_AND_SEO_PLAN.md` | Funnel strategy and per-page conversion/SEO reasoning |
| `SEO_STRUCTURED_DATA_AUDIT.md` | Release D SEO/structured-data/sitemap audit |
| `CROSS_SEARCH_ENGINE_INDEXING_AUDIT.md` | Final remediation pass: Brave/Bing/Google indexing status audit |
| `PROJECT_TAKEOFF_INTEGRATION.md` | Branch ancestry, overlap analysis, staged Stage 1/Stage 2 integration plan |
| `VALIDATION_REPORT.md` | Test/build/lint/accessibility/link validation results, Release A–D |
| `RELEASE_NOTES.md` | Per-release change summary |
| `DEPLOYMENT_AND_ROLLBACK_PLAN.md` | Production deployment and rollback plan (Stage 1 + Stage 2) |
| `FINAL_REMEDIATION_REPORT.md` | **The 14-point final closeout deliverable — start here for current status** |
| `FINAL_REVIEW_PACKAGE.md` | This document (the original Release A–D package, now with §0's addendum) |
