# Instrument rating checkride content: independent technical review

Scope: `content/checkride-prep/instrument_airplane/`. Reviewed 2026-12-22 against the downloaded
eCFR, AIM, FAA handbook and ACS text. This review does not replace instructor approval. All
content remains draft.

Validator after the changes: instrument_airplane 0 errors, K 82/82, R 88/88.

## Changes made

| ID | What was wrong | Correction | Source |
|---|---|---|---|
| IRA-Q-I-C-005 | Model answer applied the "GPS approach at destination or alternate" limit to all GPS equipment, and omitted LNAV/VNAV with baro-VNAV | Either/or limit now applies to non-WAAS TSO-C129/C196 (with FDE and RAIM prediction); WAAS may plan GPS at both; LNAV/VNAV with approved baro-VNAV added; caveat notes WAAS alternate planning uses Part 91 nonprecision weather | AIM 1-1-17, 1-1-18 |
| IRA-R-02 (GPS planning row) | Omitted the non-WAAS "not both" restriction | Restriction, FDE and RAIM added; AIM 1-1-18 added to sources | AIM 1-1-17, 1-1-18 |
| IRA-Q-III-B-002 | Caveat said tripling the drift correction is "a training technique rather than an AIM requirement", which wrongly implied it is not AIM guidance | Now stated as an AIM recommendation (not a regulation); "about triple" changed to "triple" | AIM 5-3-8 |
| IRA-R-03 (limit not an approach fix) | Said "arrive as close as possible to ETA" | "Commence descent or descent and approach as close as possible to ETA" | 14 CFR 91.185(c)(3)(ii) |
| IRA-F-04 stage 2 | STAR "vectored off" answer did not say the STAR and its restrictions are canceled | STAR cancellation and ATC-assigned altitude added; AIM 5-4-1 added to sources | AIM 5-4-1, 91.175(i) |
| IRA-F-01 stage 1 | "Grace period" before an IPC, which contradicts IRA-Q-I-A-002 and could suggest IFR is allowed after lapse | Reworded; added sources 61.57(d), 61.23, 61.113(i) for IPC and medical statements | 14 CFR 61.57(d) |
| IRA-Q-I-B-019 | Cited 91.103(b) (runway length and performance data), which does not address frost | Replaced with 91.9 and 91.527, the sections the caveat relies on | 14 CFR 91.9, 91.527 |
| IRA-Q-VI-E-004 | Caveat limited the VASI rule to Class D; level marked "recommended" though part is regulatory | Caveat names 91.129(e)(3) and Class B/C/D; level changed to "mixed" | 14 CFR 91.129(e)(3), 91.130(a), 91.131(a) |
| IRA-Q-VI-B-005 | Caveat said ACS treatment of LPV depends on DA and task conditions | Replaced with the ACS definition of a precision approach (published DA, approved vertical guidance); sources added | FAA-S-ACS-8C; AIM 5-4-5 |
| IRA-Q-II-C-001 | Altimeter tolerance left unconfirmed | Confirmed about 75 ft, labelled guidance not regulation; AIM 7-2-3 added | AIM 7-2-3; IFH |
| IRA-Q-II-C-003 | ELT inspection "within 12 months" | "12 calendar months" | 14 CFR 91.207(d) |
| IRA-Q-II-A-005 | Tagged IR.II.A.K2 (flight control systems), which the text does not really address | Tag removed (still covered elsewhere) | ACS |
| IRA-Q-VII-D-006 | Tagged IR.VII.D.R1 (secondary flight displays); question is about the magnetic compass | Replaced with IR.VII.D.K2 (R1 still covered elsewhere) | ACS |
| IRA-S-005 | Garbled phrase "below minimums for improvement" | Reworded | n/a |

## Worked examples recomputed

| Item | Result |
|---|---|
| IRA-Q-I-C-010 (210 NM, 130 KTAS, 20 kt headwind, 09:40 EST) | GS 110, 1:55, 1440Z departure, about 1635Z: correct |
| IRA-Q-I-C-011 (2.0 + 0.6 h, 10 gph) | 3.35 h, 33.5 gal before taxi and climb: correct |
| IRA-Q-III-B-002 (hold north, 360 radial, left turns, heading 090) | Inbound 180, holding side east, direct entry: correct (assumes the fix is the VOR or on that radial) |
| IRA-Q-I-A-001 follow-up (sixth approach March 3) | Current through September 30 |
| IRA-Q-VI-B-001 (3 degree path) | About 318 ft/NM; about 480 fpm at 90 kt by calculation, "450 to 480" is acceptable |
| 300 ft/NM at 90 kt (follow-ups in I-C-007, V-B-001) | 450 fpm (no answer printed in the content) |
| IRA-S-004, IRA-S-009 | Alternate requirement and lost-communication altitudes follow 91.169(b) and 91.185(c) |

No VDP calculation with numbers appears in the content.

## Instructor must decide or verify

1. **Pending amendments.** The downloaded eCFR shows amendments published Nov. 10, 2026 (91 FR 72405-72406) linked to 91.405, 91.409 and 91.501, and one dated Oct. 1, 2024 (89 FR 80050) linked to 61.51. I did not read them or check effective dates. Affects IRA-Q-VIII-A-001/003, IRA-Q-II-C-003, IRA-R-05 and the 91.501 basis for the "91.527 does not apply to a light single" caveats (I-B-019, I-B-024).
2. **IRA-Q-II-A-005 and IRA-S-002** cite AFH ch. 13 (Transition to Multiengine Airplanes) for autopilot use in icing. The text there supports it, but in a multiengine context. Decide if that is an acceptable source for single-engine training.
3. **IRA-Q-III-B-002**: draw the entry. A direct entry from heading 090 can overshoot the inbound course on the first turn.
4. **IRA-Q-I-B-003**: current name and display of the Ceiling and Visibility Analysis (CVA) product on the AWC site.
5. **IRA-Q-I-B-024**: how to teach the meaning of "known icing". AIM 7-1-20 defines icing terms, but the legal effect for a particular airplane depends on the POH/AFM.
6. **IRA-Q-II-C-005**: en route and terminal use of an expired GPS database depends on the AFM supplement.
7. **IRA-S-008** is tagged IR.III.A.K2 (emergency authority) but only touches on declaring urgency. Add a sentence or drop the tag.
8. **Personal and school standards** (dot-deviation limits, stabilized gates, DME arc and intercept technique) are instructor policy.

## What was checked, and what was not

Read: all 168 questions (stem, model answer, explanation, common mistakes, real-world note,
caveats and follow-ups; `dpe_evaluating` was not reviewed), all 17 scenarios, 6 oral flows,
8 quick reference tables, 12 binder sections, 8 readiness and 8 study recommendation entries.

Compared with source text: the main regulatory numbers and rules (currency, IPC, medical and
BasicMed, fuel and alternate, VOR check, inspections, equipment, inoperative items, lost
communications, approach and landing rules, oxygen, minimum altitudes, reports) against Part 61,
68 and 91 sections; and AIM text for holding, reports, void times, departure procedures, STARs,
approach categories, circling, missed approach, GPS/WAAS, RNAV substitution, thunderstorm,
microburst and AIRMET/SIGMET figures. Several AIM paragraphs were checked only by searching for
the relevant passage.

**Not independently verified:**

- Most FAA handbook chapter citations (PHAK, IFH, IPH, AWH, AFH, Risk Management). I confirmed
  only selected passages (TAF, winds aloft, ice pellets, tailplane stall, stabilized approach,
  spiral recovery, altimeter, DME arc lead) and some chapter titles. A wrong chapter number could
  remain.
- Several AIM citations were not opened, including 1-1-3, 1-1-7, 1-1-8, chapter 2, 3 and 8
  paragraphs, 4-2-4, 4-4-7, 5-1-3, 5-2-3, 5-2-6, 5-5-x, 6-1-x, 6-3-2 and several 7-1 paragraphs.
  Statements resting only on these were judged from general knowledge.
- Weather theory, physiology, aerodynamics and technique statements were reviewed for
  plausibility only.
- ACS tags were screened by reading each item against the element wording; this is a judgment
  call, not a line-by-line audit of every tag on the long multi-tag entries.
- Anything dependent on the POH/AFM, Chart Supplement, TPP or current charts.
