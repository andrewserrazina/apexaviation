# LAB003 Phase 4 source register and CFI packet

Status: **draft for qualified CFI review; not approval**

## Primary sources inspected

| ID | Source | Location used | Status |
|---|---|---|---|
| FAA-PHAK-25C-CH7 | FAA-H-8083-25C, Pilot's Handbook of Aeronautical Knowledge, Chapter 7 | pp. 7-8 through 7-12; Figures 7-10, 7-11 and 7-12 | Inspected locally; PDF SHA-256 `a12f61c6ba3c6ccf1b1881d530925a957c0709668d00d9371c6b5aaa5f9c8759` |
| FAA-AC-20-113 | FAA AC 20-113, To the Pilot: Precautions and Procedures for the Prevention and Removal of Induction System Ice in Light Aircraft | induction-system icing sections | Inspected locally; PDF SHA-256 `c28d35f577d7a47a186c66dcf860e4383bd794713b3693026b053a85bf02ad2c` |
| FAA-AC-91-74B | FAA AC 91-74B, Pilot Guide: Flight in Icing Conditions | background/limitations only; not a carburetor-procedure source | Inspected locally; PDF SHA-256 `0df1666a5cd03ca2201f5eb5f5095a5457b753cb79454143f0d4b9cfdf160725` |
| FAA-ACS-6C | FAA-S-ACS-6C, Private Pilot—Airplane Airman Certification Standards | current ACS mapping requires CFI confirmation | URL identified; not independently page-checked in this packet |

Source URLs:
- https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/phak/09_phak_ch7.pdf
- https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC_20-113.pdf
- https://www.faa.gov/documentLibrary/media/Advisory_Circular/ac_91-74b.pdf
- https://www.faa.gov/training_testing/testing/acs/private_airplane_acs_6.pdf

## Claim-level map

| Claim area | Primary source location | Candidate treatment | CFI disposition |
|---|---|---|---|
| Float-type carburetor: float, needle, float chamber, venturi, throttle and nozzle | PHAK Ch. 7 pp. 7-8–7-9, Fig. 7-10 | Representative schematic; simplified | Pending |
| Venturi pressure drop and fuel discharge | PHAK Ch. 7 pp. 7-8–7-9 | Qualitative explanation; no operational values | Pending |
| Ice at venturi/throttle; restriction, power reduction and possible engine stoppage | PHAK Ch. 7 pp. 7-9–7-10, Fig. 7-11 | Modeled qualitatively; severe state can stop model | Pending |
| Icing ranges and non-boundary qualification | PHAK Ch. 7 pp. 7-9–7-10, Fig. 7-12 | Risk bands only; not a forecast or go/no-go tool | Pending |
| Fixed-pitch vs constant-speed indications | PHAK Ch. 7 pp. 7-10–7-11 | Candidate foregrounds fixed-pitch RPM; constant-speed distinction requires CFI check | Pending |
| Carburetor heat and initial roughness/recovery limits | PHAK Ch. 7 pp. 7-10–7-11; AC 20-113 | Candidate labels model behavior and defers to POH/AFM | Pending |
| Aircraft-specific heat routing and checklist procedure | Applicable aircraft POH/AFM | Not asserted as universal; no aircraft-specific procedure taught | CFI must confirm |
| ACS alignment | FAA-S-ACS-6C current document | Broad PA.I.G/PA.IX.C mapping only | CFI must verify sub-elements |

## Explicit model limits

- All simulation outputs are unitless qualitative teaching indices, not RPM, temperature, pressure, power, icing rate or clearance predictions.
- Timing is accelerated for learning and has no operational meaning.
- The model assumes a representative float-type carburetor and does not reproduce MA-4-5 geometry or any aircraft installation.
- The lab is not a checklist, emergency procedure, dispatch decision, icing forecast, maintenance guide or substitute for the aircraft POH/AFM and instructor instruction.
- Fixed-pitch RPM language is not transferable to constant-speed propeller aircraft without the separate manifold-pressure distinction.
- Idle circuit, accelerator pump, air bleeds, economizer and restart/windmilling behavior are not modeled.

## Qualified CFI acceptance checklist

- [ ] Reviewer identity, CFI qualifications and review date recorded.
- [ ] Every student-facing sentence, label, step, question, feedback, diagnosis and animation reviewed against the cited FAA text.
- [ ] Representative/qualitative/non-procedural framing is adequate at every mode entry point.
- [ ] Carburetor heat wording is compatible with the selected training aircraft POH/AFM.
- [ ] Icing ranges are presented as guidance, not boundaries or a forecast.
- [ ] Fixed-pitch RPM assumption and constant-speed distinction are clear.
- [ ] Severe icing and stopped-engine scenarios do not imply restart, recovery or emergency-procedure instruction.
- [ ] ACS document currency and sub-element mappings are confirmed.
- [ ] CFI signs a separate acceptance record; AI review is not treated as CFI approval.

## Gate status

- Source inspection: **partially verified**; ACS page-level mapping and aircraft-specific POH/AFM review remain open.
- CFI technical review: **pending**.
- Owner visual acceptance: **pending**.
- Release/publication: **not authorized**.
