# Apex Aviation — Business Contact Configuration

Single source of truth for Apex Aviation's official business phone number
(OPS01, business phone rollout). Any future change to this number should
start here, then be propagated to the places listed below.

## Canonical values

| Field | Value |
|---|---|
| Provider | Google Voice |
| Display format | `(512) 273-7510` |
| E.164 | `+15122737510` |
| `tel:` link | `tel:+15122737510` |
| Business email (unchanged) | `info@apexaviationtx.com` |

Use the display format for anything a human reads. Use the `tel:` link as
the `href` on every clickable phone reference so mobile visitors get a
one-tap call. Use the E.164 form in structured data (`telephone` field)
per schema.org/Google guidance.

## Where this number lives

Static marketing site (`site/`), no build step — the value is applied as
literal, consistently-formatted text in each location below. There is no
templating system in this repo, so "centralized" here means *one
documented source that every literal copy must match*, not a single
runtime config:

- Standard footer "Contact" block (`info@apexaviationtx.com` link),
  sitewide, immediately after the email link.
- The three footer variants that use a "Connect" column instead
  (`blog.html`, `flight-training-georgetown.html`,
  `flight-training-pflugerville.html`).
- `contact.html` — dedicated Phone contact item, parallel to the existing
  Email item, plus the page's `LocalBusiness` JSON-LD `telephone` field.
- `index.html` — `EducationalOrganization` JSON-LD `telephone` field.
- `flight-training-elgin.html`, `flight-training-hutto.html`,
  `flight-training-round-rock.html`, `flight-training-taylor.html`,
  `flight-training-georgetown.html`, `flight-training-pflugerville.html`
  — each page's `LocalBusiness` JSON-LD `telephone` field.
- `privacy.html`, `terms.html` — added as a secondary contact method in
  each page's own "Contact" section only (the rest of each policy's email
  references are left as-is).
- `portal.html` (student member portal account screen) — a new "Phone"
  row parallel to the existing "Support" (email) row.

Apps with real shared-module systems — true centralized config:

- `mobile-expo/lib/businessContact.ts` — canonical constants, imported by
  `app/(app)/profile.tsx`'s "Contact Support" action.

Customer-facing transactional/lifecycle emails:

- `portal/supabase/functions/_shared/emailTemplate.ts` (the shared shell)
  plus its four forced-inline, must-stay-byte-identical duplicates
  (`stripe-webhook`, `create-checkout-session`, `send-lifecycle-emails`,
  `create-free-account` — see that file's own header comment and
  `portal/test/emailTemplates.test.js`). All five now render the phone
  number in the footer alongside "Apex Aviation · Austin, TX".
- `portal/src/lib/email.js` (ground-school broadcast email — independent
  template, not part of the byte-identity group) — same footer addition.

### Edge Functions that must be redeployed for this to take effect

Supabase Edge Functions are deployed independently of `git push` — pushing
this branch/merging this PR does **not** update the live functions.
Confirmed by fetching the currently-deployed `create-free-account` source
via the Supabase MCP tools: its live code still has the pre-rollout
footer (no phone line), matching what every other un-redeployed function
here would show. The following four functions carry the phone-number
edit in their forced-inline email template and need `deploy_edge_function`
(or equivalent) after this PR merges for real outbound emails to include
the phone number:

- `create-free-account` — **redeployed** (OPS01-R1, v51→v52), verified
  byte-identical to the merged repo source.
- `create-checkout-session` — **redeployed** (OPS01-R1, v74→v75).
- `stripe-webhook` — **redeployed** (OPS01-R1, v70→v71), verified
  byte-identical to the merged repo source (84KB, full-file diff).
- `send-lifecycle-emails` — **NOT redeployed.** See "Blocked: send-
  lifecycle-emails" below — deployment was stopped before it happened
  because the comparison step (required before any deploy, per OPS01-R2)
  found a real, unrelated functional difference between the currently
  deployed function and this repo's source, beyond the phone-number line.

For all three redeployed functions, `verify_jwt` was explicitly set to
`false` on every deploy call, matching each function's existing live
configuration and `portal/supabase/config.toml` exactly — no
authentication behavior changed.

`_shared/emailTemplate.ts` itself is never imported by any deployed Edge
Function (confirmed by grepping every function for an actual import
statement, not just a comment reference) — it exists only as the
canonical source that `portal/test/emailTemplates.test.js` directly
imports under Node/Vitest and that the four functions above are checked
against. Redeploying it is a no-op; it isn't an Edge Function on its own.

### Blocked: send-lifecycle-emails (OPS01-R2, not deployed)

OPS01-R2 authorized a controlled redeploy of `send-lifecycle-emails`
using the local Supabase CLI against the authoritative merged repo
source, on the condition that deployment stop if an unrelated source
difference turned up. One did, so deployment did not proceed.

**What was checked.** The CLI path itself (`npx supabase functions
deploy`) was blocked first — it requires a Supabase Personal Access
Token, and this session could not save one as a stored credential
(session too long-running). The owner chose to fall back to the same
MCP `deploy_edge_function` method already used and verified for the
other three functions, but first — per OPS01-R2's explicit
requirement — the live deployed source (v71, `verify_jwt: false`,
confirmed against the correct project, `ApexAdvantage` /
`wqzfhcjsfzwrimvsudxy`) was fetched fresh and compared against the
current repo source. A raw byte diff showed a large (69KB) gap, which
first looked like it might just be the live copy being an old minified
build (as it is — no type annotations, stripped comments, consistent
with earlier functions in this engagement). Re-running both through
`esbuild` with identical settings to strip types/comments and then
diffing whitespace-insensitively isolated the *real* difference to
exactly two spots:

1. The intended phone-number line (expected, the actual rollout change).
2. An "urgent checkride-prep upsell" block present in the **live**
   function that does **not exist anywhere in this repository**: it
   reserves up to 3 send slots per cron run for members with
   `checkride_timing` of `within_14_days` or `within_30_days`, processed
   in a daily-rotating, ID-starvation-resistant order (`rotatedProfiles`,
   keyed by a `rotationDay` hash), running *before* the ground-school/
   mock-oral/abandoned-checkout/readiness-assessment block. The repo's
   `main`, in the same place, instead has a *different* change not
   present live: a reordering of those same five follow-up calls earlier
   in the run (for a documented cap-allocation reason) plus an early-exit
   fix citing a production `WORKER_RESOURCE_LIMIT` incident.

   Confirmed via `git log --all -S` on both distinguishing strings
   (`rotatedProfiles`, `urgent_upsell`): **neither exists anywhere in
   this repository's history, on any branch.** The live urgent-upsell
   feature was deployed directly to Supabase outside of git and was
   never committed back. Every other check (all 64 function names in
   the file, every other `results.*` tracked field) matched exactly
   between live and repo — this is the one isolated divergence, not a
   sign of broader drift.

**Why this blocked the deploy.** Deploying the repo's current source
over production as-is would have silently *removed* the live
urgent-upsell rotation feature (replacing it with the repo's own
unrelated reordering/resource-limit change) — a real behavioral change
to a revenue-adjacent email campaign, not a side effect of adding a
phone number. OPS01-R2 explicitly required stopping and reporting
exactly this scenario rather than deploying over it.

**Pre-deploy backup.** The exact live v71 source (pre any deploy
attempt) was saved to this session's scratchpad as
`send-lifecycle-emails_PRE_DEPLOY_v71_<timestamp>.ts` for recovery
reference — not committed to this repo, since it reflects undocumented
production code this repo doesn't currently own.

**What needs to happen before this can be redeployed:** an owner
decision on the urgent-upsell rotation feature — either port it into
this repo's `send-lifecycle-emails/index.ts` (so the next deploy carries
it forward alongside the phone-number line), or confirm it should be
intentionally retired, before any further deploy of this function.

`portal/src/lib/email.js` (ground-school broadcast) is portal frontend
code, shipped with the portal's own build/deploy, not a Supabase Edge
Function — no separate Supabase deploy needed for it.

Also found during this audit, **out of scope for this rollout**:
`send-referral-nudge/index.ts` has its own independent
`emailTemplateReferralNudge()` function (not derived from the shared
shell) that was not touched here and does not include the phone number.
Flagging it for a future decision rather than silently expanding this
PR's scope.

## What this rollout did NOT touch

- No pre-existing business or personal phone number was found anywhere
  in this repository before this change (audited via repo-wide search).
  The only prior phone-shaped strings were a `(512) 000-0000` form
  placeholder on `contact.html` and `(512) 555-0100` / `512-555-0100`
  test fixtures in `portal/src/lib/leads.test.js` and `CRM.jsx` (the
  standard fictional placeholder exchange, used for lead-capture test
  data — unrelated to this rollout and left untouched).
- Andrew's personal cell number does not appear anywhere in this
  repository, so there was nothing to preserve or distinguish from the
  new business line. If Andrew has a personal number he uses for
  SMS/calls with students that should stay separate from this Google
  Voice business line, it was never checked into source control and
  should stay that way.
- Systems Lab code, analytics/conversion tracking wiring, and database
  records were not modified. No new click-to-call analytics event was
  added — this rollout preserves the existing event allowlist in
  `site/analytics-events.js` rather than extending it.
