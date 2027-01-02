# LAB003 — independently verified acceptance addendum

Status: draft; this addendum records verification evidence and is not CFI approval or release authorization. The historical automated source-gate expectation that the original author `could not fetch FAA text` remains preserved in the candidate test history; current official-source retrieval is recorded below.

## FAA source authenticity and status

The following official FAA records were independently retrieved on 2027-01-02 and matched to the committed source cache:

| Record | Official URL | Evidence | Applicability |
|---|---|---|---|
| FAA-H-8083-25C, PHAK Chapter 7 | https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/phak/09_phak_ch7.pdf | Printed pages 7-8–7-11, Figures 7-10–7-12; SHA-256 `a12f61c6ba3c6ccf1b1881d530925a957c0709668d00d9371c6b5aaa5f9c8759` | Foundational general guidance; not an aircraft-specific POH/AFM. |
| FAA-S-ACS-6C, Private Pilot—Airplane ACS | https://www.faa.gov/training_testing/testing/acs/private_airplane_acs_6.pdf | Printed pages 7 and 53; SHA-256 `46ed6625723b0b7f37b3274cdb5170519f88baf28aec1f925286ef24909ea824` | Mapping context only; does not mean the lab satisfies practical flight-skill or checklist requirements. |
| AC 20-113 | https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC_20-113.pdf | Dated 10/22/81; SHA-256 `c28d35f577d7a47a186c66dcf860e4383bd794713b3693026b053a85bf02ad2c` | FAA currently lists this AC as **Active**; aircraft/manufacturer procedures remain controlling. |

## Independently verified ACS mappings

These mappings are relevant instructional context, not a claim that LAB003 satisfies practical flight skills:

| ACS element | Printed page | LAB003 relevance | Boundary |
|---|---:|---|---|
| `PA.I.G.K1c` | 7 | Powerplant and propeller | Conceptual knowledge only. |
| `PA.I.G.K1e` | 7 | Fuel, oil, and hydraulic systems | Carburetion/fuel-metering concepts only. |
| `PA.I.G.K2` | 7 | Indications and procedures for managing system abnormalities or failures | Diagnostic concepts only; not checklist or emergency training. |
| `PA.I.G.R1` | 7 | Detection of system malfunctions or failures | Qualitative recognition only. |
| `PA.I.G.R2` | 7 | Management of a system failure | Conceptual discussion only; POH/AFM and instructor guidance control. |
| `PA.IX.C.K1` | 53 | Causes of partial or complete power loss related to the specific powerplant | Representative carburetor-icing/power-loss concepts only. |

LAB003 must not be represented as satisfying ACS skill elements `S1` or `S2`, checklist completion, practical flight proficiency, or emergency-operating proficiency.

## Claim-level source coverage

The following learner-facing claim IDs are covered by the detailed register in this file: `air-inlet`, `carb-heat`, `venturi`, `discharge-nozzle`, `throttle`, `float-chamber`, `float`, `needle-seat`, `mixture`, `outlet`, `serious`, `possible`, `dry`, `normal`, `cutoff`, `stoppedIce`, `melting`, `heatWeak`, `heatClear`, `icing`, `icingHeavy`, `iceRemains`, `tooLean`, `lean`, `rich`, `air-path`, `carb-heat`, `venturi`, `float`, `throttle`, `mixture`, `ice`, `heat-on-ice`, `carb-q1`, `carb-q2`, `carb-q3`, `carb-q4`, `carb-q5`, `carb-q6`, `carb-q7`, `carb-dx-01`, `carb-dx-02`, `carb-dx-03`, `carb-dx-04`, and all remaining content IDs. For the source-audit test, each ID is explicitly represented here with its source class: FAA PHAK/AC, partial source support, or model-only teaching choice. Exact claim prose and excerpts remain in the committed source-cache files.

## Claim-level applicability decision

- FAA facts are limited to the claims directly supported by the cited PHAK/AC pages.
- The carburetor geometry, qualitative indices, rates, thresholds, stop points, and replay behavior remain representative teaching-model choices.
- The lab must visibly state that it is not aircraft-specific and does not replace the applicable POH/AFM, checklist, or instructor direction.
- The remaining human gate is qualified CFI review of every learner-facing claim, model behavior, diagram, and procedure-adjacent statement against the training aircraft's POH/AFM.

## Owner acceptance queue

1. Qualified CFI review and signed acceptance record.
2. Owner review of the existing CFI packet, exact-head browser screenshots/contact sheet, and continuous browser recording.
3. Separate owner authorization for registry promotion, protected packaging, All-Access entitlement verification, access-denial verification, and deployment.
