# LAB003 claim-level source register

Status: **draft. Source check and CFI review remain pending.** This register is not an approval.

## How far the sources can be trusted

- The author of this register **could not fetch FAA text**: the web fetch was refused (2027-01-02).
- Claims were compared with the text extracts in `review-artifacts/sl003/source-cache/` (commit `11108cde`, made by
  another process). Their authenticity, completeness and currency were **not independently confirmed**. The PDF hashes
  were not recomputed. A reviewer should open each source from faa.gov.
- `review-artifacts/sl003/PHASE4_SOURCE_REGISTER.md`, from the same commit, is a claim-area summary with the source URLs.

| Key | Document | Extract used |
|---|---|---|
| P | FAA-H-8083-25C (PHAK), chapter 7 | pp. 7-8 to 7-11, Figures 7-10 to 7-12 |
| A | AC 20-113, induction system icing (extract dated 10/22/81; check it is still current) | paragraph on precautions and procedures |

Support: **S** stated in the extract. **Part** only partly stated. **None** not found. **Model** a teaching choice that
no source is expected to state.

## Parts (`content/carburetion.json`)

| ID | Claim | Support | Source and note |
|---|---|---|---|
| `air-inlet` | Outside air normally enters through a filter | S | P 7-8. "Heat on bypasses the filter": A (unfiltered air in hot position, on some installations) |
| `carb-heat` | Selects heated air; warmer air is less dense, mixture richer, power lower | S | P 7-10 |
| `carb-heat` | Heat source is "commonly a shroud around the exhaust"; less power means less heat | Part | Less heat at closed throttle: P 7-10, A. **The exhaust shroud itself: None** |
| `venturi` | Air speeds up and pressure drops | S | P 7-8 |
| `discharge-nozzle` | Higher pressure in the float chamber pushes fuel into the venturi | S | P Fig. 7-10 |
| `throttle` | Controls how much mixture reaches the cylinders; ice matters most nearly closed | S | P 7-8, 7-10 |
| `float-chamber` | Reservoir with fuel level held by float and needle | S | P 7-8 |
| `float` | Float on a hinged arm rides the fuel | Part | P 7-8 states a needle attached to the float. Hinged arm is a drawing choice |
| `needle-seat` | Low float opens the inlet, high float closes it | S | P 7-8. **P puts the opening at the bottom of the bowl; the model draws the inlet at the top** |
| `mixture` | Meters fuel from idle cutoff to full rich; thinner air gives a richer mixture; follow POH/AFM | S | P 7-9, Fig. 7-10 |
| `outlet` | Mixture leaves for the manifold; vaporization and pressure drop cool the passage | S | P 7-9, Fig. 7-11 |

## Icing risk bands

| ID | Claim | Support | Source and note |
|---|---|---|---|
| `serious` | Most likely below about 70 °F (21 °C), humidity above 80 percent | S | P 7-9 |
| `possible` | Can form up to 100 °F (38 °C) with humidity as low as 50 percent | S | P 7-9 |
| `dry` | The model adds no ice; ranges are not a boundary | Part | "Possible under conditions not depicted": P Fig. 7-12. No ice when dry: Model |

## Status messages

| ID | Claim | Support | Source and note |
|---|---|---|---|
| `normal` | Air and fuel flowing, level kept | Model | |
| `cutoff` | Fuel shut off, engine stopped, restart not simulated | Model | |
| `stoppedIce` | Ice can stop the engine; without exhaust heat, heat cannot be counted on | Part | Stoppage: P 7-9. The rest is model reasoning |
| `melting` | Melting can cause roughness; recovery not assured | S | P 7-10 ("if the accumulation is not too great") |
| `heatWeak` | Too little heat may not keep up | S | P 7-10 (closed throttle) |
| `heatClear` | Clear passage: less dense air, richer, lower RPM | S | P 7-10 |
| `icing` | Gradual RPM loss often first sign (fixed-pitch) | S | P 7-10 |
| `icingHeavy` | Left to build, ice can stop the engine | S | P 7-9 |
| `iceRemains` | Ice stays unless heat removes it | Model | |
| `tooLean` | Very lean runs rough | S | P 7-9 |
| `lean`, `rich` | Side of the band in the model; follow POH/AFM | Model | P 7-9 also says an over-rich mixture can cause roughness and power loss; **the model does not show roughness when rich** |

## Learn steps (`content/carburetion-lesson.json`)

| ID | Claim | Support | Source and note |
|---|---|---|---|
| `air-path` | Filtered air climbs the passage to the engine | S | P 7-8 |
| `venturi` | Pressure fall moves fuel out of the nozzle | S | P 7-8, Fig. 7-10 |
| `float` | Fuel use lowers the float and opens the needle | S | P 7-8 |
| `throttle` | Throttle limits air; fuel follows airflow; idle circuit omitted | Part | P 7-8. "Does not meter fuel directly" is a simplification |
| `mixture` | Full rich at altitude is rich; POH/AFM governs | S | P 7-9 |
| `carb-heat` | Heated air: richer, less power | S | P 7-10 |
| `ice` | Ice on venturi and throttle; slow RPM loss often first sign | S | P 7-9, 7-10. Title "without warning" sits oddly with a step that shows a warning sign |
| `heat-on-ice` | Roughness and further RPM drop first; recovery not assured | S | P 7-10, A |

## Check questions

| ID | Keyed answer | Support | Source |
|---|---|---|---|
| `carb-q1` | Pressure difference moves fuel | S | P Fig. 7-10 |
| `carb-q2` | Needle opens as the float drops | S | P 7-8 |
| `carb-q3` | Throttle regulates mixture to the cylinders | S | P 7-8 |
| `carb-q4` | Richer with altitude | S | P 7-9 |
| `carb-q5` | Less power, richer | S | P 7-10 |
| `carb-q6` | Ice can form on warm humid days | S | P 7-9 |
| `carb-q7` | Rough at first, recovery not guaranteed | S | P 7-10, A |

## Diagnose (`content/carburetion-diagnose.json`)

| ID | Claim | Support | Source and note |
|---|---|---|---|
| `carb-dx-01` | Gradual RPM loss in cool humid air points to ice; expect a further drop; do not remove heat early | S | P 7-10, A |
| `carb-dx-02` | No ice: RPM drops and stays down; heated air bypasses the filter | S | P 7-10, A |
| `carb-dx-03` | Altitude explains a rich reading; a leaking needle is a real fault type | Part | Altitude: P 7-9. Leaking needle: None |
| `carb-dx-04` | Low power gives less heat; apply heat before reducing power | S | P 7-10, A |

## Model behaviour (`lib/carb-sim.js`)

All rates, thresholds, lags, the stall points and the 0 to 1 indices are **Model**. None is data.

## In the sources but not in the lab

For the reviewer to accept or reject: apply full heat at once and keep it until power returns (P 7-10); heat is not for
full-power use and raises operating temperature (P 7-11); partial heat with a carburetor temperature gauge, and full
power if ice persists (A); open the throttle periodically on a descent (P 7-10, A); constant-speed propeller shows
manifold pressure, not RPM (P 7-10); descending from altitude with a leaned mixture (P 7-9).
