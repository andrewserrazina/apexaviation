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

## Recommended mitigation — two different hosts need two different mechanisms

This revision corrects the original recommendation after checking Cloudflare's own documentation directly (`developers.cloudflare.com/pages/configuration/preview-deployments/`, `.../cloudflare-one/access-controls/policies/app-paths/`, `.../pages/configuration/headers/`). The two host categories in the table above do **not** share one fix:

1. **`apexaviation.pages.dev` / `apexadvantage.pages.dev`** (the default production-branch alias of each Pages project — the actual verified duplicate-indexing problem): Cloudflare Pages' built-in preview-protection toggle (Settings → General → "Enable access policy") **explicitly does not cover this host** — Cloudflare's own docs state it protects only the randomly-generated preview-deployment URLs, not the project's bare `<project>.pages.dev` domain or a custom domain. For this specific host, the documented mechanism is a **hostname-scoped `_headers` rule** (e.g. `https://apexaviation.pages.dev/*` → `X-Robots-Tag: noindex`), which Cloudflare's `_headers` docs confirm applies only to the matching hostname — a custom domain serving the same deployment does not receive it. This needs no Worker and no Access; it is a `_headers` file addition, still a deployment-affecting change this task does not authorize.
2. **Branch preview hosts** (e.g. `claude-rec01-taylor-flight-i.apexaviation.pages.dev`): the built-in "Enable access policy" toggle in Pages project settings **is** the documented, no-Worker mechanism here — a single dashboard checkbox gates every randomly-generated and branch-alias preview URL behind Cloudflare Access. This is the correct tool for this host category specifically, not for category 1.

**Correction to the prior version of this document**: it previously suggested a single wildcard Access application (`*.<project>.pages.dev`) could cover both categories, and treated a Worker as the only path to a hostname-scoped header rule. Neither holds up against the docs: Cloudflare Access applications must target a hostname in an active zone in the account, and `pages.dev` is not in this account's zone, so a custom wildcard Access app for `*.pages.dev` is not a supported route — only the built-in Pages toggle is. And `_headers` turns out to already support hostname-scoped rules natively, no Worker required.

## Expected behavior after either change

- `apexaviationtx.com` is completely unaffected by either mechanism — no change to its headers, canonical tags, or crawlability.
- A `_headers` noindex rule scoped to `apexaviation.pages.dev`/`apexadvantage.pages.dev` stops those two specific hosts from being indexed, without requiring authentication to view them.
- The Pages "Enable access policy" toggle gates every preview-deployment URL (including branch previews) behind Cloudflare Access login — per Cloudflare's docs, this does **not** extend to the bare `<project>.pages.dev` host, so it does not substitute for the `_headers` fix in item 1.

## Deployment configuration requirements

- The `_headers` rule is a file added to `site/` (`site/_headers`), deployed the same way as any other site file — no DNS, Worker, or dashboard change. No such file was added in this PR; this is a recommendation only.
- The "Enable access policy" toggle is a dashboard-only setting (Workers & Pages → project → Settings → General) with no corresponding file in this repository.
- No changes to DNS, Pages project settings, or Workers/`wrangler` config were made or are proposed as code in this PR.

## Authentication implications

- The Pages access-policy toggle requires anyone opening a preview-deployment link (including this session's own future branch-preview links used for PR QA) to authenticate via Cloudflare Access — coordinate with whoever reviews future PR previews before enabling it.
- A `_headers` noindex rule requires no authentication and has no workflow impact, but — per this task's own instruction — **`noindex` must not be treated as protection for confidential or unreleased assets**. It only asks well-behaved crawlers not to index the page; it does not prevent a direct link from being opened, shared, or scraped by a non-compliant bot. If a branch preview ever carries genuinely confidential content, the Access toggle (or not deploying a public preview at all) is the only real protection — not `noindex`.

## Rollback procedure

- **Pages access-policy toggle**: disable it in the Cloudflare dashboard. Takes effect immediately; no deployment needed.
- **`_headers` noindex rule**: removing the rule (rolling back) only **permits** the host to be indexed again going forward — it does not itself remove, and has no effect on, any page that was already indexed while the rule was active. The reverse direction is also not instant: adding the rule tells crawlers not to index the page going forward, but it does not retroactively remove an already-indexed URL from a search engine's results — that still requires the engine to recrawl and observe the new header (days to weeks), or a manual removal request through that engine's own webmaster tools (e.g. Google Search Console) for an immediate effect.
- Neither mechanism touches the production domain, so neither rollback path risks production availability.

## Lab data only

Any Lighthouse figures cited elsewhere in this PR (e.g. the careers-page LCP fix) are synthetic lab measurements from a single run against the preview deployment, not real-user Core Web Vitals. This repository has no Chrome UX Report or Search Console field-data access in this session; no real-user measurement is claimed or available here.

## Not done in this pass

No Cloudflare configuration, DNS, Access policy, or Worker route was created, changed, or removed. This document is a recommendation for the account owner to execute outside this repository.
