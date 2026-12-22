# Commercial ASEL draft review, part A

Scope: `questions/areas-1-3.json`, `questions/areas-6-8-9-11.json`, `binder.json`, `scenarios.json`,
`readiness.json`, `study_recommendations.json` under `content/checkride-prep/commercial_asel/`.
Checked against the downloaded source text. This is a technical review, not instructor approval.

Validator after edits: `node scripts/checkride/validate.mjs --report` shows commercial_asel with 0 errors.

## Changes

| Id | What was wrong | Correction | Source |
|---|---|---|---|
| CAS-Q-VI-A-002 | Compass turning errors were reversed (said it leads through north and lags through south) | Lags turning from a northerly heading, leads from a southerly one; roll out early on north, late on south | PHAK ch. 8, "Lags or Leads" (see item 1 below) |
| CAS-Q-I-A-007 | 91.147 conditions omitted nonstop, same airport and 25 statute miles | Added them; added 14 CFR 91.147(a) | 14 CFR 91.147(a), (b) |
| CAS-Q-II-F-003 | Gave "at least 2 minutes" for an intersection departure behind a larger jet. The 2-minute figure belongs to a different case | ATC applies a 3-minute interval for a small airplane; some are waivable and some are not; added AIM 7-4-9 | AIM 4-3-10, 7-4-9 |
| CAS-Q-I-A-011 | BasicMed prior-certificate conditions loosely worded | Most recent certificate not suspended or revoked, no special issuance withdrawn, latest application not denied | 14 CFR 61.23(c)(3) |
| CAS-Q-I-A-014 | Garbled sentence on legal minimums | Reworded | Editorial |
| CAS-Q-I-B-007 | "Finish before sunset" could be read as the legal line for night equipment | Caveat added giving the definition of night; added 14 CFR 1.1 source if absent | 14 CFR 1.1, 91.205(c) |
| CAS-Q-II-B-005 | 91.21 rule stated unclearly | Restated: IFR and certificate-holder aircraft, unless determined not to interfere, plus listed exceptions | 14 CFR 91.21 |
| CAS-Q-III-B-003 | Unrelated right-of-way sentence inside an automated-weather answer | Removed | Editorial |
| CAS-S-006 | "End after sunset" does not necessarily mean night | "End well after dark" | 14 CFR 1.1 |
| CAS-S-001 | Tagged I.A.K4 (documents), not addressed | Tag removed | ACS |
| CAS-S-005 | Tagged I.B.R1 (inoperative equipment), not addressed | Tag removed | ACS |
| CAS-S-006 | Tagged IX.C.R1 (malfunction checklist), not addressed | Tag removed | ACS |
| CAS-S-007 | Tagged I.B.K3c (KOEL), not addressed | Tag removed | ACS |
| CAS-S-012 | Tagged IX.C.R4 (startle), not addressed | Tag removed | ACS |
| CAS-S-014 | Tagged VIII.A.R4 (oxygen combustion), not addressed | Tag removed | ACS |
| CAS-S-017 | Tagged XI.A.R1 and IX.C.R1, not addressed | Tags removed | ACS |
| CAS-S-018 | Tagged VI.A.R1 (collision hazards), not addressed | Tag removed | ACS |
| CAS-B-01 (medical) | Left the practical-test medical requirement open | At least third class, or BasicMed | 14 CFR 61.23(a)(3) |
| CAS-B-12 (docs_verified) | Referred to "Sections 1 to 9"; there are 11 before this one | "Sections 1 to 11" | binder.json |

## Items the instructor must decide

1. **Compass terminology.** The PHAK is internally inconsistent: its "Northerly Turning Errors" paragraph calls the error a lead, while "Lags or Leads" says the compass lags when starting from north. Confirm the corrected wording in CAS-Q-VI-A-002.
2. **BasicMed for a commercial certificate holder flying privately** (CAS-Q-I-A-011). 61.113(i) is worded for private pilots. The extension to higher certificate holders rests on FAA guidance not in the source set (AC 68-1).
3. **Holding out, common and private carriage** (CAS-Q-I-A-004, I-A-005, CAS-S-001, S-002). The cited 61.133, 1.1 and 91.147 do not define these. Part 119 and the related advisory circular need to be added and checked.
4. **Pending amendment** 91 FR 72405 (Nov. 10, 2026) is flagged on 91.401, 91.403, 91.405, 91.407 and 91.409. Its effect on inspection and maintenance items was not determined.
5. **Preventive maintenance eligibility** (CAS-Q-I-B-006: "above student, recreational or sport"). Part 43 is not in the source set.
6. **ACS element not covered:** CA.I.H.K1j (hypothermia) applies to ASEL and has no question. Write one. The other validator gaps are archived elements or seaplane water rudders.
7. **Survival "48 to 72 hours"** (CAS-Q-IX-D-003) comes from the ACS risk element, not from the cited AIM 6-2-6.
8. **Medical versus aviation oxygen** explanation (CAS-Q-VIII-A-005) remains unverified, as its caveat says.
9. **Personal-margin advice** (finishing before sunset, personal minimums) is recommendation, not rule; confirm it matches school policy.

## What was and was not checked

Read in full: 196 questions (132 + 64), 18 scenarios, 12 binder sections, 10 readiness and 10 study recommendation entries.

Compared with source text:
- 14 CFR 61.23, 61.57, 61.113, 61.129, 61.133, 68.3, 68.9.
- 14 CFR 91.113, 91.117, 91.125, 91.146, 91.147, 91.151, 91.153, 91.155, 91.157, 91.171, 91.203, 91.205, 91.207, 91.211, 91.213, 91.215, 91.225, 91.313, 91.319, 91.405 to 91.413, and 49 CFR 830.
- Selected passages only: 61.31, 61.56, 61.123, 91.3, 91.17, 91.21, 91.107, 91.119, 91.129 to 91.131.
- Selected AIM, PHAK, AFH and AWH passages: hypoxia, scuba, wake turbulence, ELT, GPS/RAIM, runway status lights, AIRMET, convective outlook, oxygen equipment, time of useful consciousness, best glide, ballistic parachute and autoland.

Arithmetic: the only computations are the wind-aloft decode (7545-30, correct), the 2 G stall-speed factor (about 41 percent, correct) and the VFR altitude rule. There are no weight-and-balance or navigation worked problems in these files.

Not checked against source text:
- Most technique, weather theory, human factors and ADM statements. These were reviewed from subject knowledge only.
- Most individual citations to handbook chapters. The validator confirms the reference exists, not that the chapter supports each sentence.
- AIM intercept, airport marking, radio phraseology and lost-communication passages.
- Anything requiring a POH/AFM, AC, Part 43, Part 47, Part 119 or Chart Supplement text.
- Every ACS tag on readiness and study-recommendation entries. Question and scenario tags were compared with element titles.
- `areas-4-5-7.json`, `oral_flows.json` and `quick_reference.json` (other reviewer).
