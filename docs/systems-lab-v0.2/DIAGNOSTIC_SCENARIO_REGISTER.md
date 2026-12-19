# Systems Lab v0.2: diagnostic scenario register

All scenarios are **DRAFT (version 0.2.0), instructor review pending**, and visible only on preview hosts.
"Simulated" means the setup actions drive the lab model and the observations are checked against it in tests;
"described" means the model cannot show the fault, so the scenario says so in its setup and limitations.

## Lab 001 Pitot-Static (`content/pitot-static-diagnose.json`)

| ID | Title | Fault | Flight condition | Simulated | Key indication | Sources |
|---|---|---|---|---|---|---|
| ps-dx-01 | The airspeed unwinds in level cruise | Pitot inlet blocked, drain open | Level cruise | Yes | ASI decays toward zero; altimeter, VSI normal | R1, R2 |
| ps-dx-02 | The airspeed climbs with the airplane | Pitot inlet and drain blocked | Climb 3000→3700 ft, 700 fpm | Yes | ASI reads high and rises with altitude | R1, R2 |
| ps-dx-03 | Slowing down, but the airspeed does not move | Pitot inlet and drain blocked | Level deceleration 95→75 kt | Yes | ASI stays at 95 kt | R1 |
| ps-dx-04 | The altimeter freezes in a descent | Static port blocked | Descent 4000→3700 ft | Yes | Altimeter frozen, VSI zero, ASI reads high | R1, R2 |
| ps-dx-05 | Three instruments that disagree | Static port blocked | Climb of 200 ft | Yes | Altimeter frozen, VSI zero, ASI ~70 kt (low) | R1, R2 |
| ps-dx-06 | After selecting the alternate static source | Static blocked, alternate selected | — | **Described** | Direction of typical change only; no aircraft values; POH referenced | R1, R9 |

Calibration note: in the model a blocked static port or trapped pitot line is very sensitive to altitude change
(roughly 400–500 ft drives the ASI to zero), so scenarios use small altitude changes to keep indications readable.

Directive coverage: blocked inlet with open drain (01), trapped pressure (02, 03), static blocked (04), conflicting
indications (05), altitude changes (02, 04, 05), alternate static (06, described).

## Lab 002 Inside the Engine (`content/o360-four-stroke-diagnose.json`)

| ID | Title | Setup | Simulated | Teaches | Sources |
|---|---|---|---|---|---|
| o3-dx-01 | Which stroke is cylinder 1 in? | Crank 330° | Yes | Reading stroke from crank angle; spark at 25° BTC | R4, R5 |
| o3-dx-02 | Which cylinder fires next? | Crank 370° | Yes | Firing order 1-3-2-4, 180° interval | R6, R4 |
| o3-dx-03 | A valve open at the wrong time | Crank 450° | **Described** | Why a valve open in the power stroke loses power | R4, R7 (edition to confirm) |
| o3-dx-04 | A cylinder that will not hold compression | Crank 560° (cyl 2 compressing) | **Described** | Compression loss symptoms; maintenance check | R4, R7 |

Only scenarios the cycle model supports are simulated (directive: "only what the model supports").

### SL-001 Diagnose v1 draft (`content/o360-engine-diagnose.json` 0.3.0; registry `content` points here)

Carries o3-dx-01 … 04 unchanged from the approved 0.2.0 file above (which is kept as the approval record), plus:

| ID | Title | Setup | Simulated | Teaches | Sources |
|---|---|---|---|---|---|
| o3-dx-05 | Ignition before the spark: preignition | Crank 330° (reference) | **Described** | Preignition cause and timing, engine risk, not separable from detonation by indications | R4 (pp. 7-19/7-20, glossary), R5, R9 |
| o3-dx-06 | When part of the mixture explodes: detonation | Crank 370° (reference) | **Described** | Detonation vs normal combustion and preignition, contributing factors, POH/AFM response | R4 (pp. 7-9, 7-19/7-20, glossary), R9 |
| o3-dx-07 | A rough magneto check: could it be a fouled plug? | Crank 336° (reference) | **Described** | Magneto check interpretation, fouling as a possibility, no-go decision | R4 (pp. 7-9, 7-15/7-16), R3a, R9 |

Details, conflicts and review checklist: `SL001_ENGINE_DIAGNOSE_V1.md`.

## Scoring

Each step has one `best`, zero or more `plausible` and the rest `incorrect` choices. Score = steps answered
`best`; a scenario is "passed" (shown as Interpreted) only when every step is `best`. Attempts are stored with the
scenario id and a client UUID for idempotent retries (needs v172).
