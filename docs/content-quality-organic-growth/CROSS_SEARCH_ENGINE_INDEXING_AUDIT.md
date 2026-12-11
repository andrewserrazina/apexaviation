# Cross-Search-Engine Indexing Audit

**Prepared:** 2026-12-05, per the Final Owner Remediation Directive v1.0, §4.

**Scope:** Read-only investigation of why Apex Aviation shows up in Brave Search with an
obsolete "Announcement Coming July 6" title and a "simulator-first" waitlist description, and a
broader check of server metadata, canonical consistency, legacy titles/descriptions,
Organization/WebSite structured data, site-name consistency, sitemap accuracy, robots
directives, CDN caching, and current Google/Bing/Brave indexing status.

**Authorization boundary observed:** Every check below reads public, already-live data (the
production site's own files, its public HTTP responses, and public search-engine results pages).
Nothing was submitted to any search engine, no crawler permission (`robots.txt`, `noindex`,
canonical tags) was modified, and no production file was changed as part of this audit. Where a
check could not be completed with the tools available in this session, that limitation is stated
explicitly rather than inferred as a pass or a fail.

**Tooling available:** This session has no Google Search Console, Bing Webmaster Tools, or Brave
Search API connector. All findings below come from (a) direct inspection of the files in this
repository and the branch's intended production content, (b) direct HTTP requests to the live
production domain (`curl`), and (c) fetching public search-results pages via the session's web-fetch
tool. Where a search engine's results page could not be read (blocked, JS-rendered, or returned an
error page), that is reported as a tooling limitation, not as evidence the site is or isn't indexed
there.

---

## 1. The reported symptom: Brave Search shows a stale title/description

**Confirmed.** Fetching `https://search.brave.com/search?q=apexaviationtx.com` and
`https://search.brave.com/search?q=Apex+Aviation+Austin+flight+training` on 2026-12-05 both
returned a root-page (`apexaviationtx.com/`) result with:

- **Title shown by Brave:** "Announcement Coming July 6 | Apex Aviation — Austin, TX"
- **Description shown by Brave:** "Apex Aviation is making a major announcement on July 6,
  2026. Join the founding member waitlist and be the first to know — simulator-first flight
  training opening in Austin…"

Several other Brave results for the domain (About, Service Areas, the Class C guide, the airports
guide) also carry snippets dated around "June 30, 2026," and the Service Areas snippet describes
Taylor Municipal Airport as "near Hutto" — an older framing than the site's current, more precise
copy. This confirms Brave's index is working from a crawl snapshot several months old across
multiple pages, not just the homepage.

### Root cause

This is **not** a live content or configuration defect. The stale title/description does not come
from any page currently served at `https://apexaviationtx.com/`:

- The live production homepage (verified by direct fetch, 2026-12-05) has `<title>Apex Aviation |
  Pilot Training &amp; Apex Advantage in Austin, TX</title>`, a current meta description, and a
  current Open Graph title — none of which mention "July 6" or "simulator-first."
- The actual "Announcement Coming July 6" content lives in `site/coming-soon.html` — an earlier,
  unfinished pre-launch draft. It is **not linked from any current page**, **not listed in
  `sitemap.xml`**, and already carries its own `<meta name="robots" content="noindex">`, a
  `<link rel="canonical" href="https://apexaviationtx.com/">`, and an immediate
  `<meta http-equiv="refresh" content="0; url=/">` redirect to the real homepage. A code comment
  in that file (added in an earlier pass of this same initiative, commit `8108bc8`) explicitly
  anticipated this exact situation: "Not deleted outright since this may be indexed/linked
  externally; redirected instead so nothing 404s." The same noindex+canonical+redirect pattern is
  applied consistently across every other retired stub page on the site (`landing.html`,
  `404.html`, `checkride-prep-download.html`, `free-checkride-guide.html`, and others — 16 files
  total carry `noindex` sitewide, all deliberately).
- CDN caching does not explain the lag either: a direct `curl -I` of the live homepage returns
  `cache-control: public, max-age=0, must-revalidate` and `cf-cache-status: DYNAMIC` — Cloudflare
  is not serving a cached/stale copy of the page at the edge. Every crawler request gets the
  current content.

**Conclusion:** The correct technical fix (noindex + canonical + redirect on the old draft page)
was already implemented before this directive, and the live site has not served the stale content
for some time. What remains is purely **Brave's own re-crawl lag** — its index has not yet
revisited the domain since that fix went live, and some of its cached snippets for other pages are
similarly a few months old. This session has no mechanism to force Brave to re-crawl (no Brave
Search Console / IndexNow-style submission tool is connected), so per the directive's explicit
instruction, this is documented as a disclosed limitation rather than a claim that reindexing has
occurred or will occur on any particular timeline. See the checklist in §8 for the owner-side
action once this is deployed.

---

## 2. Raw server metadata (production, live — read-only)

Fetched directly via `curl` and the session's web-fetch tool on 2026-12-05:

| Item | Finding |
|---|---|
| Homepage `<title>` | "Apex Aviation \| Pilot Training & Apex Advantage in Austin, TX" — matches this branch's `site/index.html` exactly |
| Homepage canonical | `https://apexaviationtx.com/` |
| `robots.txt` | Present, 2,748 bytes. Generic crawlers (search engines) explicitly allowed (`Allow: /`); a named list of AI-training crawlers (GPTBot, Google-Extended, Bytespider, CCBot, ClaudeBot, etc.) explicitly disallowed; a `Content-Signal` directive (`search=yes,ai-train=no,use=reference`); `Sitemap:` line present and correct. This matches the current repository's `site/robots.txt` — **no discrepancy between what's deployed and what's in this branch.** |
| `sitemap.xml` | A single `<urlset>`, 57 URLs, each with `<lastmod>`, `<changefreq>`, `<priority>`. `lastmod` values range from 2026-08-11 to 2026-11-30 — i.e., the sitemap itself is current and well-maintained, consistent with ongoing edits. All 57 URLs use clean paths (no `.html` extension), matching the canonical-URL convention used sitewide. |
| HTTP caching | `cache-control: public, max-age=0, must-revalidate`; `cf-cache-status: DYNAMIC`. No aggressive edge caching that would explain index staleness. |
| Server | Cloudflare (`server: cloudflare`), HTTP/2, `alt-svc: h3`. |

---

## 3. Canonical consistency

Spot-checked `programs.html`, `pricing.html`, `fleet.html`, `about.html`,
`private-pilot-training.html`, and `checkride-prep.html` against the production domain pattern: every
page's `<link rel="canonical">` points to `https://apexaviationtx.com/<clean-path>` with no `.html`
extension, no `www.` prefix, and no trailing slash inconsistency. This matches the sitemap's URL
format exactly. No canonical mismatches found in this sample.

---

## 4. Organization / WebSite structured data and site-name consistency

- `index.html`'s JSON-LD declares `"@type": "EducationalOrganization"`, `"name": "Apex Aviation"`,
  `"url": "https://apexaviationtx.com"`, a `PostalAddress` (Austin, TX, US — no street address,
  consistent with the pre-launch status), and an `areaServed` of Austin/Texas.
- `og:site_name` is set to `"Apex Aviation"` identically across every page sampled (`index.html`,
  `programs.html`, `pricing.html`, `fleet.html`, `about.html`, `private-pilot-training.html`,
  `checkride-prep.html`).
- No separate `WebSite` schema type (the kind that can enable a Google sitelinks search box) is
  present anywhere on the site. This is not an error — it's optional — but is noted as a
  **possible future enhancement**, not a defect, and is out of scope for this remediation pass
  since the directive did not flag it as a correction-register item.
- No instance of a different site name (e.g., "Apex Advantage" used as the org name instead of
  "Apex Aviation," or "Apex Aviation TX") was found standing in for the organization name anywhere
  sampled. "Apex Advantage" is used consistently and correctly as the name of the training
  **platform/product**, not as the business's own name.

---

## 5. A second indexable host: `apexaviation.pages.dev`

A Google/web search surfaced `https://apexaviation.pages.dev/` as a separate, independently
fetchable URL carrying what is effectively identical content to the production homepage (same
founder bio, same pricing, same "Train Beyond the Checkride" copy; the only difference found was
the footer's email-link formatting). Direct inspection confirms this is **the same Cloudflare
Pages deployment**, not a different business or a stale fork: its `robots.txt` is byte-identical
to production's and its `Sitemap:` line points at `apexaviationtx.com/sitemap.xml`. This is normal,
default Cloudflare Pages behavior — every Pages project is reachable at both its custom domain and
its auto-generated `<project>.pages.dev` subdomain unless the owner explicitly disables that.

This is not presently a severe problem: the production homepage's own `<link rel="canonical"
href="https://apexaviationtx.com/">` already gives crawlers the correct consolidation signal
regardless of which hostname they fetched. However, relying on canonical tags alone to deduplicate
an entire second live hostname is the weaker of the two standard patterns (versus an HTTP redirect
or a `noindex` on the `.pages.dev` host itself), and it does spend some amount of each search
engine's crawl budget on a hostname that will never be the preferred result. **Recommendation
only, not implemented in this pass** (a Cloudflare Pages dashboard setting, not a content
change, and outside this directive's authorized scope of narrowly-scoped content commits): the
owner may want to ask whoever manages the Cloudflare Pages project to either disable the
`.pages.dev` fallback for this project or add a redirect/`noindex` there specifically.

---

## 6. Current Google / Bing / Brave indexing status

| Engine | What was checked | Result |
|---|---|---|
| **Brave** | `search.brave.com` results pages for `apexaviationtx.com` and a branded query | **Indexed, but stale** — see §1. Confirmed directly. |
| **Bing** | `bing.com/search?q=site:apexaviationtx.com` and a branded query | **Could not confirm either way.** Bing's `site:` operator appears to have been ignored by the fetch (results returned were generic, unrelated pages), and the branded query likewise returned no `apexaviationtx.com` result in the fetched content. This is reported as a **tooling limitation** — this session's web-fetch cannot reliably execute Bing's JS-rendered results or its `site:` operator — not as evidence the domain is unindexed on Bing. |
| **Google** | `google.com/search?q=site:apexaviationtx.com` | **Blocked.** Google returned an automated-traffic interstitial ("If you're having trouble accessing Google Search…") instead of results. **No conclusion possible** from this session about Google's indexing status. |
| **General web search (this session's own search tool)** | `site:apexaviationtx.com` and a branded query | Returned **zero results from the apexaviationtx.com domain itself** across both queries — every result was an unrelated business also named "Apex Aviation" (a Nevada repair station, Apex Aero Center in Terrell TX, Apex Helicopters, etc.). This is a real, documented finding, not a tooling failure (the tool returned normal results, just none from this domain) — worth the owner's attention as a separate, non-Brave-specific finding: whatever general index backs this session's search tool does not currently appear to have apexaviationtx.com indexed at all, or it is being heavily outranked by unrelated same-name businesses. |

**Documented limitation, stated plainly per the directive's instruction:** this audit cannot
produce a confirmed Google or Bing indexing status with the tools available in this session. A
connected Google Search Console / Bing Webmaster Tools account (neither of which is connected to
this session) would give a direct, authoritative answer and should be the first thing checked
post-deployment — see the checklist below.

---

## 7. What this audit did **not** do (explicitly, per authorization boundary)

- Did not modify `robots.txt`, any `noindex` tag, or any canonical tag.
- Did not submit the site or any URL to Brave, Bing, or Google for reindexing (no connected tool
  can do this from this session regardless).
- Did not claim or imply that any engine's index has since updated — the Brave snapshot described
  in §1 is dated to this audit's own fetch time (2026-12-05) and could change at any point outside
  this session's visibility.
- Did not treat the Bing/Google tooling limitations in §6 as a negative finding — they are reported
  as unknowns.

---

## 8. Post-deployment indexing checklist (for the owner, once Stage 1/Stage 2 are live)

1. **Connect Google Search Console and Bing Webmaster Tools** to `apexaviationtx.com` if not
   already done (this session has no evidence either is currently connected) — this is the only
   reliable way to see Google's and Bing's actual indexing status and to request expedited
   recrawls of specific URLs.
2. **Submit the updated sitemap** (`https://apexaviationtx.com/sitemap.xml`) in both consoles after
   deployment, and use each console's "request indexing" / URL inspection tool on the homepage
   specifically, to accelerate recrawl of the corrected title/description.
3. **Brave Search has no equivalent self-service reindexing request** available to this session.
   Brave's index is understood to draw partly from Bing's index and its own crawler; improving
   Bing's freshness (step 2) may indirectly help Brave's snapshot update sooner, but this is not
   guaranteed and should not be represented to the owner as a fix.
4. **Re-run this audit's Brave/Bing/Google checks** (same queries as §1/§6) a few weeks after
   deployment to see whether the stale snapshot has cleared, and update this document with the
   result rather than assuming success.
5. **Consider the `.pages.dev` duplicate-host item in §5** with whoever manages the Cloudflare
   Pages project — low priority, since the canonical tag already mitigates it, but worth closing
   out for crawl-budget hygiene.
6. **Do not delete `coming-soon.html` or any other `noindex`-redirect stub page** — they exist
   specifically to keep old external links/indexed URLs from 404ing while steering both users and
   crawlers to the correct current page. Deleting them would reintroduce exactly the problem this
   audit investigated.
