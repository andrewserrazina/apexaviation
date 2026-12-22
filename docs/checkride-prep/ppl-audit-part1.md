# Private Pilot question bank audit, part 1

DRAFT for instructor review. Audit date 2026-12-22. Certificate `private_airplane`, ACS FAA-S-ACS-6C.

Scope: categories eligibility, airworthiness, privileges, airspace, weather, performance and aeromedical in the read-only production export. Nothing in production was changed.

## Totals

| Category | Reviewed | No finding | With finding |
|---|---|---|---|
| eligibility | 28 | 17 | 11 |
| airworthiness | 28 | 22 | 6 |
| privileges | 38 | 26 | 12 |
| airspace | 38 | 24 | 14 |
| weather | 38 | 29 | 9 |
| performance | 28 | 23 | 5 |
| aeromedical | 24 | 15 | 9 |
| **All** | **222** | **156** | **66** |

Findings by severity: incorrect 13, outdated 2, unclear 28, duplicate 23. 32 replacement items are in `content/checkride-prep/private_airplane/questions/revisions-part1.json`; 61 new gap items are in `gaps-part1.json`.

"No finding" means the item was read and no material problem was identified. It is not a line-by-line verification of every sentence against a cited passage.

## Findings

| Question | Severity | What and why | Source |
|---|---|---|---|
| elig-1 | incorrect | The old answer omits the 61.103(j) requirement to hold a U.S. student, sport or recreational pilot certificate. **Revised.** | 14 CFR 61.103; 14 CFR 61.39(a); 14 CFR 61.109(a) |
| elig-3 | unclear | The old answer says each class has a different duration but gives no durations or BasicMed intervals, which ACS K3 and K5 ask for. **Revised.** | 14 CFR 61.23(d); 14 CFR 61.23(c); 14 CFR 61.113(i); 14 CFR 68.9 |
| elig-5 | unclear | Names PSI as the knowledge-test vendor; not verifiable from the sources available. Instructor to confirm. | FAA-S-ACS-6C |
| elig-9 | unclear | The old answer presents the age limit as only an issuance rule enforced in practice by the examiner; 61.39(a)(5) makes it a practical-test prerequisite. **Revised.** | 14 CFR 61.39(a); 14 CFR 61.103(a) |
| elig-10 | unclear | Part 141 35-hour figure and split could not be checked (Part 141 text not available). Confirm against 14 CFR part 141 appendix B. | not verified |
| elig-17 | duplicate | Overlaps aeromed-16 (self-grounding); elig-17 is correct for certificate holders. | 14 CFR 61.53 |
| elig-20 | duplicate | Overlaps priv-1 (passenger recency); priv-1 is now revised. Keep one as the primary. | 14 CFR 61.57 |
| elig-22 | unclear | TSA Flight Training Security Program statement could not be checked (49 CFR part 1552 not available) and the program has been amended. Confirm before publishing. | not verified |
| elig-24 | unclear | Implies only the FAA denies; an AME can also issue a denial under Part 67, which was not available to check. Confirm. | not verified |
| elig-27 | duplicate | Restates the night-training portion of elig-21. Consider retiring. | 14 CFR 61.109(a)(2) |
| elig-28 | unclear | Asserts which IACRA errors are 'among the most common' with no source. Reword as errors to check for. | none available |
| aw-11 | incorrect | The old answer ties the lapse only to airspace requiring a transponder and merges the 91.411 and 91.413 tests; 91.413 prohibits using the untested unit anywhere. **Revised.** | 14 CFR 91.413; 14 CFR 91.411; 14 CFR 91.215(c); 14 CFR 91.213(d) |
| aw-16 | incorrect | The old definition joins the two branches with 'and'; 14 CFR 1.1 makes either one sufficient. **Revised.** | 14 CFR 91.417(a); 14 CFR 91.9(a); FAA-H-8083-25C ch. 9 |
| aw-18 | unclear | Question asks about 'Class A airspace transit', which is IFR by definition; wording only, answer is sound. | 14 CFR 91.411, 91.413 |
| aw-19 | unclear | The old question assumes the POH publishes wing-skin damage limits, which teaches applicants to self-approve structural damage. **Revised.** | 14 CFR 91.3(a); 14 CFR 91.403(a); 14 CFR 91.213(e); FAA-H-8083-25C ch. 9 |
| aw-21 | unclear | Common-mistake line says every modification must trace to the TCDS or an STC; minor alterations and field approvals are other routes. Suggest rewording at instructor review. | 14 CFR 1.1 (major alteration) |
| aw-24 | unclear | Answer matches 91.171, but the ACS reference cross-references Area IX Task A (Emergency Descent). VOR checks belong to PA.VI.B.K1. | 14 CFR 91.171; FAA-S-ACS-6C |
| priv-1 | incorrect | The old answer says day currency accepts touch-and-go without the tailwheel full-stop requirement. **Revised.** | 14 CFR 61.56(c); 14 CFR 61.57(a); 14 CFR 61.57(b) |
| priv-4 | duplicate | Overlaps priv-5 on pro rata; its exception list is also partial (omits business-incidental, salesman and towing provisions). | 14 CFR 61.113 |
| priv-5 | unclear | Presents 'common purpose' as part of the rule text. It is an FAA interpretation and is not written in 61.113(c); no citable source is in the index. Instructor to add attribution. | 14 CFR 61.113(c) |
| priv-11 | incorrect | The old answer omits 91.119(a), the anywhere rule, and cites no ACS element. **Revised.** | 14 CFR 91.119 |
| priv-12 | unclear | The old answer omits the 200-knot limit under Class B and in VFR corridors and does not say the C/D limit does not apply inside Class B. **Revised.** | 14 CFR 91.117 |
| priv-19 | incorrect | The old answer limits shoulder-harness use to required crew; 91.107(a) applies it to every occupant during movement, takeoff and landing. **Revised.** | 14 CFR 91.107(a); 14 CFR 91.105 |
| priv-20 | incorrect | The old answer applies 91.21 to every flight; it covers certificate holders and IFR operations. **Revised.** | 14 CFR 91.21; 14 CFR 91.3(a) |
| priv-26 | duplicate | Repeats asp-33 (Special VFR). | 14 CFR 91.157 |
| priv-27 | duplicate | Repeats asp-28 (night Class G pattern exception). | 14 CFR 91.155(b) |
| priv-31 | duplicate | Same subject as priv-13 (formation flight). Keep priv-31, which is more complete. | 14 CFR 91.111 |
| priv-34 | duplicate | Substantially repeats priv-22 (safety pilot). | 14 CFR 91.109(c) |
| priv-35 | incorrect | The old answer says added class ratings need category-specific aeronautical experience; 61.63(c) says they generally need not meet the training-time requirements. **Revised.** | 14 CFR 61.63; 14 CFR 61.31 |
| asp-3 | duplicate | Duplicates asp-10 in substance; replaced with the call-sign acknowledgment case. **Revised.** | AIM 3-2-4; 14 CFR 91.215(b); 14 CFR 91.225(d) |
| asp-4 | no finding | Reviewer correction: asp-11 does not cover the Class D entry requirement, so asp-4 is not a duplicate of it. Replacement withdrawn. | 14 CFR 91.129 |
| asp-7 | unclear | Lists special use airspace without National Security Areas or controlled firing areas. | AIM 3-4-1 through 3-4-8 |
| asp-11 | unclear | The old answer implies the after-hours class is charted; the AIM directs pilots to the Chart Supplement, and extensions behave differently by class. **Revised.** | AIM 3-2-6; 14 CFR 91.155; FAA Chart Supplement |
| asp-12 | incorrect | The old question assumes a chart shows a restricted area as 'cold'; charts do not show current status. **Revised.** | AIM 3-4-3; AIM 3-4-9; 14 CFR 91.133 |
| asp-14 | incorrect | The old answer omits the transponder and ADS-B Out requirement above a Class C ceiling. **Revised.** | 14 CFR 91.215(b); 14 CFR 91.225(d); AIM 3-2-4 |
| asp-19 | unclear | The old answer says minimums vary but never states them. **Revised.** | 14 CFR 91.155; AIM 3-2-6 |
| asp-23 | unclear | The old answer says warning areas are typically over international waters; the AIM defines them from 3 NM off the coast, over domestic or international waters or both. **Revised.** | AIM 3-4-4; AIM 3-4-9 |
| asp-27 | unclear | The old answer describes a corridor as unrestricted laterally and vertically and omits flyways. **Revised.** | AIM 3-5-5; 14 CFR 91.117(c) |
| asp-28 | duplicate | asp-6 covers the same Class G minimums. | 14 CFR 91.155 |
| asp-30 | outdated | The regulation now names the Gulf of America; the old answer uses the former name. **Revised.** | 14 CFR 91.225; AIM 3-2-6 |
| asp-31 | duplicate | Repeats asp-13 (Mode C veil) and defines it by a 'Class B primary airport center point' rather than Appendix D airports. Retire. | 14 CFR 91.215(b) |
| asp-32 | duplicate | Weaker repeat of asp-30: omits the area above Class B/C ceilings and the Gulf area. Retire. | 14 CFR 91.225(d) |
| asp-36 | duplicate | Repeats asp-22 and asp-23; also says restricted areas require permission without the 'when active' qualifier. Retire. | AIM 3-4-3; 14 CFR 91.133 |
| asp-37 | unclear | The old answer contains no symbology and only says that practice is needed. **Revised.** | AIM 3-2-5; AIM 3-2-6; FAA Aeronautical Chart Users' Guide |
| wx-2 | outdated | The old answer gives 24-30 hours loosely and teaches BECMG while omitting FM and PROB30 used in NWS TAFs. **Revised.** | FAA-H-8083-28B ch. 27; FAA-H-8083-28B ch. 24 |
| wx-4 | no finding | Reviewer correction: CONUS text AIRMETs were retired on or about 27 January 2025 (NWS SCN 24-92), so the old answer is correct. The AIM and handbook text is stale. Replacement withdrawn. | NWS SCN 24-92 |
| wx-8 | incorrect | The old item cites Area IX, which is Emergency Operations, and omits decoding limits. **Revised.** | FAA-H-8083-28B ch. 27 |
| wx-20 | unclear | The chance/likely percentages are public-forecast (precipitation probability) usage, not TAF usage. The old answer was not shown to be wrong. Replacement withdrawn; instructor decision. | FAA-H-8083-28B ch. 27 |
| wx-24 | no finding | Reviewer correction: the announced change is real (NWS SCN 26-85, 1-hour validity from about 1 December 2026) and the listed criteria match the handbook. Replacement withdrawn. | NWS SCN 26-85; FAA-H-8083-28B ch. 26 |
| wx-30 | unclear | The old answer mixes the standard lapse rate with the convergence rate and duplicates wx-31. **Revised.** | FAA-H-8083-25C ch. 12 |
| wx-31 | duplicate | Lapse-rate portion overlaps wx-30; the stability content is unique, keep it. | FAA-H-8083-25C ch. 12 |
| wx-33 | duplicate | Same as wx-29 (ceiling definition). | FAA-H-8083-28B ch. 24 |
| wx-35 | unclear | Calls GFA an FAA tool; it is presented on the NWS Aviation Weather Center site and covers the CONUS. Minor wording. | AIM 7-1-4 |
| wx-37 | duplicate | Same subject as wx-27 (mountain wave). | FAA-H-8083-28B ch. 16 |
| wx-38 | duplicate | Same as wx-18 (virga). | FAA-H-8083-28B |
| perf-13 | unclear | The old evaluator note says to use density altitude as the chart input, contradicting its own common-mistake line. **Revised.** | FAA-H-8083-25C ch. 11; POH/AFM |
| perf-14 | unclear | The old question covers accelerate-stop/accelerate-go, a multiengine topic outside ASEL scope; replaced with the single-engine abort decision. **Revised.** | FAA-H-8083-25C ch. 11; FAA-H-8083-3C ch. 5; POH/AFM |
| perf-17 | duplicate | Repeats perf-26 (IAS to TAS). | FAA-H-8083-25C ch. 8 |
| perf-21 | duplicate | Repeats perf-10 (useful load and empty weight). | FAA-H-8083-25C ch. 10 |
| perf-28 | unclear | The old real-world note recommends a 1.5x multiplier that contradicts the item's own warning against universal multipliers and is unsourced. **Revised.** | FAA-H-8083-25C ch. 11; POH/AFM |
| aeromed-1 | unclear | The old question asks for stages the answer never gives and omits the types of hypoxia. **Revised.** | AIM 8-1-2; FAA-H-8083-25C ch. 17; 14 CFR 91.211 |
| aeromed-5 | unclear | The old answer omits the drug and passenger provisions and attributes a 24-hour guideline to operators and the FAA loosely. **Revised.** | 14 CFR 91.17; AIM 8-1-1 |
| aeromed-8 | unclear | The old question is about the exam section itself and tests no knowledge or judgment. **Revised.** | AIM 8-1-1; FAA-H-8083-2A ch. 2 |
| aeromed-10 | incorrect | The old answer omits the 8,000-foot threshold and the 24-hour wait after any dive above it. **Revised.** | AIM 8-1-2; FAA-H-8083-25C ch. 17 |
| aeromed-16 | incorrect | The old answer applies the 'unable to safely operate' test to medical-certificate holders; 61.53(a) uses the certificate standard. **Revised.** | 14 CFR 61.53; 14 CFR 68.9 |
| aeromed-17 | duplicate | Repeats aeromed-13 (OTC medication), as a scenario. | AIM 8-1-1 |
| aeromed-21 | duplicate | Repeats aeromed-12 (off-center viewing). | AIM 8-1-6 |
| aeromed-23 | duplicate | Repeats aeromed-2 (hyperventilation vs hypoxia). | AIM 8-1-3 |
| aeromed-24 | duplicate | Repeats aeromed-9 (ear and sinus block). | AIM 8-1-2 |

## Patterns

- **Generic ACS references.** Existing items cite an Area and Task in free text ("Knowledge", "Risk Management") with no element codes, so coverage cannot be measured. Revised and new items carry element codes. The untouched items still need tagging.
- **Misfiled references.** wx-8 cites Area IX for navigation planning and aw-24 cross-references Area IX for VOR checks; Area IX is Emergency Operations. Several privilege items use "Related Area ..." rather than an element.
- **No sources on items.** Production rows have no source field; regulation numbers appear only sometimes, inside the answer or reference string.
- **Rules stated without their limits.** Typical errors drop a qualifier (tailwheel full stop, shoulder harness for all occupants, 91.21 applicability, equipment above a Class C ceiling, the 8,000-foot scuba threshold).
- **Duplicates.** Later-numbered items often repeat earlier ones, mostly in airspace, weather and aeromedical. The brief flagged asp-3/asp-4 and perf-5/perf-6: asp-3 overlaps asp-10 and is replaced; asp-4 is kept; perf-5 and perf-6 (takeoff versus landing factors) share a template but test different things, so they were kept.
- **Recall-only items.** Some items have no judgment content (asp-37 and aeromed-8, both replaced).
- **Claims about examiners.** Several evaluator and real-world notes describe what examiners "frequently" or "favorite" do (for example aw-1, aw-3, aw-24, wx-1). These are unsupported under the editorial rules and should be removed in a copy edit; they were not treated as findings above.

## Currency checks that shaped the findings

- BasicMed (14 CFR 61.113(i), Part 68): priv-3 matches the current weight, occupant, passenger, speed and altitude limits.
- Medical durations (61.23(d)) and recency (61.56, 61.57) were checked against the current eCFR text.
- Convective SIGMET validity is 1 hour from about 1 December 2026 (NWS SCN 26-85). The downloaded Aviation Weather Handbook still says 2 hours.
- CONUS text AIRMETs were retired in January 2025 (NWS SCN 24-92), although the downloaded AIM and handbook still mention them. wx-4 is correct.
- 14 CFR 91.225 was amended in November 2026 and now names the Gulf of America.
- The eCFR text for 91.403 and 91.409 carries a notice of an amendment published at 91 FR 72405 (November 10, 2026) whose content was not reviewed. Recheck aw-3, aw-4, aw-5 and aw-26 before approval.

## Gap items and coverage

The new items target knowledge and risk elements in Areas I, II, III and VI that the existing bank (all categories, including those audited separately) did not substantively address. Many elements the validator still lists as uncovered are addressed by existing untagged production items (for example priv-6 for PA.I.B.K2, emerg-7 for PA.III.A.K5, airport-11 for PA.II.D.R3, the aircraft-systems set for PA.I.G and the aeromedical set for PA.I.H); tagging them will close those rows. The addressed-or-not judgment was made by reading question and answer text and should be spot-checked.

## For instructor confirmation

- elig-5, elig-10, elig-22, elig-24: sources not available, see table.
- asp-37 replacement: Class B and C line styles are deliberately left to the chart legend; the Chart Users' Guide text was not available to read.
- Items citing handbooks by chapter were checked by topic, not by page.
- Aircraft-specific statements (gear, starting, oxygen, performance) must be matched to the school's POH/AFM.
- Aircraft registration validity (aw-10, seven years) was not checked; 14 CFR part 47 was not available.
