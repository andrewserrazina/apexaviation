# Release Notes — Content Quality & Organic Growth Initiative

Branch: `claude/content-quality-organic-growth` (forked from `claude/project-takeoff`, which
remains unmerged — this branch does not conflict with or duplicate its homepage/pricing work)

**Status: Release A, Release B, Release C, and Release D implementation-complete, pending
consolidated owner technical review. Not merged. Not deployed.** See
`FINAL_REVIEW_PACKAGE.md` for the full Release A–D consolidated summary.

**Update (Final Owner Remediation Directive v1.0, 2026-12-05):** the owner has since reviewed this
package, recorded several decisions (including a public pricing change — see note below), and
authorized a bounded final remediation pass. A draft pull request (**PR #360**) now exists for this
branch against `main`, and a second draft pull request (**PR #361**) carries the Project Takeoff +
pricing-fix Stage 1 release candidate. The deployment strategy is now **staged**: Project Takeoff
(Stage 1) reviewed and released first, this initiative (Stage 2) second. Full detail in
`FINAL_REVIEW_PACKAGE.md`'s own remediation-phase addendum and `PROJECT_TAKEOFF_INTEGRATION.md` §8.
This note is added here rather than rewriting the Release A–D record below, which remains exactly
as it was written at the time.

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
target throughout. **At the time of Release B, public pricing was not changed anywhere** ($185/hr
aircraft, $75/hr instruction, $260/hr combined; $55/hr Private Instruction; $29 Checkride Prep
System; $129 Live Mock Oral) — the internal planning assumption at that time ($185+$70=$255/hr)
was used only to confirm the public combined rate still held, and confidential lease economics
were not published anywhere.

**Update (Final Owner Remediation Directive v1.0):** the owner has since formally approved the
rate change this paragraph originally only used as an internal check — public pricing is now
$185/hr aircraft, **$70/hr instruction, $255/hr combined** (down from $75/$260), applied across
`pricing.html` and all three flight-training city pages that state it. Apex Advantage product
pricing ($55/$29/$129) is unchanged. See `CORRECTION_REGISTER.md`'s pricing-audit entries and
`PROJECT_TAKEOFF_INTEGRATION.md` §8.2 for the full detail, including the matching fix applied to
Project Takeoff's own branch so a staged Stage 1 release doesn't publish the superseded figures.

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

## Release C — Educational Authority Expansion

Scope: per the directive's explicit focus list (private pilot training/checkride prep, instrument
training/proficiency, scenario-based ADM, cost/timeline guidance, Central Texas weather/airspace/
airports, common misconceptions), prioritized by existing organic performance among the candidate
articles, with the two explicitly-authorized shared-component corrections folded in first.

1. **Shared component corrections** (explicitly authorized): fixed the PROG-03 sitewide footer
   link-label mismatch (36 files) and the sitewide low-contrast micro-copy convention on 27 public
   pages — both previously flagged backlog items from Release B.
2. **Simulator-hours article** (highest Release C organic performance, 714 impressions): added the
   full BATD/AATD/FTD/FFS device-credit comparison table and the §61.65(j) combined-cap explanation
   with three worked examples.
3. **IPC article**: resolved the Release A IPC-05 backlog item with the exact, verbatim
   FAA-S-ACS-8C Appendix 1 device-eligibility rule (a BATD cannot be used for any part of an IPC);
   added a three-stage worked §61.57(c)/(d) currency timeline.
4. **Go-around article**: replaced vague stabilized-approach language with the Airplane Flying
   Handbook's actual 7-element criteria, decision altitudes, and the three cardinal go-around
   principles (Power/Attitude/Configuration).
5. **Scenario-based training article**: added the precise ACS Knowledge/Risk-Management/Skills
   task structure and a second, private-pilot-level worked scenario.
6. **Central Texas weather article**: resolved WX-04/WX-05 (NTSB datalink-weather-lag finding, AIM
   20 NM thunderstorm-avoidance figure); added a seasonal reference table and a worked planning
   scenario.
7. **Austin Class C airspace guide**: resolved CLASSC-05/06/07 (Mode C veil extends to 10,000 ft,
   glider/balloon exception, §91.117 speed limits); added the instructional cross-section diagram
   the original directive specifically requested.
8. **Austin airport guide**: resolved AIRPORT-11 (dated disclaimer); expanded Taylor Municipal
   (T74) coverage to match other airports' depth; added a side-by-side comparison table.
9. **Private pilot timeline article**: added the full §61.109(a) hour breakdown, linked to the
   existing illustrative budget table rather than duplicating cost figures, and added a "Common
   Misconceptions" section.
10. **Checkride readiness article**: reviewed in full — already strong going in; one light citation
    fix (hyperlinked and explained the existing §91.213 reference).

## Release D — Final Integration and Validation

1. **Project Takeoff integration analysis**: established via `git merge-base` that this branch is
   a strict linear superset of both `main` and `claude/project-takeoff` — there is no divergence to
   reconcile. Verified pricing consistency and lead-capture/CRM non-interference directly. See
   `PROJECT_TAKEOFF_INTEGRATION.md`.
2. **SEO/structured-data audit**: fixed stale `sitemap.xml` lastmod dates (20 pages) and 13
   over-length meta descriptions; verified canonical URLs, JSON-LD validity, indexability, and
   robots.txt all already correct. See `SEO_STRUCTURED_DATA_AUDIT.md`.
3. **Final consolidated validation**: production build (clean), lint (no new warnings), the 8
   lead-capture/attribution/checkout/auth test files specifically (122/122, isolated/mocked
   clients), full internal-link validation (57 paths, zero broken), and a fresh accessibility sweep
   that caught and fixed two new contrast regressions this session's own Release C content
   introduced. See `VALIDATION_REPORT.md` §7.
4. **Final owner review package**: see `FINAL_REVIEW_PACKAGE.md` and
   `DEPLOYMENT_AND_ROLLBACK_PLAN.md`.

## Documentation index

- `CURRENT_STATE_AUDIT.md` — recalculated GSC baseline, scope, prior-sprint findings
- `CORRECTION_REGISTER.md` — the full per-finding register (Release A, B, C, D)
- `FAA_REFERENCE_REGISTER.md` — authoritative sources used, with access method and date checked
- `CONVERSION_AND_SEO_PLAN.md` — funnel strategy and per-page conversion/SEO reasoning
- `SEO_STRUCTURED_DATA_AUDIT.md` — Release D SEO/structured-data/sitemap audit
- `PROJECT_TAKEOFF_INTEGRATION.md` — branch ancestry, overlap analysis, recommended merge sequence
- `VALIDATION_REPORT.md` — test suite, console/visual/accessibility/link validation results (A–D)
- `RELEASE_NOTES.md` — this document
- `FINAL_REVIEW_PACKAGE.md` — the consolidated executive summary for owner review
- `DEPLOYMENT_AND_ROLLBACK_PLAN.md` — production deployment and rollback plan
