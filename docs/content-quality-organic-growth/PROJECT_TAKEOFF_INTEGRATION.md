# Project Takeoff Integration Analysis

Prepared initially as part of Release D, per that directive's explicit ask to "establish the exact
branch ancestry and dependencies... identify overlapping changes... verify that both funnels
remain functional... confirm no production behavior is unintentionally removed... prepare a
recommended merge sequence." Sections 1–7 below are that original Release D analysis, preserved
as written.

**Update — Final Owner Remediation Directive v1.0, §5 (2026-12-05):** the owner has since decided
the deployment strategy is **staged** — Project Takeoff reviewed and released first (Stage 1),
Content Quality & Organic Growth second (Stage 2) — superseding Release D's "Option A vs. Option
B, owner's call" framing below with an actual decision. Section 8 is the new staged-integration
analysis prepared against this directive; it revalidates the branch-ancestry finding against
today's branch heads rather than assuming Release D's finding still holds, and documents a
pricing-consistency gap Release D's analysis did not need to address (project-takeoff's own
branch had not yet been updated to the owner's revised rates). Section 8 does not replace or
rewrite Sections 1–7 — it records what has changed since, consistent with preserving this
initiative's historical record.

## 1. Branch ancestry — the key finding (Release D, original)

```
origin/main (e01a337) ──► origin/claude/project-takeoff (c76bcfc) ──► claude/content-quality-organic-growth (HEAD)
```

Verified directly from git history:

- `git merge-base origin/main HEAD` returns `e01a337` — **`origin/main`'s own current tip**. Every
  commit on `main` is already an ancestor of this branch. `git log HEAD..origin/main` returns
  nothing: `main` has not moved since this branch's lineage left it.
- `git merge-base HEAD origin/claude/project-takeoff` returns `c76bcfc` — **`project-takeoff`'s own
  current tip**. `git log origin/claude/project-takeoff --not HEAD` returns nothing: every single
  commit on `project-takeoff` is already an ancestor of this branch, because this branch was
  deliberately forked from `project-takeoff`'s tip at the start of the Content Quality & Organic
  Growth initiative, specifically to build on its work rather than duplicate or conflict with it.
- This branch adds 42 commits on top of `main` (27 of them added after the `project-takeoff` fork
  point — i.e., `project-takeoff` itself contributed 15 commits between `main` and this branch's
  starting point).

**What this means in plain terms: there is no divergence to reconcile.** This branch is a strict,
linear superset of `project-takeoff`, which is itself a strict superset of `main`. There is no git
merge conflict possible between these two initiatives as they currently stand, because
`project-takeoff`'s code is not a parallel universe this branch needs to be reconciled with — it's
already inside this branch, byte-for-byte, as a prefix of its own history.

## 2. What Project Takeoff actually shipped (for context)

`project-takeoff` (`main`..`c76bcfc`, 15 commits, 41 files, +1,987/-71 lines) is backend- and
infrastructure-focused: reliable lead capture (Supabase migrations v169–171: waitlist-submission
failure logging, flight-training funnel stats, geographic qualification), a hardened
`capture-waitlist-lead` Edge Function, CRM qualification views (`CRM.jsx`), a marketing funnel
dashboard (`MarketingFunnel.jsx`), campaign attribution documentation, and a small set of content
changes: a homepage conversion path/founding offer (`index.html`), pricing-consistency updates
(`pricing.html` and three flight-training city pages), and light additions (`analytics-events.js`
hooks) across several more city pages.

## 3. Overlapping files — content-quality-organic-growth content layered on project-takeoff's base

Since every file this branch touched already contained `project-takeoff`'s changes as its starting
point (not a parallel copy), "overlap" here means: which files did both initiatives materially
touch, and does this branch's content remain consistent with what `project-takeoff` established?

| File | Project Takeoff's change | This branch's later change | Consistency check |
|---|---|---|---|
| `site/pricing.html` | B3.3: published $185/hr aircraft + $75/hr instruction + $260/hr combined as "proposed, pending final confirmation," with an HTML comment cross-referencing 3 other files that must match | Footer link-label fix (PROG-03); lease-status phrase update | **Consistent** — this branch never touched the pricing figures or cards `project-takeoff` added |
| `site/index.html` | B3.1/B3.2: homepage conversion path, founding offer | Release B.1: softened guaranteed-instructor/no-conflict overclaims; founder-narrative rewrite; CTA banner reworded | **Consistent** — different sections of the same file; no shared text was edited by both lineages in a way that conflicts |
| `site/fleet.html` | Light content addition (city-page-style, +6 lines) | Low-contrast micro-copy fix (A11Y-01); lease-status phrase update | **Consistent** — unrelated lines |
| `site/flight-training-austin.html`, `flight-training-hutto.html`, `flight-training-taylor.html` | B3.3: the same $185/$75/$260 figures, cross-referenced by comment | This branch's Release B.3 (Taylor page expansion: airport-manager signal, transferring-student section, insurance disclosure) left the pricing figures themselves untouched — confirmed via direct diff inspection; only surrounding prose/sections changed | **Consistent** — verified by diff that no `<form>` field, pricing card, or the cross-reference comment itself was altered by this branch |
| `site/programs.html` | Light content addition (+6 lines, city-page style) | Release B.8c/C.0a: Checkride Prep card fix, Available-Now section reorg, footer link fix | **Consistent** — different sections |
| `site/about.html` | Light content addition (+6 lines) | Release B.8a: narrative rewrite | **Consistent** — different passages |

**Pricing consistency re-verified directly** (not just inferred from ancestry): a fresh `grep` across
`pricing.html`, all three Project-Takeoff-updated city pages, `private-pilot-training.html` (this
branch's own illustrative budget table), and `index.html` confirms all five files state the same
$185/hr aircraft, $75/hr instruction, $260/hr combined figures with consistent hedge language. No
drift was introduced.

## 4. Lead capture / attribution — functional check, not just file diff

This branch's Release A/B/C work added many new "join the waitlist" and "book a session" links
across blog articles, `programs.html`, `checkride-prep.html`, and others. Checked specifically
whether any of this new content introduced a second, parallel lead-capture path that could
fragment attribution data: **it did not.** None of the files this branch added content to contain
their own `<form>` element — every new CTA this branch added links to the *existing* entry points
(`/#waitlist` on the homepage, `contact`, or `apex-advantage-private-instruction#book`), which are
the same, unmodified surfaces `project-takeoff`'s Edge Function and CRM already process. The one
page with its own waitlist `<form>` this branch touched (`flight-training-taylor.html`) was
confirmed via direct diff inspection to have its form fields, `id`s, and submission mechanism
completely untouched — only surrounding prose sections were edited.

## 5. Test suite — no regression, no duplicate coverage

`project-takeoff` ended at 1,509 passing tests (per its own final commit's verification note).
This branch now stands at 1,538 passing tests across 52 files — the growth is this branch's own
additions (`wbCalcCore.test.js` and related), not a replacement of anything `project-takeoff` added.
Every test file `project-takeoff` added (`captureWaitlistLead.test.js`,
`submitWaitlistForm.test.js`, the CRM/funnel-reporting tests, the updated
`seoPhase4Canonicalization.test.js`/`cityPagesSeoConsolidation.test.js`) is present and passing in
this branch's current state, since they were never removed — only ever added to.

## 6. Recommended merge sequence

Because this branch is a strict superset of `project-takeoff`, which is itself a strict superset of
`main`, the technically simplest path is a **single merge of this branch into `main`**, which
automatically and losslessly brings in every `project-takeoff` change too. There is no scenario
where merging `project-takeoff` separately first is *required* to avoid a conflict — there isn't
one to avoid.

That said, the owner may still prefer **separate review and merge for separate reasons**, not git
mechanics:

- **Option A — single merge (simplest):** Merge `claude/content-quality-organic-growth` directly
  into `main`. One PR, one review, one deploy. Recommended if the owner is comfortable reviewing
  both initiatives' changes together.
- **Option B — staged merges (if the owner wants Project Takeoff's infrastructure work reviewed and
  shipped independently of the content work):** Merge `project-takeoff` into `main` first as its
  own PR (a plain fast-forward, since `main` has not moved). Then merge
  `claude/content-quality-organic-growth` into the updated `main` — this would need a rebase or a
  fresh merge-base recalculation, but since this branch already contains `project-takeoff`
  byte-for-byte, that second merge would show *zero* additional `project-takeoff`-attributable diff,
  only this branch's own Release A–C work. Recommended if the owner specifically wants Project
  Takeoff's backend/CRM changes in production sooner than the content work, or reviewed by a
  different process.

Either way: **do not merge or deploy either branch without the consolidated owner technical review**
this directive requires. This analysis establishes that the git mechanics are unusually clean for
whichever sequence the owner chooses — it is not itself an approval to merge.

## 7. What this analysis does not cover

This is a branch-ancestry and content-consistency analysis, not a full functional regression test
of the lead-capture/CRM/attribution system end-to-end. That live-flow verification (submitting a
real test waitlist entry and confirming it reaches the CRM with correct attribution, in an isolated
environment, without creating real customer records) is covered separately in Release D's final
consolidated validation pass.

## 8. Staged integration analysis (Final Owner Remediation Directive v1.0, §5)

### 8.1 Ancestry revalidated against today's branch heads — unchanged

Section 1 above assumed the strict-superset relationship would still hold; this directive
explicitly asked that assumption be re-checked, not re-asserted. Re-fetched all three branches and
re-ran the merge-base checks fresh on 2026-12-05:

```
git fetch origin main claude/project-takeoff claude/content-quality-organic-growth
git rev-parse origin/main origin/claude/project-takeoff origin/claude/content-quality-organic-growth
  -> e01a3376d82c2eed000c862376aaa229987de307  (main)
  -> c76bcfcfd8ea1d55bd812d59a4154fae697f30ce  (project-takeoff)
  -> 86f8e3b1fc36cc927cf2e2c89c5ecee4012aa721  (content-quality-organic-growth, as of this section)

git merge-base origin/main origin/claude/content-quality-organic-growth        -> e01a337 (main's own tip)
git merge-base origin/claude/project-takeoff origin/claude/content-quality-organic-growth -> c76bcfc (project-takeoff's own tip)
git merge-base origin/main origin/claude/project-takeoff                       -> e01a337 (main's own tip)
```

**Result: identical conclusion to Release D.** Neither `main` nor `project-takeoff` has received
any commit since this branch forked — both merge-bases land exactly on the other branch's own tip.
The strict linear chain `main ⊆ project-takeoff ⊆ content-quality-organic-growth` still holds, with
zero git-level divergence to reconcile. This was verified fresh, not assumed.

### 8.2 The one real gap this directive's pricing-consistency instruction surfaced

Section 3's table above describes `pricing.html` and the three flight-training city pages as
"Consistent" between the two initiatives — true as far as it went (this branch never touched the
figures `project-takeoff` added), but that comparison was about *this branch's own edits*, not
about whether `project-takeoff`'s figures were themselves still correct. They weren't: `project-takeoff`
published the pricing figures at `$185/hr + $75/hr` and `$260/hr combined` — correct at the time,
but superseded by the owner's subsequent rate-change decision ($75→$70, $260→$255). This branch
already carries the corrected figures (Task 12, commit `6986c98`), but **`project-takeoff`'s own
branch did not** — meaning a standalone Stage 1 deployment, exactly as the directive warned, would
have published stale pricing to production.

**Fix implemented, narrowly scoped, as authorized under §9 ("narrowly-scoped
commits/branch pushes"):** a new branch, `claude/project-takeoff-pricing-fix`, forked directly from
`claude/project-takeoff`'s tip, containing one additional commit that changes only the four
dollar-figure lines (`site/pricing.html`, `site/flight-training-austin.html`,
`site/flight-training-hutto.html`, `site/flight-training-taylor.html`) to `$185/hr + $70/hr` and
`$255/hr combined` — no other content from this (Content Quality) branch was ported over, so Project
Takeoff's own review scope stays isolated. Verified:

- `npx vitest run` on this branch: 1,511/50 passing (Project Takeoff's own baseline, no
  regression).
- Playwright console/render check on all four files: no console errors.
- A direct `grep` across every `site/*.html` file on this branch confirms no `$75` or `$260`
  reference remains anywhere.
- **Cross-branch text comparison:** the exact dollar-figure substrings in all four files are now
  *identical* between `claude/project-takeoff-pricing-fix` and this branch's current state. This
  matters directly for Stage 2 prep (§8.4 below): once Stage 1 ships with this fix, Stage 2 should
  not need to touch these pricing lines again — they already match.

Pushed to `origin/claude/project-takeoff-pricing-fix` and opened as a separate draft PR, **#361**
("Project Takeoff + pricing fix: Stage 1 release candidate (review only, do not merge)"), against
`main`. PR #361 is the recommended Stage 1 release candidate in full: it contains all 16 commits
(Project Takeoff's original 15 plus the one pricing-fix commit) and is mergeable into `main` as a
fast-forward today, independent of this (Content Quality) branch or PR #360.

### 8.3 Can Stage 1 operate independently? Yes — confirmed, not assumed

Re-examined every file Project Takeoff touches (§2 above) for any dependency on this branch's later
Content Quality work: none found. Project Takeoff's lead-capture Edge Function, CRM views, and
marketing-funnel dashboard are self-contained application/infrastructure code that does not
reference any of this branch's content additions (new blog articles, credential-claim corrections,
accessibility fixes). The three new Supabase migrations (v169–171) are additive (new tables/columns
for failure logging, funnel stats, and geographic qualification) and carry no dependency on any
schema object this branch introduces — this branch made no schema changes at all (its own Task 12
pricing commit and every subsequent commit in this initiative are front-end/content/documentation
only). **Stage 1 can deploy on its own with PR #361's scope and nothing else.**

### 8.4 Stage 1 migration / config / deployment / rollback dependencies

- **Database migrations:** three new SQL files (`portal/supabase-portal-schema-v169-waitlist-submission-failure-log.sql`,
  `-v170-flight-training-funnel-stats.sql`, `-v171-geographic-qualification.sql`). All three are
  purely additive (new tables/views/columns), per direct inspection — none alters or drops an
  existing column used elsewhere, so this is a low-risk, forward-only migration set with no
  observed destructive operations. These are **not applied to production** as part of this
  analysis or any other work in this session (per §9's explicit prohibition on production
  migrations) — applying them is a Stage 1 deployment-time action for the owner/ops to perform,
  not something already done.
- **Edge Function:** `capture-waitlist-lead` was modified (hardened) on `project-takeoff`. This
  needs to be redeployed to Supabase as part of Stage 1's deployment — again, not done in this
  session (no Edge Function deployments are authorized here).
- **Environment/secrets:** no new environment variable or secret was introduced by Project
  Takeoff's diff (confirmed by direct inspection of the Edge Function and migration diffs) — no
  additional secret provisioning should be needed for Stage 1 beyond what the Edge Function already
  used before this change.
- **Rollback:** because all three migrations are additive, a Stage 1 rollback (reverting the app
  code / Edge Function to their pre-Stage-1 state) would not require a destructive down-migration —
  the new tables/columns would simply go unused, not break anything that reads the schema as it
  stood before. A full rollback plan belongs in `DEPLOYMENT_AND_ROLLBACK_PLAN.md`, which should be
  updated with a Stage-1-specific section before actual deployment (tracked under Documentation
  reconciliation, Task 20).

### 8.5 Stage 2 (this branch) prep against the Stage 1 baseline

Per the directive's instruction not to assume squash/rebase effects away: if Stage 1 is merged into
`main` as a **fast-forward** (which PR #361's mergeable-as-is state supports, since `main` hasn't
moved), the resulting `main` will contain the exact same 16 commits, with the exact same SHAs, as
`claude/project-takeoff-pricing-fix` currently has. Since this (Content Quality) branch already
contains `project-takeoff`'s original 15 commits as a literal prefix of its own history (§1), a
fast-forward Stage 1 merge would mean **15 of Stage 1's 16 commits are already shared ancestry**
with this branch — only the one new pricing-fix commit would be new to `main` and not yet an
ancestor of this branch.

That one commit changes the same four files this branch's own Task 12 commit changed, to the same
final text (confirmed character-for-character in §8.2). A merge of this branch into the
post-Stage-1 `main` would therefore need to reconcile one shared-intent, differently-committed
change per file — in practice, this is the lowest-risk kind of merge situation: both sides changed
the identical lines to the identical resulting text, which standard three-way merge resolves
automatically in the large majority of cases (and even in the rare case line-context alignment
requires a manual pick, the correct resolution is simply "keep either side," since they match).
**No content, migration, or functional conflict is anticipated between Stage 1 and Stage 2** beyond
this single, already-understood, same-outcome pricing hunk.

If, instead, Stage 1 is merged via squash or rebase (collapsing or rewriting the 16 commits into
different SHAs), this branch's shared-ancestry advantage would be lost at the git level — a fresh
`git merge-base` recalculation would then likely land back at `main`'s *pre-Stage-1* tip
(`e01a337`), and a subsequent Stage 2 merge/rebase would show the *entire* Project Takeoff diff
again as if it were new, even though the resulting file contents would still match. This would not
corrupt anything, but it would make the Stage 2 PR diff much larger and harder to review than
necessary. **Recommendation:** merge PR #361 into `main` as a plain fast-forward (not a squash or
rebase) specifically to preserve this branch's existing shared ancestry and keep Stage 2's future
diff scoped to its own actual changes.

### 8.6 PR #360 (Stage 2) after Stage 1 deployment

Once Stage 1 (PR #361) merges into `main`:

- If merged as a fast-forward (recommended, §8.5), PR #360's base (`main`) will have moved forward
  to include Project Takeoff's 15 original commits, which GitHub will recognize as already part of
  PR #360's own history — **PR #360's diff should automatically narrow to show only this branch's
  own Content Quality & Organic Growth commits**, not re-show Project Takeoff's changes as part of
  PR #360. No action should be needed on PR #360 itself for this to take effect; this session
  should re-verify it once Stage 1 has actually merged (recorded in the final deliverables report,
  Task 22, as a post-deployment check rather than something confirmed today).
- The one exception is the pricing-fix commit from PR #361 (not present in this branch's own
  history, since it was authored independently on `claude/project-takeoff-pricing-fix`) — per §8.5,
  this is expected to reconcile cleanly, but should be explicitly re-checked (a quick `git fetch` +
  `git merge-base` + targeted diff on the four pricing files) once Stage 1 has actually merged,
  rather than assumed to have resolved itself.
- **This analysis does not merge, rebase published history destructively, or force-push either
  branch.** PR #360 and PR #361 both remain open, draft, and unmerged. Both require consolidated
  owner review and explicit deployment authorization before either is merged or deployed, per §9.

### 8.7 Stage 2 revalidation — performed after Stage 1's actual deployment (2026-12-06)

Stage 1 (PR #361) was merged into `main` as commit `39b628251576f6387eae914485f88c318c7e5044`
(a real two-parent merge commit, not a fast-forward, squash, or rebase) and deployed to production
at `2026-12-06T01:38:31Z`, per the Stage 1 Production Deployment Directive v1.0. This is the
read-only Stage 2 revalidation that directive's §12 authorized.

**§8.5's prediction confirmed, with one nuance:** the merge was a real merge commit rather than a
fast-forward, so `git merge-base origin/main origin/claude/content-quality-organic-growth` now
resolves to `c76bcfc` (Project Takeoff's original tip) rather than the new `main` tip — the one new
pricing-fix commit and the merge commit itself are not literally ancestors of this branch. This
does not affect PR #360's own "Files changed" view (a three-dot diff from that same merge-base, so
it still shows only this branch's own commits) or its mergeability — **re-confirmed directly, not
assumed**: `gh api .../pulls/360` reports `mergeable: true, mergeable_state: "clean"` against the
live current `main`, and this session additionally ran the actual merge locally (a real merge of
`origin/claude/content-quality-organic-growth` into the real, current post-Stage-1 `origin/main`,
never pushed, deleted immediately after) — **zero conflicts**, confirmed by `git status` and a
search for conflict markers, with `site/pricing.html` resolving to the correct `$185/hr + $70/hr` /
`$255/hr combined` text exactly as predicted.

**Stage 1 functionality preserved:** `npx vitest run` against this real merged state —
**1,538/1,538 passing, 52 files**, identical to Stage 2's own standalone result. `npm run build`
completed cleanly.

**Pricing consistency:** confirmed correct in the merged result (above).

**New integration risks: none identified.** A search of `portal/src` and `portal/supabase` for
`geographic_qualification`, `get_flight_training_funnel_stats`, and `waitlist_submission_failures`
finds only the original Project-Takeoff-authored references this branch already inherited as
shared ancestry — Content Quality & Organic Growth never duplicated, shadowed, or independently
reimplemented any of Stage 1's new objects.

**Not performed, consistent with §12's read-only scope:** no merge, no deploy, no modification of
PR #360's actual content. The one documentation update in this section is itself the "updated
Stage 2 review report" §12 authorizes preparing.
