# Website Messaging Audit (P1-B4, plus the P1-B3 homepage-hierarchy question)

Full detail in `CURRENT_STATE_AUDIT.md` §9. This file is the old-vs-new messaging inventory the directive asks for.

## Already clean (verified by grep across `site/*.html`, not assumed from prior-sprint history)

| Check | Evidence |
|---|---|
| "January 2027" references | Zero hits anywhere in `site/`. "March 2027" appears 56× across pages. |
| Simulator-first / Redbird / FMX / AATD presented as a current offering | Zero. Every AATD/Redbird mention is either generic educational content explaining the FAA rule, or an explicit "no AATD" disclaimer (`pricing.html:64,327`; `index.html:99,569`; `programs.html:27,434`; `commercial-pilot-training.html:192`). |
| Aircraft fleet description | Fully consistent as Piper PA-28 Cherokee (N3939K, 1967, "under lease negotiation") across `fleet.html`, `about.html`, `programs.html`, `private-pilot-training.html`, `instrument-rating-training.html`, `commercial-pilot-training.html`, `index.html`, `flight-training-taylor.html`. No stale Cessna 172/C172 references. **Already matches this directive's stated current-fleet assumption exactly.** |
| Airport-location hedging | No "our airport/facility" overclaims found. All T74 references correctly hedged ("planning," "proposed," "preferred site, pending airport authorization," "targeting March 2027 subject to approval"). |
| Sitemap/robots | `sitemap.xml` present, correctly referenced in `robots.txt`; no staleness found in the sample checked (a full per-URL `lastmod`/JSON-LD `openingDate` sweep was not exhaustively re-run this pass — flagged as light residual risk, not a known defect). |

## Genuine, currently-live issues found (the only two worth backlog entries)

### 1. Pricing inconsistency between landing pages and the canonical pricing page
- `flight-training-austin.html:445`, `flight-training-hutto.html:170`, `flight-training-taylor.html:191,357` publish $185/hour aircraft + $75/hour instructor, correctly hedged as proposed/pending rates.
- `pricing.html:7,9,16,184` instead says Austin aircraft rates "will be announced when finalized."
- **This is a business decision, not a code fix** — either add the numbers to `pricing.html` or soften the three landing pages to match. See `EXECUTION_BACKLOG.md` COPY-01.

### 2. Homepage buries the in-person flight-school offer
- The entire homepage hero (badge, H1 "Train Beyond the Checkride," subhead, both CTA buttons, 3 of 4 stat tiles) is Apex-Advantage-only (the national digital product).
- The in-person Central Texas flight school gets exactly one small italic text line below the CTAs, quoted verbatim: *"Flying in the Austin area? In-person Part 61 training is planned for March 2027 — join the founding waitlist."* — a text link, not a button, with no visual weight.
- A first-time local visitor must read past the entire hero to find it. This directly confirms the P1-B3 problem statement with concrete evidence, not assumption.
- See `EXECUTION_BACKLOG.md` COPY-02 — needs a design/copy direction decision before implementation.

## Noted but not a defect (P2 opportunity only)

- DPE question-bank marketing copy says "300+" everywhere the count is mentioned; the live database has 400 Private Pilot + 64 Instrument questions. The claim is truthful, just conservative. No correction needed; could be updated to reflect current strength as a minor copy improvement.

## Scope note

This pass checked the 8 specific items the directive named plus the homepage-hierarchy question. It did not re-run an exhaustive sitewide crawl for every possible metadata/OG-tag/structured-data field across all ~53 pages — the sample checked (sitemap, robots, a representative set of pages) found nothing stale, but this is not an exhaustive guarantee for every page.
