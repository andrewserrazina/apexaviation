# Systems Lab v0.2: technical reference register

Every technical statement in the labs must trace to a row here. "Verified" means the document was read and the
cited section checked against the statement during Systems Lab work; "cited, not re-read in v0.2" means it was
verified in earlier work (EP06, Lab 002) and not re-opened for v0.2; "pending" means not obtained.

| ID | Document | Edition | Status | Used by |
|---|---|---|---|---|
| R1 | FAA-H-8083-25C Pilot's Handbook of Aeronautical Knowledge, ch. 8 (Flight Instruments) pp. 8-8 to 8-11 | 2023 | Verified (EP06, APOS `docs/EP06_sources.toml`) | Pitot model, all ps-dx scenarios, Learn |
| R2 | FAA-H-8083-15B Instrument Flying Handbook, ch. 5, pp. 5-2/5-3 | 2012 | Verified (EP06) | Pitot model, ps-dx-01/02/04/05 |
| R3 | FAA-H-8083-3C Airplane Flying Handbook, fig. 18-10 | 2021 | Verified (EP06) | Pitot model error directions |
| R4 | FAA-H-8083-25C PHAK ch. 7 (Aircraft Systems), reciprocating engines and carburetor | 2023 | Cited, not re-read in v0.2 | O-360 Learn, o3-dx-01/03/04, Lab 003 plan |
| R5 | FAA TCDS E-286 Lycoming O-360 series | Rev 20 (2009-08-10) | Verified (Lab 002) | O-360 specification |
| R5a | FAA TCDS E-286 | **Rev 21 (current)** | **Pending: owner to supply** (2026-12-06: third-party copy host unresolvable, DRS browser-only; FINAL_INTEGRATION_REVIEW.md §5) | Release gate |
| R6 | Lycoming Operator's Manual 60297-12 | 8th Ed. 2007 (rev. 2009) | Verified 2026-11-30 | Rotation, numbering, firing order |
| R7 | FAA-H-8083-32B Aviation Maintenance Technician Handbook – Powerplant, ch. 1 | **Edition to confirm** | Cited in DRAFT o3-dx-03/04; **instructor to confirm edition and section** | Valve timing / compression test context |
| R8 | FAA-S-ACS-6C Private Pilot – Airplane ACS | Current | Task level confirmed from production `acs_tasks` (I.G, IX.C); **element codes pending (PDF download refused; HTTP 403 again 2026-12-06; owner to supply)** | ACS tags |
| R9 | Aircraft POH/AFM | Per aircraft | Referenced generically; no POH values are shown | ps-dx-06, safety notes |
| R3a | FAA-H-8083-3C Airplane Flying Handbook, ch. 2, p. 2-21 (Before-Takeoff Check) | 2021 | Verified 2026-12-18 (local copy, APOS `references/faa/AFH`) | o3-dx-07 |
| R4 (SL-001) | FAA-H-8083-25C PHAK ch. 7 pp. 7-9, 7-15/7-16, 7-19/7-20 and Glossary (Detonation, Preignition) | 2023 | **Verified 2026-12-18** for these pages (local copy, APOS `references/faa/PHAK`) | o3-dx-05/06/07 |
| R11 | Lycoming Service Letter L192B, Spark Plug Fouling | 1988-01-19 | **Verified 2026-12-18** (lycoming.com); current and applicable to O-360 series per Lycoming index SSP-112-15 (July 2025) | o3-dx-07 |
| R6 (SL-001 note) | Lycoming Operator's Manual 60297-12 (see R6) | — | Detonation/preignition sections **not read** for SL-001 (current lycoming.com PDF exceeds the fetch tool's size limit); not cited in o3-dx-05/06 | — |
| R10 | Marvel-Schebler / Volare MA-4-5 carburetor documentation | — | **Not obtained** | Lab 003 (planning only) |

## Generic vs aircraft-specific

| Layer | Content | Source rows |
|---|---|---|
| Generic physics | Pitot/static pressures, ISA, instrument response, four-stroke cycle | R1–R4 |
| Engine model | O-360-A4M specification, firing order, timing | R5, R6 (R5a pending) |
| Aircraft | PA-28-140 3-D geometry (AIR-001 educational model); static port on the pitot mast | APOS AIR-001 manifests; not a POH |
| Not modelled | Alternate static source; combined pitot + static icing; carburetor; ignition system | — |

N3939K: no lab states that an O-360 is installed in N3939K or any Apex aircraft.
