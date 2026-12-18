# FAA Reference Register — Content Quality & Organic Growth Initiative

Every authoritative source cited by a finding in `CORRECTION_REGISTER.md`, consolidated here per the directive's §38 documentation requirement. Each entry lists what it's cited for, the exact source, and when it was checked. Dates are all 2026-12-04 unless noted. Where a research pass couldn't reach the FAA's own canonical page directly (eCFR's human-facing pages blocked automated access with a bot-redirect this session), the mirror or equivalent primary document actually used is named explicitly — these are still primary legal/regulatory text, not summaries, but the access-method limitation is disclosed per finding in the correction register.

## Regulatory text (14 CFR)

| Regulation | Used for | Source accessed | Date checked |
|---|---|---|---|
| §61.56 (flight review) | HOME-01, PROG-01/02/03 | eCFR full-text API export (ecfr.gov/api/versioner/v1/full/2026-12-01/title-14.xml?part=61); Cornell LII mirror (law.cornell.edu/cfr/text/14/61.56) | 2026-12-04 |
| §61.57(b) (night passenger currency) | MOQ-02 | Cornell LII mirror of eCFR | 2026-12-04 |
| §61.57(c) (instrument currency) | HOME-02 | eCFR full-text API export | 2026-12-04 |
| §61.57(d) (instrument proficiency check) | HOME-01, PROG-01/04, IPC-01/03/04/05/08 | eCFR full-text API export; Cornell LII mirror; govinfo.gov CFR-2025-title14-vol2-sec61-57.pdf | 2026-12-04 |
| §61.65(d), (g), (h), (i), (j) (instrument rating aeronautical experience, device credit) | PROG-08, SIM-01/02/03/04/05/09/10 | Cornell LII mirror; govinfo.gov CFR-2025-title14-vol2-sec61-65.pdf | 2026-12-04 |
| §61.109(a)(2)(i)-(ii), (a)(3), (a)(4), (a)(5)(i)-(iii) (private pilot aeronautical experience) | PPT-01/02/03/04/05/06/07/09/10 | eCFR full-text API export | 2026-12-04 |
| §61.129(a) (commercial pilot total hours) | PROG-09 | Cornell LII mirror | 2026-12-04 |
| §1.1 (definition of "night") | MOQ-02 | Cornell LII mirror | 2026-12-04 |
| §91.9 / §91.203 (required aircraft documents, ARROW) | MOQ-01 | Regulatory text, corroborated against Pilot Institute/AOPA/Redbird current ARROW-mnemonic references | 2026-12-04 |
| §91.117(a)/(b) (airspeed restrictions) | CLASSC-07 (gap, not fixed this pass) | Cornell LII mirror; AIM 3-2-4 cross-check | 2026-12-04 |
| §91.159 (VFR cruising altitudes) | MOQ-06 | Cornell LII mirror | 2026-12-04 |
| §91.209(a)(1) (position lights) | MOQ-02 | Cornell LII mirror | 2026-12-04 |
| §91.211(a) (supplemental oxygen) | MOQ-06 | Cornell LII mirror | 2026-12-04 |
| §91.215(b), (b)(3), (b)(4) (transponder/Mode C) | CLASSC-05/06 (gaps, not fixed this pass) | Cornell LII mirror | 2026-12-04 |
| §91.225(d), (e) (ADS-B Out) | CLASSC-05/06 (gaps, not fixed this pass) | Cornell LII mirror | 2026-12-04 |

## FAA Airman Certification Standards (ACS)

| Document | Used for | Source accessed | Date checked |
|---|---|---|---|
| Private Pilot – Airplane ACS, FAA-S-ACS-6C (effective 5/31/2024) | MOQ-11 (emergency-operations skill sequencing, Area IX Task B) | Fetched directly from faa.gov (faa.gov/training_testing/testing/acs/private_airplane_acs_6.pdf) | 2026-12-04 |
| Instrument Rating – Airplane ACS, FAA-S-ACS-8C (effective 5/31/2024) | PROG-04, IPC-03/05 (Appendix 1 IPC task table) | Current third-party reproduction (Gleim Aviation ACS Instrument PDF) — FAA's own PDF returned HTTP 403 to automated fetch; the reproduction's content, layout, and cross-references are internally consistent with a genuine current ACS appendix. Flagged as a lower-confidence access method in the correction register's IPC-03 entry. | 2026-12-04 |

## FAA Handbooks and Advisory Circulars

| Document | Used for | Source accessed | Date checked |
|---|---|---|---|
| Pilot's Handbook of Aeronautical Knowledge, FAA-H-8083-25 | MOQ-09 (hypoxia/hyperventilation), general density-altitude/weather treatment | Fetched directly from faa.gov | 2026-12-04 |
| Airplane Flying Handbook, FAA-H-8083-3C, Ch. 18 | MOQ-11 ("positive airplane control has priority over all other considerations") | Direct fetch | 2026-12-04 |
| AC 61-98E (Currency Requirements and Guidance for the Flight Review and IPC), dated 10/30/2024 | IPC article general corroboration | FAA documentLibrary index (confirmed current, no later edition found) | 2026-12-04 |
| AC 61-136B (FAA Approval of ATDs), dated 9/12/2018 | SIM-05 (device Letter of Authorization) | FAA documentLibrary index (confirmed current, no later edition found) | 2026-12-04 |
| AC 00-63B (Use of Cockpit Displays of Digital Weather and Aeronautical Information) | WX-04 (datalink weather latency — added to the article via the NTSB SA-017 citation below) | WebSearch-indexed FAA documentLibrary page | 2026-12-04 |
| NTSB Safety Alert SA-017 | WX-04 (datalink weather can be 15-20 min older than displayed age) | data.ntsb.gov/advocacy/safety-alerts/Documents/SA-017.pdf | 2026-12-04 |

## Aeronautical Information Manual (AIM)

| Section | Used for | Source accessed | Date checked |
|---|---|---|---|
| AIM 3-2-4 (Class C airspace) | MOQ-05, CLASSC-01/02/03/04/05/07/09 | Fetched directly from faa.gov/air_traffic/publications/atpubs/aim_html/chap3_section_2.html | 2026-12-04 |
| AIM 6-1-2 (Emergency Condition – Request Assistance Immediately) | MOQ-11 | Fetched directly from faa.gov | 2026-12-04 |
| AIM 7-1-27 (Thunderstorm Flying — 20 NM avoidance distance) | WX-05 | Fetched directly from faa.gov/air_traffic/publications/atpubs/aim_html/chap7_section_1.html | 2026-12-04 |

## Current aeronautical charts / airport data

| Source | Used for | Date checked |
|---|---|---|
| Current FAA IAP chart, "ILS or LOC RWY 13, San Marcos Rgnl (HYI)," cycle SC-3, 26 NOV 2026–24 DEC 2026, Amdt 6D | AIRPORT-04 (ILS minima correction) | 2026-12-04 |
| Current FAA/AirNav effective airport data (cycle effective 26 Nov 2026) | AIRPORT-01/02/03/05/06/07/08/09, CLASSC-10 (runway designations, tower hours, frequencies) | 2026-12-04 |
| Federal Register final rule 2024-27486 (KAUS Class C Airport Reference Point amendment) | CLASSC-01 (confirms current Class C dimensions, reprinted in the rule though only ARP coordinates changed) | 2026-12-04 |
| FAA domestic special-event air traffic notices (dom24033_sp, dom25026_sp, dom26040_sp) | CLASSC-11 (COTA TFR — could not confirm specific historical dimensions) | 2026-12-04 |

## Non-regulatory / secondary sources (explicitly flagged as such in the correction register, never substituted for a primary source on a regulatory question)

| Source | Used for | Limitation |
|---|---|---|
| AOPA published density-altitude rule-of-thumb formula | WB-01 (weight & balance calculator DA formula fix) | AOPA is a reputable GA safety/education organization, not a primary regulatory source — appropriate here because this is atmospheric-physics arithmetic, not a regulatory interpretation question |
| NWS Austin/San Antonio climate summary | WX-01 (Balcones Escarpment elevation figures) | Gives only a general elevation range (400–1,000+ ft), not the article's more specific cited figures — flagged "requires verification" rather than confirmed |
| WebSearch aggregation (Aviatize, Scribd POH excerpt, third-party TCDS summaries) | Piper PA-28-181 CG envelope research (WB-02) | Sources conflicted with each other on the exact forward-limit breakpoints; no single verified primary figure obtained, which is why WB-02 concluded "already adequately disclaimed" rather than attempting a specific numeric fix |

## Release C additions

| Source | Used for | Date checked | Access method |
|---|---|---|---|
| 14 CFR §61.65(h), (i), (j) (Cornell LII mirror) | SIM-01 — device-by-device credit comparison table and combined-cap explanation on `blog-how-many-simulator-hours-count-toward-instrument-rating.html` | 2026-12-05 | Cornell LII (`law.cornell.edu/cfr/text/14/61.65`) — eCFR's own API returned 404 for the specific section query attempted; FAA's own site was not tried for this regulation text since Cornell LII already mirrors current in-force CFR text |

Note: FAA Advisory Circular 61-136B (the device-approval/LOA AC) could not be fetched (FAA PDF 403'd; a Scribd mirror was JS-gated) — its specific BATD/AATD technical-distinction criteria and Letter-of-Authorization mechanics were **not** used in the article as a result. The expansion relies only on the verified §61.65 regulatory text itself, plus the article's pre-existing, appropriately hedged "confirm the device's current FAA authorization" language.

| Source | Used for | Date checked | Access method |
|---|---|---|---|
| FAA-S-ACS-8C (November 2023), Appendix 1 "Instrument Proficiency Check" | IPC-05 (resolved) — required IPC task table and the exact BATD/AATD device-eligibility limits on `blog-ipc-what-to-expect.html` | 2026-12-05 | Gleim Aviation's reproduction PDF (`gleim.com/public/aviation/acs/Gleim_Aviation_ACS_Instrument.pdf`) — FAA's own PDF 403'd; downloaded and text-extracted locally with `pdftotext -layout` after the fetch agent could not read the binary PDF itself. Front matter/Revision History within the extracted text confirms this is genuinely FAA-S-ACS-8C, November 2023 (not a stale edition) |
| 14 CFR §61.57(c), (d) (Cornell LII mirror) | The "Am I Current, or Do I Need an IPC?" worked currency-timeline example on `blog-ipc-what-to-expect.html` | 2026-12-05 | Cornell LII (`law.cornell.edu/cfr/text/14/61.57`) |
| FAA Airplane Flying Handbook (FAA-H-8083-3C), Chapter 9 "Approaches and Landings" | GA-01 — the 7-element stabilized-approach criteria, decision altitudes (500/1,000/300 ft AGL), the three cardinal go-around principles (Power/Attitude/Configuration), named causes of go-around delay, and common go-around errors on `blog-when-to-go-around-pilot-landing-decisions.html` | 2026-12-05 | FAA's own PDF 403'd; fetched a faasafety.gov-hosted copy of the same chapter instead (`faasafety.gov/files/events/SO/SO15/2024/SO15134233/ApproachesAndLandings10_afh_ch9a.pdf`), confirmed genuine via its own "FAA-H-8083-3C" front-matter text extracted locally with `pdftotext -layout` after the fetch agent could not read the binary PDF directly |
| FAA-S-ACS-8C (Instrument Rating – Airplane ACS), Task IR.I.A "Pilot Qualifications" | SBT-01 — the precise Knowledge/Risk Management/Skills task structure and the "identify, assess, and mitigate risk" risk-management phrasing, with named example risk elements, on `blog-what-is-scenario-based-training.html` | 2026-12-05 | Reused the same Gleim-mirror PDF text already extracted locally for IPC-05 (see above) — no new fetch needed, since this session already held the full ACS text on disk |

## Access-method disclosures (apply across multiple findings)

- **eCFR.gov's human-facing pages blocked automated fetches** with an anti-bot redirect (`unblock.federalregister.gov`) in multiple research passes this session. Where this happened, the pass used either eCFR's own structured-data API export (`ecfr.gov/api/versioner/v1/full/...`, which serves the same current, official codified text as XML) or the Cornell Legal Information Institute's mirror (`law.cornell.edu/cfr/text/14/...`), which republishes the same in-force CFR text. Both are disclosed per-finding above; neither is a secondary summary or paraphrase.
- **The FAA's own ACS PDF for the Instrument Rating returned HTTP 403** to automated fetch; the Instrument Rating ACS Appendix 1 (IPC task table) citation used a current third-party reproduction instead (Gleim Aviation). Flagged as lower-confidence in the correction register (IPC-03) with a recommendation to spot-check against the FAA-hosted PDF before publishing.

## Owner follow-up recommended before further publication

Per the directive's §4 instruction to verify current editions and revision dates: this register reflects what was confirmed current as of 2026-12-04. Before any further Release C expansion work that leans more heavily on the ACS/AIM/Handbook content above, do a final spot-check that no newer edition superseded any of these documents between this date and the actual publish date, since FAA Advisory Circular and ACS supersessions don't always track a predictable schedule.
