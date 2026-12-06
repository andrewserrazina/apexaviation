# Conversion & SEO Plan

Branch: `claude/content-quality-organic-growth` (forked from `claude/project-takeoff`, not `main`)
Covers: Release A (Technical Integrity) and Release B (Educational Value & Conversion)

This document records the conversion-funnel and SEO/AI-discoverability reasoning behind the
Release A/B changes, so the owner can evaluate the *strategy*, not just the diffs. It does not
repeat the per-finding technical justifications already in `CORRECTION_REGISTER.md`.

---

## 1. Two funnels, deliberately kept separate

The 20-page priority set splits cleanly into two audiences with different jobs to do, and the
Release B work preserved that split rather than blending them:

- **National/Apex-Advantage funnel** — ACS Study Guide, Mock Oral Questions, Checkride Prep,
  Weight & Balance demo. Audience: any U.S. student pilot searching for exam-prep content,
  regardless of location. Conversion goal: get them into a $29–$129 digital/virtual product
  that needs no airport, no aircraft, and no local launch to deliver. These pages' SEO value is
  independent of the Taylor/Austin launch timeline and should keep growing whether or not the
  aircraft lease finalizes.
- **Local/Austin-Taylor funnel** — Homepage, Private Pilot Training, Flight Training Taylor,
  Programs, About, Jobs. Audience: prospective in-aircraft students in the Austin metro.
  Conversion goal: waitlist signups and founding-student expressions of interest ahead of the
  conditional March 2027 launch, built on transparent cost/timeline framing rather than
  overstated certainty.

Mixing these (e.g., implying the ACS Study Guide depends on the Austin launch, or implying
Checkride Prep is a local-only service) would understate the reach of the digital products and
overstate the reach of the physical ones. Every Release B page was checked against which
funnel it belongs to before editing.

## 2. Conversion changes by page

| Page | Primary conversion goal | What changed and why |
|---|---|---|
| Homepage (`index.html`) | Waitlist signups; trust in the founder/business story | Softened guaranteed-instructor and no-conflict overclaims (removes friction from a skeptical reader who'd bounce on an unbelievable claim); founder section rewritten to represent the whole current business instead of a narrow IFR-recurrent framing, which previously undersold the breadth of what Apex actually offers |
| Private Pilot Training | Waitlist signups; budget-objection handling | Added a costed, explicitly-illustrative training-budget table — the single biggest unaddressed conversion blocker for this page type is "I don't know what this actually costs," and prior copy had no number at all. Added "never flown / transferring" tracks so two different visitor intents each get a clear next step instead of one generic CTA |
| Flight Training Taylor | Waitlist signups; local credibility | Added airport-manager positive signal and a transferring-student section; reworded unconfirmed items so the page reads as transparent rather than evasive about what's not yet locked down |
| ACS Study Guide | Organic search ranking; national funnel conversion (Apex Advantage) | Expanded from a thin overview into a genuinely citable reference (full 12 Areas of Operation, two worked examples with real ACS codes, AKTR cross-reference) — this is the single highest-leverage SEO page in the set because "private pilot ACS study guide" is a high-intent, evergreen query with real competition; thin content was the main reason it wasn't ranking on its apparent search potential |
| Mock Oral Questions | Organic search ranking; national funnel conversion | Same logic: expanded from 11 to 23 questions across 4 new categories, which both broadens long-tail query coverage (specific DPE-question phrasing) and gives returning visitors more reason to treat the page as a living resource rather than a one-time read |
| Weight & Balance | Lead capture via genuine utility; trust | The prior page claimed "interactive" but was a static table — a visitor who tries to use it and finds it's not interactive loses trust in every other claim on the site. Made it genuinely interactive and reusing the verified calculation engine removes that specific credibility risk |
| Checkride Prep | National funnel conversion ($29 digital product) | Added one real sample question pulled directly from the live question bank — concrete proof of product quality beats generic marketing copy for a low-price, high-trust-sensitivity digital purchase |
| Programs | Clarity for both funnels; reduces bounce from confused visitors | Separated available-now bookable services from Mar-2027-planned programs into distinct sections — a visitor evaluating "what can I actually buy today" previously had to parse per-card badges across two sections to figure that out |
| About | Trust; brand coherence | Added the previously-missing explanation of the Apex Aviation/Apex Advantage relationship — a returning or cross-linking visitor had no way to understand why both names appear on the site |
| Jobs | Future-hiring signal, labor-market credibility | Added the Taylor CFI posting marked "Not Yet Hiring" with explicit unconfirmed terms, rather than either omitting Taylor hiring entirely or overstating it as an open role |

## 3. SEO/AI-discoverability changes

- **Metadata currency**: every page with materially expanded content got its meta description,
  OG/Twitter tags, and (where present) JSON-LD `dateModified` updated to match the new content,
  so search engines and AI answer engines re-crawl and re-index rather than serving stale
  summaries of the old, thinner versions.
- **Structured citability**: the ACS Study Guide and Mock Oral pages now contain real, specific,
  attributable facts (exact ACS codes, exact tolerances, exact regulation numbers) rather than
  generic paraphrase — this is the content AI answer engines (and human readers scanning for a
  specific fact) actually quote and link back to, versus generic "study hard for your checkride"
  copy that gets summarized without attribution.
- **No URL/canonical changes were made.** The one apparent opportunity (an `.html`→extensionless
  redirect rule) was investigated and found to already be handled at the Cloudflare Pages
  platform level — see `CURRENT_STATE_AUDIT.md` §34 for the full investigation and the mistake
  it corrected.
- **Reading-time labels were updated** on the ACS Study Guide (6→18 min) and Mock Oral Questions
  (8→20 min) pages to match their actual new length — an inaccurate reading-time label is a
  small but real trust/SEO signal (bounce-rate risk if the actual time doesn't match the
  promise).
- **Internal linking**: no new cross-links were added sitewide in this pass beyond what's
  already documented per-page above; a full internal-linking audit is scoped to Release D.

## 4. What this plan deliberately does not do

- **No pricing changes (at the time this section was written).** Publicly advertised pricing
  ($185/$75/$260 aircraft/instruction/combined rates; $55/hr Private Instruction; $29 Checkride
  Prep System; $129 Live Mock Oral) was unchanged throughout Release A and B, per the owner's
  explicit instruction not to change advertised pricing without approval. The internal planning
  assumption at that time ($185+$70=$255/hr) was used only to confirm the public $260 combined
  rate still held as a reasonable public figure — it was not published anywhere.
  **Update (Final Owner Remediation Directive v1.0):** the owner has since explicitly approved
  publishing that previously-internal rate — public pricing is now $185/hr aircraft, $70/hr
  instruction, $255/hr combined. See `CORRECTION_REGISTER.md`'s pricing-audit entries for the full
  change record; this section is left as originally written to preserve what was true at the time.
- **No lease economics published.** The business-fact update instructed that confidential
  aircraft lease economics not be published; none of the Release B pages reference specific
  lease dollar amounts.
- **No fabricated specificity.** Every number added (question-bank counts, sample questions,
  budget estimates) was either pulled directly from a live, authoritative source (the production
  `dpe_questions` table, the current ACS) or explicitly labeled as an illustrative estimate
  derived from a cited regulatory minimum — never invented.

## 5. Deferred to later releases

- Release C: expand simulator-hours, scenario-based-training, go-around, IPC, Central Texas
  weather, and airport-guide articles into deeper educational-authority resources; add an Austin
  Class C instructional airspace diagram.
- Release D: sitewide metadata/internal-linking/canonical audit, broader readability pass, final
  regression sweep. Also carries the one Release B finding that's sitewide in scope rather than
  page-scoped: the footer "Quick Links" block's `programs#learning` anchor is labeled "Checkride
  Prep" across ~38 pages, which is now a looser match than before the Programs page reorganization
  (see `CORRECTION_REGISTER.md`, finding PROG-03) — recommend retargeting it to the new
  `programs#available-now` anchor, pending owner confirmation since it touches a shared block
  repeated across most of the site.
