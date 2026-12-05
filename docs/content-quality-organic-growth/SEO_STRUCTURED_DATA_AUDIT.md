# SEO & Structured Data Audit

Release D §4 ask: accurate titles/meta descriptions, canonical URLs, heading hierarchy, internal
links, structured data, authorship/review info, sitemap inclusion, and indexability on every
materially revised page. Covers all 19 pages touched in Release A, B, and C.

## 1. Sitemap inclusion & freshness — fixed

All 19 materially-revised pages were already present in `sitemap.xml` (one entry each, no
duplicates). Their `lastmod` dates, however, predated this session's edits by anywhere from a few
weeks to nearly four months — stale relative to the JSON-LD `dateModified` values this session set
on each page. **Fixed**: updated all 20 `lastmod` entries (19 content pages plus the homepage) to
`2026-12-05`, matching each page's own `dateModified`. Verified the resulting XML still parses
correctly (`xml.etree.ElementTree`) and that exactly the intended 20 `<url>` blocks changed (`git
diff --stat` shows 20 insertions/20 deletions, nothing else touched).

## 2. Meta description length — fixed

A length audit (Google typically truncates display snippets somewhere around 155–160 characters)
found 13 of the 19 pages' meta descriptions ran from 162 up to 295 characters — several written
during this session's own Release C work, where the specificity that makes the description
genuinely informative also made it run long. **Fixed**: rewrote all 13 to fit within roughly
150–160 characters while preserving the specific claim that made each one worth writing (e.g. the
simulator-hours page's description still names the 20-hour combined cap; the go-around page's still
names the 3-degree glide path and 500 ft AGL figures) rather than generic filler. Two pages
(`jobs.html` at 161, `blog-general-aviation-airports-austin-texas.html` at 164) remained marginally
over and were left as-is — negligibly over, not newly introduced this session, and not worth a
forced rewrite that risks cutting real content for a few characters.

## 3. Canonical URLs — verified correct, no changes needed

Every one of the 19 pages' `<link rel="canonical">` tags points to its own correct, extensionless,
HTTPS, apex-domain URL — no cross-page canonical pointing, no `.html` suffixes, no protocol or
domain mismatches. Confirmed via direct extraction and comparison against each file's own expected
URL.

## 4. Structured data (JSON-LD) — verified valid, no changes needed

Every JSON-LD block on every one of the 19 pages parses as valid JSON (checked programmatically,
zero parse errors). All use `Article` or `FAQPage` schema types consistent with their content; all
`Article`-typed blocks carry a consistent `author` (`Andrew Serrazina`) and `publisher` (`Apex
Aviation`) — satisfying the directive's "authorship and review information" ask, to the extent this
static site's existing schema conventions support it (there's no separate "reviewedBy"/editorial
field in the existing convention, and introducing one now would be a schema-design decision for the
owner, not a content fix — flagged below as a Release-D-adjacent owner decision rather than
unilaterally invented).

One gap, deliberately not filled: `jobs.html` carries no `JobPosting` structured data for its one
real open position (Ground Instructor). Google's own guidelines for `JobPosting` require fields this
session cannot verify without fabricating them (`datePosted`, in particular) and explicitly warn
against marking up a non-live posting — which would wrongly apply to the page's second, "Not Yet
Hiring" card if done carelessly. Per the directive's explicit "do not fabricate structured-data
properties" instruction, this was left alone rather than guessed at. **Owner decision**: if
`JobPosting` schema is wanted, it needs a real `datePosted` for the one genuinely open position,
supplied by the owner, and must exclude the "Not Yet Hiring" card entirely.

**Update (Final Owner Remediation Directive v1.0 §3):** reconfirmed this deferral during the later
remediation pass — same reasoning, no `datePosted` has become available, nothing was fabricated or
added. See `CORRECTION_REGISTER.md`'s "JOBPOSTING-01 (reverified)" entry.

## 5. Heading hierarchy — pre-existing issue found, out of scope for this pass

An automated `axe-core` scan (already run for the accessibility pass — see
`VALIDATION_REPORT.md`) flags a `heading-order` violation (an `h4` skipping a level) identically on
every page of the site, including all 19 pages here. Confirmed via diff that this traces to the
shared sitewide footer component ("Training" / "Company" / "Contact" column headings), present
before this branch existed and untouched by any Release A/B/C edit. Not re-litigated here; already
logged as a sitewide, pre-existing finding, consistent with `VALIDATION_REPORT.md`'s disposition.

## 6. Internal linking — verified, with one small addition

Spot-checked that each materially-expanded article's "Continue learning" related-resources block
and in-body cross-links resolve to real, current pages (no dead links introduced). One new
cross-link was added as part of Release C.8: `blog-how-long-does-it-take-to-get-a-private-pilot-
license-in-austin-texas.html`'s cost section now links directly to `private-pilot-training#budget`
(a new anchor `id="budget"` added to that section) instead of just mentioning cost generically — a
genuine new internal link, not just an audit finding.

No broader sitewide internal-linking restructuring (e.g., adding links from unrelated pages into
each newly-expanded article) was attempted in this pass — that would be a larger, separate
information-architecture exercise, not a per-page SEO correctness check.

## 7. Indexability — verified, no changes needed

`robots.txt` allows all crawlers unconditionally (`User-agent: *` / `Allow: /`) and was not touched.
None of the 19 pages carry a `noindex` meta tag or header (checked directly). No AI-crawler-specific
permissions exist on this site to begin with, and none were added, removed, or altered, per the
directive's explicit "do not... alter AI crawler permissions without authorization."

**Update (Final Owner Remediation Directive v1.0 §4):** this section only ever covered whether
pages *can* be indexed (robots.txt/noindex), not whether Google/Bing/Brave have actually indexed
them with current content. A dedicated pass on that broader question — including the specific
stale Brave Search snapshot the owner reported — is in
`CROSS_SEARCH_ENGINE_INDEXING_AUDIT.md`. Short version: the stale snapshot traces to an
already-noindexed, already-redirected legacy draft page, not a live crawlability defect; Google's
and Bing's actual indexing status could not be confirmed with this session's tools and is
documented there as an open limitation, not inferred.

## Summary of changes made in this pass

- `site/sitemap.xml`: 20 `lastmod` dates updated to `2026-12-05` (homepage + 19 content pages).
- 13 pages: meta description (and in some cases matching `og:description`) shortened to avoid
  search-result truncation, without losing the specific claim each one exists to surface.
- `site/private-pilot-training.html`: added `id="budget"` to the training-budget section (enables
  the new cross-link from the timeline article; no visible content changed).

No canonical URLs, structured data, robots.txt, or heading markup were changed — all were verified
already correct or are pre-existing/out-of-scope findings, documented above rather than altered
without a clear fix.
