# Project Takeoff Integration Analysis

Prepared as part of Release D, per the directive's explicit ask to "establish the exact branch
ancestry and dependencies... identify overlapping changes... verify that both funnels remain
functional... confirm no production behavior is unintentionally removed... prepare a recommended
merge sequence." This is a read-only analysis — no files were changed as part of this report.

## 1. Branch ancestry — the key finding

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
