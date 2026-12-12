# Systems Lab 003: Carburetion (Marvel-Schebler / Volare MA-4-5) — preproduction plan

Status: **PLANNING ONLY. Not started. Owner approval required to begin (backlog O8).**
Carries forward SYSTEMS_LAB_002_PLAN.md §6. **No numbers are invented:** every value shown to students must come
from a cited document; where none is available the lab shows direction of change only.

## 1. Scope

Float-type carburetor as fitted to the O-360-A4M (TCDS E-286 Rev 20, Note 9: MA-4-5). Teaching goals:
venturi and pressure drop; float, needle and seat; main discharge nozzle; throttle valve; mixture control;
carburetor heat air path; carburetor icing and the rpm signature with a fixed-pitch propeller.

Out of scope: fuel injection, idle/accelerator-pump detail beyond a labelled mention, any statement that the
carburetor is installed in N3939K or another Apex aircraft.

## 2. Sources to obtain before any modelling

| Need | Candidate source | Status |
|---|---|---|
| Carburetor principles, carb heat, icing | PHAK FAA-H-8083-25C ch. 7 | Public; to re-read |
| Icing probability chart | FAA SAIB CE-09-35 / AC 20-113 chart (to confirm which is current) | To confirm |
| MA-4-5 part names and layout | Volare / Precision Airmotive MA-4-5 overhaul or parts manual | **Not obtained**; may be paid — owner decision |
| O-360 operating procedure for carb heat | Operator's Manual 60297-12 (have) + aircraft POH | Generic statements only |

## 3. Model (APOS-owned, parity-tested like Labs 001–002)

Qualitative state model: throttle angle → airflow (normalized 0–1); venturi pressure drop shown as a colour cue,
no units; fuel flow proportional to airflow and mixture position, shown as lean/rich bands; carb heat switches the
air source (filtered ram air vs heated unfiltered air); ice accumulation as a 0–1 state driven by a
temperature/humidity risk band from the cited chart; rpm shown as direction of change only.

## 4. Modes

Explore (cutaway with throttle, mixture, carb heat controls); Learn (8 steps); Check (6–8 questions);
Diagnose (DRAFT until review): gradual rpm loss in descent with icing conditions; carb heat applied → rpm drop then
rise; rough running when leaned; mixture full rich at altitude.

## 5. Milestones

| # | Milestone | Gate |
|---|---|---|
| M0 | Owner approves start and any paid manual purchase | Owner |
| M1 | Source register complete; facts table with status per row | Review |
| M2 | APOS model + tests + export | Tests |
| M3 | Website lab using the v0.2 framework (registry entry status `candidate`) | e2e |
| M4 | Instructor technical review | Instructor |
| M5 | Release decision | Owner |

## 6. Risks

Paid manual access; temptation to show rpm or temperature numbers; icing chart misread as a forecast tool
(must be labelled as risk education, not a go/no-go aid).
