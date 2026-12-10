# Alternate-Host Duplicate-Indexing Investigation

Prepared 2026-12-10 per SEO02 §E. **Investigation only — no Cloudflare configuration was changed.**

## Hosts inspected

| Host | What it is | Status | Canonical tag | robots.txt |
|---|---|---|---|---|
| `apexaviationtx.com` | Production custom domain (Cloudflare Pages project `apexaviation`) | Live, correct | Self-referencing on every page | `Allow: /`, links sitemap |
| `apexaviation.pages.dev` | Same Pages project's default `*.pages.dev` hostname | [LIVE] 200, unauthenticated, identical content | Points to `apexaviationtx.com` (correct) | `Allow: /` (no noindex) |
| `apexadvantage.pages.dev` | A **different** Pages project (the Apex Advantage web app) | [LIVE] 200, unauthenticated | **None present** | Not checked (separate app, likely SPA default) |
| Branch preview hosts (e.g. `claude-rec01-taylor-flight-i.apexaviation.pages.dev`) | Per-branch previews Cloudflare creates automatically for every push | Ephemeral, same project | Inherits whatever the branch's HTML says (self-referencing to production in every case checked) | Inherits project `_redirects`/`robots.txt` if present |
| Custom application domains (e.g. the Supabase-backed portal) | Separate services, not Pages-hosted duplicates of marketing content | Not in scope — different content, not a duplicate-indexing risk | N/A | N/A |

This re-verifies and extends the open finding in `docs/content-quality-organic-growth/CROSS_SEARCH_ENGINE_INDEXING_AUDIT.md` §5 (still unresolved as of this audit).

## Why the canonical tag alone is not full protection

A correct `<link rel="canonical">` is a *strong hint*, not a guarantee. Google generally — but not always — consolidates an exact duplicate onto the canonical URL. In the interim the duplicate page can still be crawled, indexed, and surfaced (the stale-title Brave Search result already observed is one such case). `apexadvantage.pages.dev` is worse: it has no canonical tag at all, so it has no de-duplication signal whatsoever.

## Recommended mitigation (hostname-specific, not blanket)

Apply a mitigation **scoped to the `*.pages.dev` hostname only**, never to the production domain:

1. **Preferred: Cloudflare Access (or equivalent) in front of each `*.pages.dev` hostname**, leaving the custom domain (`apexaviationtx.com`) untouched. This removes the duplicate from crawlability entirely rather than just hinting at it, and is the only option that also protects a preview host carrying not-yet-released content (see caveat below).
2. **Alternative: an `X-Robots-Tag: noindex` response header, applied only when the request's `Host` matches `*.pages.dev`** (Cloudflare Pages supports per-deployment response headers / a `_headers` file keyed by path, not by hostname directly — this would need either a Worker in front of the `pages.dev` host or Cloudflare's "Custom Pages" hostname-matching rules; confirm the exact mechanism with whoever manages the Cloudflare account before implementing). This stops indexing but still allows the content to be fetched by anyone with the URL.

## Expected behavior after either change

- `apexaviationtx.com` is completely unaffected — no change to its headers, canonical tags, or crawlability.
- `apexaviation.pages.dev` and `apexadvantage.pages.dev` stop being indexable (noindex) or stop being reachable at all (Access).
- Branch preview hosts, which share the same `*.pages.dev` parent domain, inherit the same protection automatically if the mitigation is applied at the domain-suffix level — this is a feature, not a side effect, since preview branches are exactly where **unreleased** content is most likely to leak (see caveat).

## Deployment configuration requirements

- Confirmed via this session's tooling: Cloudflare Pages' redirect/header mechanism (`_redirects`, `_headers` files in `site/`) is host-agnostic by default — it applies to whichever hostname serves that deployment, `pages.dev` included. A hostname-conditional rule needs either a Cloudflare Worker route scoped to `*.pages.dev`, or Cloudflare Access policies (configured in the dashboard, not in this repository).
- No changes to DNS, the `apex-advantage` or `apexaviation` Pages project settings, or `wrangler`/Workers config were made or are proposed as code in this PR — this is a dashboard-side change for whoever administers the Cloudflare account.

## Authentication implications

- Cloudflare Access would require anyone opening a `*.pages.dev` link (including this session's own future branch-preview links used for PR QA) to authenticate — coordinate with whoever reviews future PR previews before enabling this, or scope the Access policy to exclude the reviewing team.
- A `noindex` header requires no authentication and has no workflow impact, but — per this task's own instruction — **`noindex` must not be treated as protection for confidential or unreleased assets**. It only asks well-behaved crawlers not to index the page; it does not prevent a direct link from being opened, shared, or scraped by a non-compliant bot. If a branch preview ever carries genuinely confidential content, Access (or not deploying a public preview at all) is the only real protection — not `noindex`.

## Rollback procedure

- **Access**: remove or disable the Access application/policy in the Cloudflare dashboard. Takes effect immediately; no deployment needed.
- **Header-based noindex**: remove the Worker route or header rule. Existing search-engine index entries for the `pages.dev` host (if any formed in the interim) will drop out on next recrawl, not instantly.
- Neither approach touches the production domain, so neither has a rollback path that risks production availability.

## Not done in this pass

No Cloudflare configuration, DNS, Access policy, or Worker route was created, changed, or removed. This document is a recommendation for the account owner to execute outside this repository.
