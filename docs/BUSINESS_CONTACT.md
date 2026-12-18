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
- `send-lifecycle-emails` — **Reconciled in the repository, NOT yet
  deployed.** See "Reconciled: send-lifecycle-emails" below. OPS01-R2
  stopped before deploying because of a real, unrelated functional
  difference between the live function and this repo's source (an
  undocumented "urgent checkride-prep upsell" feature, live-only). The
  owner's OPS01-R3 decision was to preserve, not retire, that feature;
  it has now been ported into this repo's source and verified
  functionally exact against live except for the intended phone line.
  A deploy still requires separate owner authorization — see the full
  reconciliation record for the runbook.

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

### Reconciled: send-lifecycle-emails (OPS01-R3, independently reviewed OPS01-R4, not yet deployed/merged)

OPS01-R2 stopped a controlled redeploy before it happened because the
live function (v71) carried an "urgent checkride-prep upsell" send-slot
reservation feature that did not exist anywhere in this repository's
history on any branch (confirmed via `git log --all -S`) — deploying the
repo's then-current source would have silently removed it from
production. The owner's OPS01-R3 decision: **preserve this feature, do
not retire it.**

It has now been ported into
`portal/supabase/functions/send-lifecycle-emails/index.ts` on `main`,
preserving every existing protection (unsubscribe/opt-out, per-day-stage
dedup, global send caps, the 24h cross-campaign cooldown, already-unlocked
exclusion) exactly as live enforces them. A full regression suite
(`portal/test/urgentUpsellRotation.test.js`, new, plus updated assertions
in `emailSuppressionPreferences.test.js` and
`globalSendCapAndRecoverySafety.test.js`) passes — 53/53 test files,
1609/1609 tests, with all mocked recipients/services, no real email or
cron triggered. A rigorous esbuild-normalized, full-opcode diff against a
freshly re-fetched live copy confirms the reconciliation is **functionally
exact**: the only observable behavior difference from live is the
intended phone-number line (plus one disclosed, non-functional,
cosmetic string-concat-vs-template-literal difference in an error
message).

Full detail — the live-vs-main-vs-reconciled comparison, every
intentional difference, the rollback source and recovery procedure, and
the prepared (not yet executed) deployment runbook — is in the dedicated
record: `docs/lifecycle-email-reconciliation/RECONCILIATION_REPORT.md`.
The exact live v71 source is committed, byte-for-byte, at
`docs/lifecycle-email-reconciliation/send-lifecycle-emails_DEPLOYED_v71_backup.ts`
for rollback.

**This function has not been redeployed.** Production is still running
v71 exactly as backed up above (urgent-upsell feature intact, no
phone-number line yet). Deployment requires separate owner
authorization per OPS01-R3's explicit restriction.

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
