# LAB004 Ignition and Magnetos — source and claim register

**Status: candidate source register; not CFI approval or release authorization.** FAA-H-8083-32B was independently retrieved from the official FAA URL on 2027-01-02 and text-extracted locally.

## Official source records

| ID | Source | Revision/date | Pages/sections | URL | Use and limits |
|---|---|---|---|---|---|
| S1 | FAA-H-8083-25C, *Pilot's Handbook of Aeronautical Knowledge* | Current public record; exact edition/page pin to be re-read before release | Chapter 7 ignition system, recorded pp. 7-15–7-16 | https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/phak | General pilot concepts; no aircraft-specific limits or procedures. |
| S2 | FAA-H-8083-32B, *Aviation Maintenance Technician Handbook—Powerplant* | Official FAA PDF; SHA-256 `7fe4ee09e6593af9307df1d1088d93be39ffa3839ad376ed975c0c952a066eb2` | Chapter 4, **Ignition Switches** p. 4-8; **Performing Ignition System Checks** pp. 4-30–4-31; **Ignition Switch Check** p. 4-31; glossary P-lead p. G-19 | https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/amt_powerplant_handbook.pdf | Maintenance reference used only for conceptual P-lead grounding and hot-magneto hazard. No maintenance procedure is taught. |
| S3 | FAA-S-ACS-6C, *Private Pilot—Airplane ACS* | November 2023; effective 2024-05-31 in existing records | Printed p. 7 Task G; printed p. 53 power-loss context | https://www.faa.gov/training_testing/testing/acs/private_airplane_acs_6.pdf | Task/knowledge/risk context only; does not satisfy practical flight skills or checklist requirements. |
| S4 | FAA-H-8083-3C, *Airplane Flying Handbook* | Current public record | Before-takeoff/checklist context | https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/airplane_handbook | POH/AFM remains controlling for aircraft procedures. |
| S5 | Aircraft POH/AFM and approved engine/airframe data | Named configuration required | Start, shutdown, magneto-check and emergency sections | Aircraft-specific source to be supplied before release | No LAB004 aircraft, timing, RPM limit, or procedure is selected. |
| S6 | Public Lycoming and magneto-manufacturer documentation | Configuration-specific revision required | Application, installation and maintenance sections only when a named model is selected | https://lycoming.com/publications/ ; https://championaerospace.com/pdfs/techdocs/F1100/L-1363J_corrected%2020210420.pdf | No part number, timing, geometry or maintenance interval is generalized into LAB004. Rights/applicability remain source-specific. |

## Verified P-lead claims

| Claim ID | Claim | Source | Status and boundary |
|---|---|---|---|
| P1 | A P-lead is the primary lead connecting a magneto's primary winding to the ignition switch. | S2, glossary P-lead p. G-19 | Verified conceptual claim. |
| P2 | The magneto is turned off by grounding its P-lead. | S2, glossary p. G-19; Ignition Switches p. 4-8 | Verified conceptual claim. |
| P3 | An ignition-switch check verifies that magneto ground leads are electrically grounded. | S2, Ignition Switch Check p. 4-31 | Verified source claim; LAB004 does not teach the maintenance test procedure. |
| P4 | If the engine does not cease firing in OFF, an open P-lead may leave a magneto ungrounded; propeller movement can create a personnel hazard. | S2, Performing Ignition System Checks pp. 4-30–4-31 | Verified hazard concept. The lab shows only a warning schematic and “treat propeller as live”; no hand-propping or test technique. |
| P5 | Magneto checks assess magnetos, harnesses and plugs; exact limits are aircraft-specific. | S2, pp. 4-30–4-31 | Verified general context. POH/AFM controls actual limits and procedures. |

## ACS alignment

| Element | Printed page | LAB004 use | Boundary |
|---|---:|---|---|
| `PA.I.G.K1c` | 7 | Powerplant and propeller | Conceptual knowledge only. |
| `PA.I.G.K1f` | 7 | Electrical relationship | Conceptual independence only; no electrical-system procedure. |
| `PA.I.G.K2` | 7 | Abnormal indications/failures | Qualitative diagnosis only. |
| `PA.I.G.R1` | 7 | Detection of malfunctions | Recognition only. |
| `PA.I.G.R2` | 7 | Management of failure | POH/AFM/checklist/instructor remain controlling. |
| `PA.IX.C.K1` | 53 | Power-loss causes | Representative, source-mapped concepts only. |

These mappings do not claim practical flight-skill, checklist, maintenance, or emergency proficiency.

## Claim-level implementation rules

Every learner-facing claim, answer, label, animation and debrief must carry a source ID or `M` model label, exact page/section where available, applicability note and review status. No invented magneto geometry, wiring, timing, RPM-drop limit, part number, operating procedure or maintenance interval may be presented as fact.

## Remaining gates

- Re-read S1 ignition pages and S3 ACS PDF directly before student-facing release.
- Select or explicitly reject a named representative engine/airframe configuration before manufacturer-specific claims.
- Qualified CFI/CFII review of every claim and behavior.
- Owner visual acceptance and separate release authorization.
