# Production Deployment & Rollback Plan

For Release A–D of the Content Quality & Organic Growth Initiative. This is a plan for the
owner's consolidated technical review to approve or amend — **nothing in this document authorizes
a merge or deploy on its own.**

## What this release actually is

This is a content, documentation, and static-site branch: HTML/CSS/JS edits to public marketing
and content pages, plus one shared JS module (`site/wb-calc-core.js`) and its test coverage. It
contains **no database migrations, no Edge Function changes, no pricing changes, and no changes to
any `.jsx`/`.ts` application code** outside `portal/test/` (confirmed via `git diff --name-only`
against the pre-session baseline). This significantly narrows the actual production risk surface
compared to a typical feature release.

## Pre-deploy checklist (for whoever executes the merge)

1. Confirm the owner's consolidated technical review (this directive's explicit gate) has
   actually happened and been recorded — this plan is not a substitute for it.
2. Re-run `npm run build` and `npm test` (`portal/`) one final time at the actual merge commit,
   not just at this branch's current tip, in case anything shifts during merge conflict
   resolution (none is currently expected — see `PROJECT_TAKEOFF_INTEGRATION.md`).
3. Spot-check that `site/sitemap.xml`'s `lastmod` dates and each page's own JSON-LD `dateModified`
   still agree if the merge/deploy happens on a date materially later than 2026-12-05 — consider
   bumping both to the actual deploy date rather than leaving the authoring date.
4. Confirm no `.env`, Supabase credentials, or other secrets are present in the diff (standard
   hygiene check, not specific to this branch — none were touched).

## Deployment mechanics

This is a static site (confirmed: Cloudflare Pages serves `site/` directly, with platform-level
clean-URL redirects already handling the `.html`→extensionless behavior — see
`CURRENT_STATE_AUDIT.md` §34). Deployment is the owner's existing Cloudflare Pages pipeline
(triggered by merging to the production branch) — this plan does not introduce or require any new
deployment infrastructure, environment variables, or build steps beyond what already exists.

No database migration needs to run as part of this deploy. No Edge Function needs redeploying.

## Rollback plan

Because this is a pure content/static-site change with no data migrations:

- **If a problem is found after merge but before deploy**: revert the merge commit on the
  production branch; no further action needed.
- **If a problem is found after deploy**: Cloudflare Pages keeps prior deployments addressable —
  the fastest rollback is re-promoting the immediately-prior production deployment in the
  Cloudflare dashboard (typically near-instant, no rebuild required), rather than a git-level
  revert-and-redeploy cycle. A git-level revert should still be done afterward to keep `main`
  consistent with what's actually live.
- **No data rollback is needed at any point** — this release created no new database rows, ran no
  migrations, and modified no production records. The one new anchor ID added to
  `private-pilot-training.html` (`id="budget"`) and the sitemap/meta-description changes are
  trivially reversible with the same revert.
- **Partial rollback is possible but not recommended over a full revert**: because Release C/D
  commits are organized as separate, reviewable commits per page/topic (see `git log` on this
  branch), a specific problematic page's commit could be reverted in isolation if the owner wants
  to keep the rest of the release live — but a full revert is simpler and lower-risk unless there's
  a specific reason to keep most of the release while pulling one page.

## What to monitor after deploy

- Google Search Console: watch for crawl errors or sudden impression/click drops on the 20
  materially-revised pages over the following 1–2 weeks (normal SEO volatility should not be
  mistaken for a regression; compare against the recalculated baseline in `CURRENT_STATE_AUDIT.md`).
- Standard uptime/error monitoring already in place for the site — no new monitoring surface was
  introduced by this release.
- The lead-capture/waitlist funnel (unchanged by this release, but worth a manual spot-check of one
  real waitlist submission post-deploy, consistent with normal release practice for any change
  touching pages with waitlist CTAs — none of this release's new CTAs introduced a new form or
  changed an existing one, so this is a sanity check, not an expected-impact area).
