# Production Deployment & Rollback Plan

For Release A–D of the Content Quality & Organic Growth Initiative. This is a plan for the
owner's consolidated technical review to approve or amend — **nothing in this document authorizes
a merge or deploy on its own.**

**Update (Final Owner Remediation Directive v1.0, §5): deployment is now staged — Project Takeoff
first (Stage 1), this initiative second (Stage 2).** Everything below this point, as originally
written, is the **Stage 2 plan** — it describes this branch's (Content Quality & Organic Growth's)
own deployment and rollback, and its "no database migrations, no Edge Function changes" claims
remain accurate *for this branch specifically*; they do not describe Stage 1. See **"Stage 1
deployment & rollback (Project Takeoff + pricing fix)"** at the end of this document for that
separate plan, prepared per the directive's explicit requirement for two separate plans.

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

---

## Stage 1 deployment & rollback (Project Takeoff + pricing fix)

Prepared per Final Owner Remediation Directive v1.0 §8 ("separate deployment/rollback plans for
both stages"). This stage is **PR #361** (`claude/project-takeoff-pricing-fix` → `main`), covering
Project Takeoff's original 15 commits plus the narrowly-scoped pricing fix described in
`PROJECT_TAKEOFF_INTEGRATION.md` §8.2. Unlike Stage 2 above, this stage **does** carry database and
Edge Function changes.

**What this stage actually is:** three new, purely additive Supabase SQL migrations
(`-v169-waitlist-submission-failure-log.sql`, `-v170-flight-training-funnel-stats.sql`,
`-v171-geographic-qualification.sql` — new tables/views/columns, no destructive operation against
any existing schema object found on inspection), one hardened Supabase Edge Function
(`capture-waitlist-lead`), new CRM/marketing-funnel application views (`CRM.jsx`,
`MarketingFunnel.jsx`), and the four-file pricing correction.

**Pre-deploy checklist:**
1. Confirm consolidated owner technical review of PR #361 has happened and been recorded.
2. Apply the three new migrations to the production Supabase project, in order (v169 → v170 →
   v171) — not done as part of this analysis; no production migration was applied in this session
   per the authorization boundary in Final Owner Remediation Directive v1.0 §9.
3. Deploy the updated `capture-waitlist-lead` Edge Function.
4. Re-run `npx vitest run` at the actual merge commit (1,511/50 at PR #361's current tip).
5. Re-verify the pricing figures on the four affected pages one more time post-merge, in case the
   merge itself altered anything unexpectedly.

**Deployment mechanics:** same Cloudflare Pages pipeline as Stage 2 for the static-site portion;
the Supabase migrations and Edge Function deploy through Supabase's own pipeline/CLI, separately
from the Cloudflare Pages build.

**Rollback plan:**
- **App code / static site:** same as Stage 2 — revert the merge commit, or re-promote the prior
  Cloudflare Pages deployment.
- **Database migrations:** because all three are additive (new tables/columns/views, nothing
  altered or dropped), rollback does not require a destructive down-migration — the new objects
  would simply go unused if the application code is rolled back. A full down-migration script was
  not written as part of this analysis (not requested, and writing one would mean authoring and
  testing destructive SQL against objects this session has not been authorized to create in
  production) — if the owner wants one prepared in advance of deployment, that should be requested
  explicitly before Stage 1 ships.
- **Edge Function:** Supabase retains prior deployed versions; redeploying the pre-Stage-1 version
  of `capture-waitlist-lead` is the fastest rollback path if the hardened version misbehaves.

**What to monitor after Stage 1 deploy:** the waitlist submission flow specifically (this is the
system Stage 1 actually changes) — watch the new failure-log table for unexpected entries, and the
CRM/funnel views for data that looks structurally wrong (missing attribution, malformed geographic
qualification) rather than just absent (absence is expected until real traffic arrives).

**Sequencing relative to Stage 2:** per `PROJECT_TAKEOFF_INTEGRATION.md` §8.5, merge PR #361 as a
plain fast-forward (not a squash or rebase) to preserve Stage 2's existing shared ancestry and keep
its future PR diff scoped to its own changes.
