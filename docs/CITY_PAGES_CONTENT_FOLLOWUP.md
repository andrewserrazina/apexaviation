# City pages: unique-content follow-up

Status as of 2026-11-30 (PR #351). Seven geographic pages remain after the
consolidation: Austin (flagship), Taylor, Hutto, Round Rock, Georgetown,
Pflugerville and Elgin. Austin and Taylor are already original. This brief
covers the other five pages, plus a light pass on Taylor.

## How duplication was measured

Main-content text with city names neutralized, compared as 6-word shingles.
"Shared" is the share of a page's text that also appears on another
retained city page.

| Page | Words | Shared with any other page | Closest match | Index status |
|---|---|---|---|---|
| Austin | 1,870 | 2% | Taylor | indexed |
| Taylor | 1,746 | 11% | Hutto | indexed |
| Hutto | 951 | 27% | Round Rock (23%) | indexed |
| Round Rock | 853 | 33% | Pflugerville (30%) | indexed |
| Georgetown | 836 | 33% | Hutto (25%) | indexed |
| Pflugerville | 801 | 34% | Round Rock (31%) | indexed |
| **Elgin** | **338** | **64%** | Georgetown (62%) | **noindex, follow** (temporary) |

The rule used for "substantially duplicative": more than 50% shared, or
fewer than 300 words of unique text. Only Elgin crosses it. If you want a
stricter line, at 30% shared Round Rock, Georgetown and Pflugerville would
also be noindexed.

Most of the shared text is the same four sections on every page: the
"Planned — Pending Airport Approval" service cards, Brief/Fly/Debrief,
"Ready to Get Started?" and Related Resources. The cards and steps are fine
as shared components; the goal is to make the **city-specific body** carry
the page.

## What every rewrite must keep

- Status language: in-person training is **planned at Taylor Municipal
  (T74), subject to airport authorization and operational readiness**;
  March 2027 is a planning target; no flight lessons are available yet.
  Never "provides", "offers" or "trains" in the present tense for flying.
- Live offers stated exactly as the catalog has them: free portal; $29
  Private Pilot Checkride Prep System (300+ Private Pilot questions);
  $55/hr Private Instruction; $129 Private Pilot Mock Oral ($179 with
  recheck).
- Link to the Austin page for metro-level context instead of repeating it.
- Verify any airport fact against the current FAA Chart Supplement (or
  AirNav, which republishes it with an effective date), and record the
  effective date in the PR.

## Per-page angle (what only that page can say)

Facts marked *verify* are not yet confirmed.

**Hutto** (951 words, 27% shared). The nearest town to T74: Hutto is next
door to Taylor on US 79. Angle: the shortest commute of any market, and
what a realistic weekday-evening lesson looks like. Add: route and typical
drive (*verify* with a maps check at lesson-hour times), and Hutto's growth
and the Samsung corridor (cite a source).

**Round Rock** (853 words, 33% shared). The existing "commuting market"
angle is good; deepen it. Round Rock has no public-use airport of its own.
Compare honestly: KGTU and KEDC are towered and closer; T74 is non-towered
with less traffic. Add: drive via US 79 east (*verify*), and who T74 suits
versus a KEDC school.

**Georgetown** (836 words, 33% shared). Georgetown already has a towered
airport (KGTU: tower 0700–2200 per AirNav, eff. 26 Nov 2026). Angle: why a
Georgetown resident might still choose T74 (non-towered pattern work early,
then KGTU as a towered training stop), and the owner-pilot IPC and flight
review audience. Add: KGTU as a planned cross-country or towered-ops stop.

**Pflugerville** (801 words, 34% shared). KEDC is effectively
Pflugerville's local airport (12 mi NE of Austin; tower 0700–2200; Rwy
13/31 6,025 ft). The current "real local airport, and why it isn't Apex's"
angle is the right one. Add: Class C proximity (the outer ring is 2,100–4,500
ft MSL from 5 to 10 NM of KAUS, per 89 FR 92792) and how training would
use KEDC deliberately later.

**Elgin** (338 words, 64% shared; noindexed). Needs a near-complete
rewrite to at least 700 words of Elgin-specific text. The current page
claims Elgin is "30-40 minutes from Austin-Bergstrom (KAUS) and Taylor
Municipal" and mentions "Smithville Municipal" nearby; *verify* both or
remove them. Angle: east-of-Austin residents (US 290, SH 95 north to
Taylor, *verify*), how the drive compares with heading west into Austin
traffic, and Bastrop County context.

**Taylor** (already original). Light pass only: make sure its status
wording matches the Austin page, and link to Austin for metro context.

## Lifting Elgin's noindex

1. Rewrite to at least 700 words, with less than 25% shared (re-run the
   shingle check).
2. Remove `<meta name="robots" content="noindex, follow">` from
   `site/flight-training-elgin.html`.
3. Re-add `https://apexaviationtx.com/flight-training-elgin` to
   `site/sitemap.xml`.
4. Request indexing in Search Console.

## Sitemap consistency (SEO06, 2026-12-11)

While Elgin is noindexed it must **not** be listed in `site/sitemap.xml`. Listing a noindexed URL sends search engines contradictory signals, and `portal/test/cityPagesSeoConsolidation.test.js` ("lists no noindexed city page") enforces this.

SEO02 (`0b6df90`, PR #370, 2026-12-10) added the Elgin URL to the sitemap while the noindex was still in place. That made the assertion fail on `main` from #370 onwards. OPS01 (#375) confirmed the failure was not caused by its own change. SEO06 removed the entry again; no other sitemap entry changed.

**Current state:**
- `flight-training-elgin.html` keeps `noindex, follow`.
- It is not in the sitemap.
- It is still linked from `service-areas.html` and the city pages, so crawlers can follow it.
- The rewrite requirement above is unchanged.
- Step 3 of "Lifting Elgin's noindex" (re-add it to the sitemap) happens only together with step 2.
