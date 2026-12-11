# Phase C — Landing Page and Conversion Strategy Review

**Date:** 2026-12-06
**Scope:** Phase 5 of the Marketing Activation directive. Reviews message-to-ad consistency,
pricing/geo/launch-status clarity, mobile usability, CTA/form friction, and trust signals on the
pages any FT01/FT02 campaign would actually send traffic to. **No landing page was created, and no
production change was made.** Reviewed against **live production** (`origin/main`, post-Stage-1),
not the unmerged `claude/content-quality-organic-growth` (PR #360) branch, since that is what real
ad traffic hits today — PR #360's further-refined copy is noted separately where relevant, per the
directive's instruction to flag that overlap.

---

## 1. Message-to-ad consistency — one genuine, previously undocumented defect found

**`site/pricing.html`'s own `<meta name="description">` and `<meta property="og:description">`
contradict the page's own visible body content, in live production right now.**

| Element | Live text |
|---|---|
| `<meta name="description">` / `og:description` | "...Austin aircraft rates **will be announced when finalized**, targeting a March 2027 launch." |
| Page body (hero + stat card, same page) | "$185/hr + $70/hr... **Proposed rates for planning purposes, not finalized**" — the actual figures, hedged but stated. |

This is exactly the class of defect Phase 5 exists to catch: whatever text appears in a Google
search snippet, a Google/Meta ad preview pulling from this page's metadata, or a social share card
tells a prospective click-through the rates are being withheld — then the page itself immediately
shows the rates. `COPY-01` (`EXECUTION_BACKLOG.md`) fixed the **body** copy to state the figures
months ago; the **meta tags** were never updated in the same pass and have carried the stale claim
into production since. This was not previously flagged in any Project Takeoff document — confirmed
by re-reading `COPY-01`'s own file list (`site/pricing.html` body edits only) and by grepping
`WEBSITE_MESSAGING_AUDIT.md`, which reviewed the pricing *inconsistency between pages*, not a
page's own meta tags against its own body.

**No fix is applied in this document or this phase** — per the directive, Phase 5 identifies and
documents, it does not implement. This is the single most concrete, ready-to-fix item this review
surfaces, and belongs on whatever future pass is authorized to touch `site/pricing.html` again.

Every other page checked (`flight-training-taylor.html`, `flight-training-austin.html`,
`flight-training-hutto.html`) has internally consistent meta/body messaging — the planned-opening,
pending-approval, and March 2027-as-target language matches between `<meta>` tags and visible copy
on all three.

## 2. Pricing / geo / launch-status clarity

**Strong and consistent across the three flight-training landing pages, in production today:**

- All three state the identical $185/hr aircraft (fuel included) + $70/hr instruction = $255/hr
  combined figures, identically hedged as "proposed," "planning estimate," or "not finalized."
- All three correctly hedge the opening timeline as "March 2027 — planning target, not a
  confirmed/guaranteed date," and correctly hedge the Taylor Municipal Airport (T74) location as
  "preferred/proposed site, pending airport authorization" rather than an operating base.
- The Taylor page in particular (`flight-training-taylor.html`) carries a dedicated "What Remains
  Unconfirmed" section listing exactly which pieces (formal authorization, aircraft lease, ramp
  space, opening date, final rates) are still open — a clarity practice worth preserving, not just
  tolerating, in any future page.
- Hutto's page correctly distinguishes the one thing genuinely live today (Apex Advantage virtual
  instruction, $55/hr) from the proposed in-person offering, in the same sentence, every time it's
  mentioned.

**Not yet live, noted for awareness (PR #360, unmerged, no action requested):** the draft branch
further strengthens the Taylor page's hedging — an airport-manager informal indication of fit
(explicitly marked "not the same as a confirmed location"), more specific aircraft-lease status
("terms negotiated in principle, pending final execution and aircraft acceptance" rather than the
live page's plainer "under lease negotiation"), and a new "Transferring from Another School?"
section. These are refinements to an already-clear baseline, not corrections to a misleading one —
their absence from production today is not, on its own, a conversion-readiness defect.

## 3. Mobile usability

- All three pages carry a correct `<meta name="viewport" content="width=device-width,
  initial-scale=1.0">` tag — the baseline requirement for mobile rendering is present.
- **No new mobile-rendering verification was performed in this pass.** The most recent actual
  mobile check on record is the Phase B Playwright screenshot verification at 390px width for the
  homepage's flight-training banner and waitlist perks list (`IMPLEMENTATION_STATUS.md` §8),
  already disclosed there as covering only those two sections, not the Taylor/Austin/Hutto pages'
  full layouts. This review does not re-run that check or extend it — doing so would require
  launching a browser against the live pages, which is reasonable future work but outside what a
  documentation-only phase performs. **Flagged as an open verification gap, not asserted as either
  passing or failing.**

## 4. CTA / form friction

- **Form fields are already low-friction.** All three waitlist forms require only `firstName`,
  `lastName`, and `email`; `trainingGoal`, `targetStartMonth`, and the rates-acceptance selector are
  present but not marked `required` — consistent with the directive's general preference for
  minimizing friction on a pre-launch waitlist, and already matching best practice without any
  change needed.
- **CTA copy is consistent but not identical across pages**, which is appropriate given each page's
  distinct framing (Taylor: "Join the Taylor flight training waitlist"; Austin: "Founding Member
  Waitlist" eyebrow; homepage: "Explore Flight Training" / "Join the Founding Waitlist" per
  `COPY-02`). No mismatched destination or broken CTA link was found in the pages checked.
- **No payment or scheduling friction exists at all today**, because no paid or bookable product
  exists yet in this funnel (`SCHED-01` unimplemented) — the entire funnel's only ask is the
  waitlist form itself. This is a structural simplicity, not a gap, for this stage of the business.

## 5. Trust signals

**This is the one area with a real, structural gap worth naming plainly: there are essentially no
third-party trust signals on any of the three flight-training pages.** No student testimonials, no
published review-platform rating, no visible CFI certificate number or named credential beyond "a
CFI's take" framing and the instructor's first name, no safety-record statement, no "as seen in" or
local-partnership badge. This is not a copywriting oversight to "fix" by adding something — **the
business does not yet have paying flight-training students, so there is nothing genuine to cite
yet**, and inventing any of the above would violate this initiative's standing rule against
fabricated trust claims. It is named here as a structural reality any FT01/FT02 campaign must be
planned around: early traffic will land on a page that is honest about being pre-launch and
necessarily light on social proof, which argues for ad copy and landing expectations that sell the
founding-member/early-access framing itself (already the existing strategy, per `COPY-03`) rather
than implying an established, proven track record that doesn't exist yet. This observation directly
feeds Phase 4's creative concepts (owner's own flight footage substituting for third-party proof)
and should inform Phase 3/4's ad copy compliance review (no implied operating history).

## 6. Summary table

| Area | Finding |
|---|---|
| Message-to-ad consistency | **One real defect found**: `pricing.html` meta/og description contradicts its own body on live production. Not fixed this pass. |
| Pricing/geo/launch-status clarity | Strong, already consistent across all three pages in production. |
| Mobile usability | Viewport meta present; no new rendering verification performed this pass — open gap, not a known failure. |
| CTA/form friction | Already low-friction; no issue found. |
| Trust signals | Structural gap (no social proof exists yet) — named as a planning constraint, not something to fabricate or fix here. |

## 7. What this document does not do

- Does not edit `site/pricing.html` or any other page.
- Does not run a new mobile-rendering or accessibility test.
- Does not create any new landing page.
- Does not make a go/no-go recommendation — that belongs in `FINAL_OWNER_REVIEW_PACKAGE.md`.

---

**Train Beyond the Checkride.**
