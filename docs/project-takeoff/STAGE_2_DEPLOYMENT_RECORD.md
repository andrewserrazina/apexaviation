# Stage 2 Deployment Record

**Date:** 2026-12-06
**Action:** Merged PR #360 (`claude/content-quality-organic-growth`) into `main`, on direct owner
instruction ("Merge"), confirmed beforehand via explicit question/answer that this meant merging
PR #360 now.

---

## What was merged

PR #360 was this engagement's long-running Stage 2 branch: the full Content Quality & Organic
Growth initiative (Release A–D content/SEO/pricing work) plus, most recently, the Phase C FT01
marketing-activation documentation and the FT01 conversion-integrity remediation to
`site/script.js` (exit-intent popup conversion gating, tri-state duplicate detection). **No
database migration is part of this PR** — Stage 1 (PR #361, migrations v169–171) already landed
separately and is unaffected by this merge.

## Merge evidence

- PR state before merge: `draft: true`, `mergeable: true`, `mergeable_state: "clean"`, head
  `c9d95680ae84b6b4fad6828de28b6fa15aa8c069`.
- Converted to ready-for-review, then merged with a standard merge commit (same convention as
  Stage 1/PR #361) via `PUT .../pulls/360/merge -f merge_method="merge"`.
- Resulting merge commit: `5a31c84ee26426f62de48714beb46a540164e8d2`, parents
  `39b628251576f6387eae914485f88c318c7e5044` (prior `main`, the Stage 1 merge) and `c9d95680...`
  (PR #360's head) — a real two-parent merge, not a fast-forward or squash.
- PR #360 now shows `merged: true`, `state: "closed"`.

## CI on the merge commit

| Check | Result |
|---|---|
| `Cloudflare Pages: apexaviation` | success |
| `Cloudflare Pages: apexadvantage` | success |
| `Workers Builds: apexaviationgroup` | success |
| `lint-test-build` | success |
| `physics-parity-and-content` | success |
| `Supabase Preview` | **failure** — confirmed this is the same pre-existing, unrelated "Remote migration versions not found in local migrations directory" issue documented since the Stage 1 deployment report (this project's flat-file migration convention doesn't match what that check expects on a direct push to `main`), not a regression introduced by this merge. |

## Live production verification

Fetched directly from `https://apexaviationtx.com/` after deployment completed:

- `pricing.html`'s `<meta name="description">` and `<meta property="og:description">` now show
  the corrected $185/$70/$255 proposed-rate language (previously "will be announced when
  finalized") — confirmed live, not just in the repo.
- `script.js` as served live now contains `submitExitPopupForm` and the `bodyConfirmsOk` check —
  the exit-popup conversion-integrity fix is live.
- `flight-training-taylor.html` loads with `200`, form elements present.

No Edge Function redeploy or database change was needed or performed for this merge — Stage 1's
`capture-waitlist-lead` v24 (already deployed) is what this release's client-side fix calls
against, unchanged.

## Documents now stale as of this merge (not individually rewritten)

Several Phase C documents stated "PR #360 remains open/draft/unmerged" as a description of the
state at the time they were written (`CURRENT_STATE_RECONCILIATION.md`, `FT01_ACTIVATION_READINESS.md`,
`MARKETING_ACTIVATION_CHECKLIST.md`, and others). That statement is now **out of date** — PR #360
is merged and closed. This record is the single source of truth for that fact going forward;
those documents' own prose is left as the historical record of what was true when each was
written, rather than retroactively edited throughout.

## What this merge does not do

- Does not activate any advertising campaign or spend any ad budget — FT01/FT02 remain
  unactivated, per every prior directive's authorization boundary.
- Does not change Stage 1's own observation-window status — unrelated to this merge.
- Does not constitute owner approval of the FT01 campaign configuration itself — that remains a
  separate decision, per `FT01_ACTIVATION_READINESS.md`.

---

**Train Beyond the Checkride.**
