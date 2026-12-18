# SEO04 — Internal Link Inventory, Clusters, and Changes

Crawled all 60 current sitemap URLs (reused/extended the SEO01 crawler; fixed a bug where it dropped any `href="...#fragment"` link entirely — e.g. every `#book` CTA — undercounting real contextual links to Private Instruction). Boilerplate = any URL linked from ≥75% of pages (the shared nav/footer); everything else counted as contextual.

## A. Key findings (before)
- **No broken links or redirect hops** — all 60 URLs return 200 directly; SEO02's `mock-oral-giveaway.html` fix still holds.
- **True orphans** (unreachable from the homepage by any link path): `apex-advantage-airspace-mastery`, `mock-oral-giveaway`, `mock-oral-giveaway-rules`. The giveaway pages are intentionally campaign-only (reached via ads/email); airspace-mastery was a genuine gap — fixed (see below).
- **Deep pages**: `private-pilot-acs-study-guide` (depth 5), `weight-balance` (depth 4), `readiness-assessment` (depth 3) — all reachable, just far from the homepage in clicks.
- **Thin contextual linking**: `blog-carburetor-icing-warm-weather` (1), `flight-training-elgin` (3), `apex-advantage-checkride-binder` (1), `dpe-questions` (4 before), `weight-balance` (4).
- **Apex Advantage Private Instruction** showed as "boilerplate" (nav/footer link on every page) under the strict 75% rule, which masked that 8 of the Cluster 3 articles *also* link it contextually in their own CTA — confirmed via direct grep, not miscounted as absent.

## B. Content clusters (hub selection based on actual content)
1. **Private Pilot Checkride Prep** — hub: **Private Pilot ACS Study Guide** (broadest reference, already links out to Checkride Prep/Mock Oral/Readiness Assessment). Commercial: Checkride Prep → Mock Oral.
2. **Aircraft Systems** — hub: **Apex Advantage Systems Lab**. Only the pitot-static module is released; every new link added below says so explicitly, none implies engine/carburetor/diagnostic modules are public.
3. **Flight Proficiency/ADM** — commercial: Private Instruction → Mock Oral. Already well cross-linked; verified via grep that 8 articles link Private Instruction (see above).
4. **Central Texas Training** — commercial: waitlist. Conditional March 2027 language preserved everywhere touched; no retired doorway pages recreated.

## C/D. Links added (7, across 5 files — fewer than the 15–30 target range because the audit found most high-value links already present; forcing more would be mechanical, not genuinely valuable)
| File | Link added | Why |
|---|---|---|
| `index.html` | → Systems Lab (in the "what's available now" FAQ answer) | Homepage had zero Systems Lab visibility |
| `blog-private-pilot-checkride-readiness.html` | → ACS Study Guide | Cluster-1 article lacked the hub link |
| `dpe-questions.html` | → ACS Study Guide, → Oral Exam Prep | Thin (4) cluster-1 page, no hub link |
| `blog-flying-austin-class-c-airspace-guide.html` | → Airspace Mastery, → Taylor training | Fixes the Airspace Mastery orphan; local-article→local-page |
| `blog-central-texas-weather-for-pilots.html` | → Taylor training | Local-article→local-page |

`checkride-prep.html` and `apex-advantage-checkride-binder.html` were deliberately **not** touched: both are tight, conversion-optimized landing pages with no article body, and forcing a link into their final-CTA sections risked exactly the "excessive CTA density"/"forced cross-linking" this task told me to avoid. Flagging as a remaining opportunity, not done here.

## F. SEO03 cohort
No SEO03 page (simulator hours, weight-balance, go-around, scenario-based training, ACS study guide, oral exam prep) had its title, description, heading, or instructional content touched. The only inbound change *to* that cohort was a new link *from* `blog-private-pilot-checkride-readiness.html` and `dpe-questions.html` *to* `private-pilot-acs-study-guide.html` — both dated 2026-12-10, both additive inbound links only, not a cohort-page edit itself.

## G. Verification
- Tag-balance and JSON-LD parse checks pass on all 5 modified files.
- All 5 new link targets return live HTTP 200.
- No canonical tags touched anywhere.
- No analytics/conversion code touched; REC01's recruitment-conversion isolation and all customer conversion events are untouched.
