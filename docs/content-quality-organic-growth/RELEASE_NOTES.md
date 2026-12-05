# Release Notes — Content Quality & Organic Growth Initiative

Branch: `claude/content-quality-organic-growth` (forked from `claude/project-takeoff`, which
remains unmerged — this branch does not conflict with or duplicate its homepage/pricing work)

**Status: Release A and Release B implementation-complete, pending consolidated owner technical
review. Not merged. Not deployed.**

---

## Release A — Technical Integrity (10 pages)

Scope: corrected regulatory, procedural, and factual errors across the highest-traffic pages
(recalculated baseline: 124 clicks / 7,892 impressions / 1.57% CTR across the 20-page priority
set), verified against eCFR, the current Private Pilot ACS (FAA-S-ACS-6C), current AIM, FAA
handbooks, and current aeronautical data — never against memory or assumption.

Representative fixes (full list with sources in `CORRECTION_REGISTER.md`):

- §61.56/§61.57(d) flight-review/IPC conflation corrected (homepage, multiple instances)
- Density altitude formula corrected from a flat 15°C ISA assumption to the pressure-altitude-
  adjusted formula, in both the gated Weight & Balance calculator and the downloadable worksheet
- KHYI ILS Rwy 13 minima corrected (200 ft / ¾ SM, not ½ mile); KAUS runway numbering corrected
  (18L/36R, 18R/36L — the 17L/35R designation hasn't existed since the ~2020 renumbering)
- Austin Class C regulatory-shelf-vs-procedural-outer-area distinction corrected (10 NM
  regulatory shelf vs. 20 NM AIM Outer Area, not one 20 NM regulatory shelf)
- Removed an unverifiable, incorrect sector-frequency table rather than publish unverified
  replacement numbers
- Removed unsupported "most popular GA airport in the metro" superlative
- Removed tone/blame-framing language implying specific accident causation
- A false-positive "§34 URL consolidation" fix was caught by the test suite before it shipped,
  reverted, and documented — Cloudflare Pages already handles `.html` → extensionless redirects
  at the platform level; no `_redirects` change was needed or made

## Release B — Educational Value & Conversion (8 pages, in directive-specified priority order)

Updated business facts applied throughout: aircraft lease terms are negotiated in principle but
not yet executed (dependencies on aircraft acceptance, airport authorization, and insurance
remain explicitly unconfirmed everywhere this appears, sitewide); minimum pre-launch objective
of 5 committed recurring flight students by late February 2027; March 2027 remains a conditional
target throughout. **Public pricing was not changed anywhere** ($185/hr aircraft, $75/hr
instruction, $260/hr combined; $55/hr Private Instruction; $29 Checkride Prep System; $129 Live
Mock Oral) — the updated internal planning assumption ($185+$70=$255/hr) was used only to confirm
the public combined rate still holds, and confidential lease economics were not published
anywhere.

1. **Homepage** — softened guaranteed-same-instructor and no-scheduling-conflict overclaims;
   reworded the flight-training CTA banner (preferred site → proposed operating base; founding
   pricing → transparent costs/complimentary consultation); rewrote the founder-narrative section
   to represent the full current business rather than a narrow recurrent-IFR framing.
2. **Private Pilot Training** — added a "Where You'd Train" section (Taylor-first), a "What a
   Lesson Looks Like" section, an explicitly-illustrative training-budget table
   (~$18,100 total, derived from the regulatory 10-hour solo minimum already stated on the page,
   not an invented split), a "Never Flown Before? Transferring?" section, and a complimentary-
   consultation callout.
3. **Flight Training Taylor** — added an airport-manager positive signal, an insurance line and
   reworded "what remains unconfirmed" items, a transferring-student section, and a
   complimentary-consultation line.
4. **Private Pilot ACS Study Guide** — expanded from a thin overview into a genuinely citable
   reference: current edition/date with FAA link, all 12 Areas of Operation, Area I's 9 Tasks,
   two full worked examples with real ACS codes and tolerances (including the Vy +10/-5 knot
   tolerance), an AKTR-to-ACS-code cross-reference section, 4 new sample questions, an expanded
   study checklist, and a "common mistakes" section with an explicit non-exhaustiveness
   disclaimer. Reading time updated 6→18 min to match.
5. **Private Pilot Mock Oral Questions** — expanded from 11 to 23 questions, adding 4 new
   categories (Airworthiness, Weight and Balance, Aerodynamics, Risk Management &
   Decision-Making) with a richer 5-part answer format for the new questions. Reading time
   updated 8→20 min.
6. **Weight & Balance public demonstration** — replaced a static table that was falsely labeled
   "interactive" with a genuinely interactive demo, reusing the gated calculator's verified
   calculation engine (extracted into a new shared module, `site/wb-calc-core.js`) rather than
   duplicating the math; added a pressure/density-altitude mini-calculator.
7. **Checkride Prep** — added a real sample question pulled directly from the live production
   question bank (not written from scratch), formatted to match the page's existing visual
   language.
8. **Programs, About, Jobs**:
   - *Programs*: corrected the ambiguous "Checkride Prep" card (traced its actual CTA
     destination to Private Instruction rather than guessing), added the two previously-missing
     real digital products (Checkride Prep System $29, Live Mock Oral $129) to the page, then
     reorganized the page's four-available-now offerings into a single "Available Right Now"
     section placed first, leaving the remaining sections as clean, fully-planned (Mar 2027)
     groupings — without breaking any of the ~38 sitewide footer links into this page's section
     anchors.
   - *About*: removed the narrow instrument-recurrent-only framing and two unsupported
     generalizations about other pilots from the hero, body copy, and founder bio; added a
     previously-absent explanation of the Apex Aviation / Apex Advantage relationship.
   - *Jobs*: added a second position card for a future Taylor-based CFI role, explicitly marked
     "Not Yet Hiring" with unconfirmed employment type, compensation, and start date.

## What's deliberately unchanged

- No pricing changes anywhere, public or implied, beyond what's listed above.
- No lesson content, branding, logos, colors, fonts, or product names changed — only factual
  accuracy, structure, and conversion copy.
- No production database writes — all database interaction was read-only verification.
- No merge, no deploy. This branch has not been merged into `main` or `claude/project-takeoff`.

## Known limitations / carried-forward items

- A handful of "requires owner decision" items remain open in `CORRECTION_REGISTER.md` (tone
  items on Private Pilot Training and IPC content; the `fleet.html` aircraft-model
  inconsistency; the sitewide footer link-label finding PROG-03; the sitewide low-contrast
  micro-copy convention noted in `VALIDATION_REPORT.md` §4).
- Release C (Educational Authority expansion — simulator-hours, scenario-based-training,
  go-around, IPC, Central Texas weather, airport-guide articles, and an Austin Class C
  instructional diagram) has not been started.
- Release D (final sitewide metadata/internal-linking/canonical pass, broader readability pass,
  final regression sweep) has not been started.
- A manual screen-reader/keyboard-navigation pass was not performed; automated `axe-core`
  scanning was, and is documented in `VALIDATION_REPORT.md`.

## Documentation index

- `CURRENT_STATE_AUDIT.md` — recalculated GSC baseline, scope, prior-sprint findings
- `CORRECTION_REGISTER.md` — the full per-finding register (Release A and B)
- `FAA_REFERENCE_REGISTER.md` — authoritative sources used, with access method and date checked
- `CONVERSION_AND_SEO_PLAN.md` — funnel strategy and per-page conversion/SEO reasoning
- `VALIDATION_REPORT.md` — test suite, console/visual/accessibility/link validation results
- `RELEASE_NOTES.md` — this document
