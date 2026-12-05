# Final Remediation Report — Final Owner Remediation Directive v1.0

**Prepared:** 2026-12-05. This is the 14-point closeout deliverable the directive's §8 asks for.
It is the capstone document for this entire initiative (Releases A–D plus this final remediation
pass) — every claim below is backed by a detailed document in this same directory, cross-referenced
rather than repeated in full.

**Status terms used throughout this report, kept distinct on purpose:**
- **Implementation complete** — the code/content change has been made and committed to a branch.
- **Review complete** — this session's own verification (tests, Playwright, axe-core, link checks,
  source citations) has been run and passed.
- **Deployment authorized** — the owner has explicitly approved merging and deploying a specific
  release candidate.
- **Deployed** — the change is live in production.

**As of this report: implementation and review are complete for both stages. Deployment is NOT
authorized and nothing has been deployed.** Passing tests and completed documentation are not
substitutes for the fourth status and are not treated as such anywhere in this report.

---

## 1. Executive summary

Across Releases A–D and this final remediation pass, this initiative corrected regulatory and
factual errors, expanded educational depth with verified citations, improved conversion clarity,
fixed accessibility issues, updated public pricing to the owner's approved figures, resolved or
reconfirmed every outstanding correction-register item, audited cross-search-engine indexing,
revalidated and closed a pricing-consistency gap in the staged Project Takeoff integration, and ran
a full final validation pass that caught and fixed two more self-introduced accessibility issues.

Two draft pull requests exist, both unmerged: **PR #360** (this initiative, Stage 2) and **PR #361**
(Project Takeoff + a pricing fix, Stage 1). Nothing has been merged, deployed, or written to
production. No real customer records, payments, or advertising spend were created at any point.

## 2. Disposition of every outstanding owner decision

Every decision the directive recorded has been acted on:

| Decision | Disposition |
|---|---|
| Aircraft rental $185/hr wet | Unchanged — already correct everywhere |
| Flight instructor rate $70/hr (was $75) | Implemented sitewide — see §3 |
| Combined dual rate $255/hr (was $260) | Implemented sitewide — see §3 |
| AGI credential unconfirmed, remove public claims | Removed from 7 pages; `jobs.html`'s hiring-requirement language correctly left untouched — see §4 |
| IPC anecdotes owner-confirmed authentic | Recorded as owner-confirmed, not independently verified; no anecdotes fabricated |
| Staged deployment (Project Takeoff first) | Recorded and acted on — see §7, §8, §12 |

Every §3 correction-register item (HOME-02/05/06/07, PPT-02/03/04/05/11, PROG-05/06/07,
IPC-05/09/10/11, WX-01, CLASSC-11, fleet, airport fuel, A11Y-02/04, JobPosting) has a recorded
disposition — resolved, reverified, or explicitly deferred with the owner's own stated reasoning.
Full detail, including historical context and sourcing, is in `CORRECTION_REGISTER.md`.

## 3. Updated pricing audit and calculations

Public pricing is now **$185/hr aircraft (wet), $70/hr instruction, $255/hr combined**, applied
consistently across `pricing.html`, `flight-training-austin.html`, `flight-training-hutto.html`,
`flight-training-taylor.html`, and `private-pilot-training.html`'s illustrative budget table.

- **Classification discipline:** every `$75`/`$260` match in the repo was read in context before
  being changed; one match (`portal/src/pages/Payroll.jsx`'s `ground_school_rate` placeholder) was
  correctly excluded as unrelated application code.
- **Recalculated illustrative budget** (`private-pilot-training.html`): dual instruction 51.5 hrs ×
  $255 = $13,132.50 (displayed ≈$13,133); solo flight time 10 hrs × $185 = $1,850 (aircraft-only,
  unchanged); ground instruction 38.25 hrs × $70 = $2,677.50 (displayed ≈$2,678); exact total
  $17,660.00, displayed ≈$17,700 (nearest $100, consistent with the page's own established
  rounding convention) — independently re-derived and re-verified during final validation (§10).
- **Not touched:** Apex Advantage product pricing ($55/$29/$129), historical financial records,
  completed transactions, unrelated ground-instruction rates, confidential lease economics.
- **Stage 1 gap closed:** Project Takeoff's own branch still stated the superseded $75/$260 figures
  (set before this rate change). A narrowly-scoped fix (same four dollar-figure lines only, no
  other content) was branched from Project Takeoff's tip and opened as PR #361, so a standalone
  Stage 1 deployment won't publish stale pricing. Full detail in `PROJECT_TAKEOFF_INTEGRATION.md`
  §8.2.

## 4. Verified product and credential claims

- **"300+" DPE question-bank count:** verified via a read-only query against the live
  `dpe_questions` production table (Supabase project `wqzfhcjsfzwrimvsudxy`) — 400 rows with
  `exam_type = 'private_pilot'` (242 non-scenario + 158 scenario). No draft/archived/published
  status column exists in this table at all — every row is live content, so there is no
  active-vs-draft distinction left unresolved. 400 ≥ 300: the claim is accurate and conservative.
  No production record was modified.
- **AGI credential:** removed from every page that claimed Andrew holds it (`index.html`,
  `about.html`, `instructors.html`, `apex-advantage.html`, `apex-advantage-private-instruction.html`,
  `apex-advantage-mock-oral.html`, `flight-training-austin.html`) — meta descriptions, JSON-LD
  `hasCredential` arrays, and visible cert-pill badges, all three places on each page that stated
  it. `jobs.html`'s two AGI mentions were deliberately left untouched: they describe a hiring
  requirement for a prospective applicant, not a claim about Andrew's own credentials.
- **Fleet aircraft:** direct full-file inspection found `fleet.html` already fully internally
  consistent (N3939K, 1967 Piper PA-28-140, Taylor Municipal Airport), with no N64W or other
  conflicting tail number anywhere on the site — the long-carried-forward "aircraft-model
  inconsistency" flag no longer matches the current file. Separately, the spec table's "140 HP"
  engine claim could not be confirmed or refuted (conflicting secondary sources, FAA TCDS
  unreachable) — left under the page's existing "owner-reported, subject to independent
  verification" disclaimer rather than guessed at.
- **Other credentials** (CFI, CFII, Comm. ASEL, Comm. AMEL, Inst. Airplane): not flagged by the
  owner as unconfirmed, so none were altered.

## 5. Final technical corrections

- **HOME-02:** instrument currency FAQ (visible + JSON-LD) expanded to cite all three §61.57(c)
  elements, not just the approach count.
- **PPT-02/03/04/05:** the Part 61 requirements stat grid expanded from 6 to 10 items, closing the
  night-cross-country-distance, total-solo-XC-hours, towered-airport-landing, and
  practical-test-recency gaps, with a footer note clarifying it's a summary, not the complete
  regulatory text.
- **PROG-05:** the "60–90 minutes" checkride-prep FAQ claim, which matched no real product,
  rewritten to describe the actual hourly-billed Private Instruction product.
- **IPC-05:** reverified the ACS Appendix 1 device-eligibility fix is still live and accurate;
  consolidated two contradictory register rows into one.
- **IPC-09/10:** softened two rigid-sounding instructor-expectation passages to acknowledge
  aircraft/avionics variation.
- **WX-01:** single-point elevation claims softened to honest approximate ranges with a
  sectional-chart pointer.
- **CLASSC-11:** unsupported fixed TFR radius/altitude figures removed, rephrased as explicitly
  event/NOTAM-dependent.
- Full list, sources, and verification method for every item: `CORRECTION_REGISTER.md`.

## 6. Cross-search-engine indexing audit

Full report: `CROSS_SEARCH_ENGINE_INDEXING_AUDIT.md`. Summary: the reported stale Brave Search
title ("Announcement Coming July 6") traces to `coming-soon.html`, an already-retired draft page
that already carries `noindex` + canonical + an immediate redirect to the real homepage — the live
site has not served that content for some time, and CDN caching was ruled out as a contributing
cause (`cache-control: public, max-age=0, must-revalidate`). The remainder is Brave's own re-crawl
lag, which this session has no tool to force. Google's and Bing's actual indexing status could not
be confirmed with this session's tools and is disclosed as an open limitation, not inferred as
either success or failure. A second indexable host (`apexaviation.pages.dev`, the same Cloudflare
Pages deployment) was found and found to already be adequately mitigated by the existing canonical
tag. A post-deployment indexing checklist is included in that document.

## 7. Project Takeoff standalone release assessment (Stage 1)

Project Takeoff's 15 original commits are self-contained backend/infrastructure work (lead-capture
Edge Function hardening, CRM qualification views, a marketing-funnel dashboard, three additive
Supabase migrations) with no dependency on any of this initiative's later content work — confirmed
by direct inspection, not assumed. **Can deploy standalone.** The one gap found and closed: its own
branch still stated the superseded $75/$260 pricing (§3); PR #361 (`claude/project-takeoff-pricing-fix`)
is the corrected, complete Stage 1 release candidate — mergeable into `main` as a fast-forward
today. Full migration/Edge-Function/rollback profile in `PROJECT_TAKEOFF_INTEGRATION.md` §8.4 and
`DEPLOYMENT_AND_ROLLBACK_PLAN.md`'s Stage 1 section.

## 8. Content Quality & Organic Growth incremental release assessment (Stage 2)

This branch (PR #360) is a strict linear superset of both `main` and Project Takeoff — re-verified
fresh against today's branch heads, not assumed from Release D's earlier finding (which still
holds: neither `main` nor Project Takeoff has moved). Its own pricing figures already match PR
#361's corrected figures character-for-character, so once Stage 1 merges as a fast-forward, Stage 2
should not need any further pricing changes. The one open git-mechanics risk (a same-outcome,
differently-committed pricing hunk reconciling across the two branches) is analyzed in detail in
`PROJECT_TAKEOFF_INTEGRATION.md` §8.5 and assessed as low-risk.

## 9. Exact proposed release commit hashes

| Branch | Commit | Role |
|---|---|---|
| `main` | `e01a3376d82c2eed000c862376aaa229987de307` | Current production baseline (unmoved throughout this initiative) |
| `claude/project-takeoff-pricing-fix` | `5cb6473d5b33bf79b817175371b17cce77351066` | **Stage 1 release candidate** (PR #361) |
| `claude/project-takeoff` | `c76bcfcfd8ea1d55bd812d59a4154fae697f30ce` | Stage 1's original tip, before the pricing fix |
| `claude/content-quality-organic-growth` | `9f496394c7bb82fb0a04d20904d1edbb7353012c` (tested) → `c5a3641400ac9d36f951456a46ead54c274d725f` (current, see note) | **Stage 2 release candidate** (PR #360) |

**Reconciliation note (Stage 1 Production Release Preflight, 2026-12-05):** `9f49639` was `HEAD`
at the moment this report's own content was written — necessarily one commit *before* the commit
that added this very file (`c5a3641`, "Add final remediation report"), which is an unavoidable
chicken-and-egg artifact of a document citing its own pre-commit hash. **Not silently updated or
retested as a new candidate**: `git diff --stat 9f49639 c5a3641` shows exactly one commit touching
only `FINAL_REMEDIATION_REPORT.md` itself and `FINAL_REVIEW_PACKAGE.md`'s documentation index —
zero `site/`, `portal/`, or other code/content changes. Every validation result in §10 below, run
against `9f49639`, is therefore unaffected and still describes `c5a3641` accurately. `c5a3641` is
PR #360's actual current head (independently confirmed via the GitHub API, 2026-12-05) and is the
commit this report now treats as Stage 2's release candidate going forward.

## 10. Complete validation results

Full detail: `VALIDATION_REPORT.md` §8–9 (this pass) and §1–7 (Release A–D). Summary:

- **Tests:** Stage 2 — 1,538/1,538 passing, 52 files (preserved throughout; re-run three times
  during this pass with identical results). Stage 1 — 1,511/1,511 passing, 50 files.
- **Build:** clean, both stages.
- **Lint:** pre-existing warnings only, none in any file either stage's diff touches.
- **Accessibility:** a desktop+mobile Playwright/axe-core sweep across 18 materially-touched pages
  (36 page loads) found and fixed two self-introduced regressions (§5, `VAL-01`/`VAL-02` in
  `CORRECTION_REGISTER.md`), and surfaced 10 further pre-existing, out-of-scope violations traced
  via `git log -S` to commits predating this initiative — logged, not silently fixed or ignored.
- **Links:** 928 internal links checked across those same 18 pages, zero broken.
- **Pricing/arithmetic:** re-verified exact, independently re-derived (§3 above).
- **Secrets/config:** no API keys, tokens, or credentials found in this initiative's entire diff.
- **Migrations:** Stage 1's three migrations confirmed additive-only by direct inspection; none
  applied to any real database.
- **Untestable, disclosed rather than assumed:** a real end-to-end lead-capture/CRM/attribution
  flow (no isolated environment with its own Supabase project was available to this session); Stage
  1's actual migration application and Edge Function redeployment (deployment-time actions, not
  performed here); Google/Bing indexing status (§6).

## 11. Remaining release blockers and deferred backlog

**Release blockers: none identified.** Every item that could plausibly block a release has a
recorded resolution, reverification, or explicit owner-confirmed deferral.

**Deferred backlog (not blockers, by design):**
- A11Y-02 (`portal-stable.js` low-contrast convention) and A11Y-04 (`#718096` caption convention on
  articles outside this directive's scope) — owner-deferred to a future dedicated accessibility
  pass.
- 10 newly-surfaced `link-in-text-block`/`color-contrast` findings from this pass's validation
  sweep (§10), recommended for the same future pass.
- `jobs.html` `JobPosting` schema — needs a real `datePosted` from the owner.
- `fleet.html`'s "140 HP" engine spec — inconclusive secondary sourcing; owner can confirm against
  N3939K's actual logbook when available.
- A `WebSite` structured-data type (for a Google sitelinks search box) — optional enhancement, not
  previously requested, noted in the indexing audit.

## 12. Deployment and rollback plans (separate, both stages)

Full detail: `DEPLOYMENT_AND_ROLLBACK_PLAN.md`, which now contains two distinct sections:

- **Stage 2 (this initiative):** pure content/static-site change, no migrations, no Edge Function
  changes, no application-code changes outside `portal/test/`. Rollback: revert the merge commit,
  or re-promote the prior Cloudflare Pages deployment.
- **Stage 1 (Project Takeoff + pricing fix):** three additive Supabase migrations, one hardened
  Edge Function, new CRM/funnel application views, plus the pricing fix. Rollback: additive
  migrations mean no destructive down-migration is required; the Edge Function can be redeployed to
  its pre-Stage-1 version; app code reverts the same way as Stage 2.

## 13. Relevant pull request links

- **PR #360** — [Content Quality & Organic Growth: Release A–D](https://github.com/andrewserrazina/apexaviation/pull/360) (Stage 2, draft, review only)
- **PR #361** — [Project Takeoff + pricing fix: Stage 1 release candidate](https://github.com/andrewserrazina/apexaviation/pull/361) (Stage 1, draft, review only)

**Update (Stage 1 Production Release Preflight, 2026-12-05):** `docs/project-takeoff/STAGE_1_RELEASE_PREFLIGHT.md`
(on PR #361's branch) is the detailed preflight for Stage 1 specifically — backend compatibility,
a deployment/rollback runbook, a real local merge simulation against Stage 2, and a CONDITIONAL GO
recommendation pending two operator-side preconditions. Read it before executing §14's sequence
below for Stage 1.

## 14. Recommended owner approval sequence

1. **Review PR #361 first** (Stage 1). It's the smaller, more self-contained change (infrastructure
   plus one pricing fix) and nothing in Stage 2 depends on it being reviewed first at the git level
   — but the owner's own staged-deployment decision means it should ship first in practice.
2. **Approve and merge PR #361 as a plain fast-forward** (not a squash or rebase) — this preserves
   Stage 2's existing shared ancestry with Project Takeoff and keeps PR #360's future diff scoped
   to its own changes (`PROJECT_TAKEOFF_INTEGRATION.md` §8.5).
3. **Execute Stage 1's deployment-time steps**: apply the three migrations in order, redeploy the
   `capture-waitlist-lead` Edge Function, re-verify the pricing figures live.
4. **Re-run this session's Brave/Bing/Google indexing checks** a few weeks after Stage 1 deploys
   (§6's checklist), and separately connect Google Search Console / Bing Webmaster Tools if not
   already connected.
5. **Review PR #360** (Stage 2) — once Stage 1 has merged, re-verify PR #360's diff has narrowed to
   just this initiative's own changes (§8), then review the full content/correction register.
6. **Approve and merge PR #360** when ready. No specific merge strategy is required for this one,
   since it's the final stage.
7. **At no point does this report, a passing test suite, or completed documentation itself
   constitute deployment authorization.** Each of the above steps requires the owner's own explicit
   go-ahead before it happens.
