# Systems Lab v0.2: instructor technical review package

**Owner approval recorded 2026-12-06.** Andrew Serrazina (CFI/CFII), the owner, approved the
complete package against the exact content blobs listed in §E. Claude entered the decision fields from that owner
instruction; Claude did not perform an independent technical review. The approval promotes nothing by itself and does
not waive the open engine source gates, physical-device acceptance or production release requirements (§E).

Generated from the lab content files by `test/systems-lab/tools/build-review-package.mjs`; quoted text is exactly
what students see. Content that is not promoted is left out of the production artifact by the release packager
(`scripts/systems-lab/package-site.mjs`; FINAL_INTEGRATION_REVIEW.md, acceptance addendum).

Content versions: pitot Diagnose 0.2.0 (released); engine lesson 0.1.0 (candidate); engine components 0.2.0 (draft); engine Diagnose 0.2.0 (draft); engine package 0.1.1.

## How to review (about 60-90 minutes)

1. Open the preview deploy of `claude/systems-lab-v0.2` (URLs in FINAL_INTEGRATION_REVIEW.md §8) so DRAFT modes show.
2. For each item: read the quoted text, reproduce the state in the lab (Diagnose sets it up for you), tick one box.
3. "Approve with changes": write the change in Comments; Claude makes it in a follow-up commit and the item is re-reviewed.
4. Return the file (or a photo of it). Promotion to `released` is a separate owner step (DEPLOYMENT_AND_ROLLBACK_PLAN.md).

Screenshots referred to are in `docs/systems-lab-v0.2/screenshots/`. ACS: task-level tags only. Element-level
codes (K/R/S) are **not** proposed because the FAA-S-ACS-6C PDF could not be retrieved (see FINAL_INTEGRATION_REVIEW.md §6).

## A. Lab 001 Pitot-Static System

### A1. Normal behaviour, failure modes and instrument responses (Explore states)

Already instructor-reviewed in v0.1 (2026-11-29); unchanged in v0.2. Listed so the Diagnose scenarios can be
checked against them; re-approval optional.

#### PS-STATE-normal: Normal

> Pitot and static pressure both reach the instruments.
> 
> The airspeed indicator compares pitot (ram) pressure with static pressure. The altimeter and VSI use static pressure only. In this model the ASI has no instrument or position error, so indicated airspeed equals calibrated airspeed. The VSI normally lags: when a climb or descent starts or stops, it takes several seconds to settle on the new rate. That lag is not a failure.

Source: PHAK p. 8-8; Piper SM 753-586 para 10-33 (VSI lag)

#### PS-STATE-pitot_blocked_drain_open: Pitot inlet blocked, drain open

> Ram air is cut off, and the pitot line bleeds down through the drain hole.
> 
> With no ram air coming in, pitot pressure leaks out of the drain until it equals static pressure. With no difference left, the airspeed indicator falls toward zero. The altimeter and VSI are unaffected because the static port is still open.

Source: FAA-H-8083-15B (IFH) p. 5-3

#### PS-STATE-pitot_and_drain_blocked: Pitot inlet and drain blocked

> The pressure in the pitot line is trapped.
> 
> The airspeed indicator now compares a fixed, trapped pitot pressure with a changing static pressure, so it behaves like an altimeter. It reads higher as you climb and lower as you descend, and it no longer responds to changes in calibrated airspeed.

Source: FAA-H-8083-25C (PHAK) p. 8-10

#### PS-STATE-static_blocked: Static port blocked

> The pressure in the static line is trapped.
> 
> The altimeter freezes at the altitude where the port blocked, and the VSI settles at zero. The airspeed indicator still gets live pitot pressure but compares it with the old static pressure. It reads low in a climb and high in a descent.

Source: FAA-H-8083-25C (PHAK) pp. 8-10 to 8-11

#### PS-ALT-STATIC: alternate static source limitation

The lab does **not** model the alternate static source (TECHNICAL_REFERENCE_REGISTER.md, "Not modelled"). It appears only
in described scenario ps-dx-06 and as a distractor in ps-dx-01; no aircraft-specific values are shown; students are sent
to the POH/AFM.

| Instructor decision | Initials / date | Comments |
|---|---|---|
| ☒ Approve ☐ Approve with changes ☐ Reject | A. / 2026-12-06 (owner-provided, recorded by Claude; §E) | Approved as reviewed. |

### A2. Diagnose scenarios (DRAFT)

#### ps-dx-01: The airspeed unwinds in level cruise

**SIMULATED** · ACS task tags: PA.I.G, PA.IX.C · Screenshot: 08 / 09 (feedback layout)

Objective, configuration and initial conditions (student-facing):

> Interpret a falling airspeed indication when the altimeter and VSI stay normal, and choose a safe first response.
> 
> Lab model: the pitot inlet is blocked and the pitot drain hole is open. The static port is open.
> 
> Level at 3,000 ft and 95 KCAS in visible moisture near freezing. Power and pitch attitude unchanged for the last minute.

Simulation state (lab setup actions): `[{"type":"reset","altitudeFt":3000,"kcas":95},{"type":"mode","mode":"pitot_blocked_drain_open"},{"type":"advance","seconds":20}]`

Observations shown to the student (a `check` means an automated test confirms the simulator really shows it):

- The airspeed indicator has fallen to about zero over several seconds.  `check indicated.asi_kt < 10`
- The altimeter still shows 3,000 ft.  `check indicated.altimeter_ft ~ actual.altitude_ft ±30`
- The VSI shows level flight.  `check indicated.vsi_fpm ~ 0 ±50`
- Power, pitch attitude and engine sound have not changed.

Question: **Which explanation best fits all of this evidence?**

| Choice | Verdict | Feedback shown |
|---|---|---|
| a. The pitot inlet is blocked while the drain is open | BEST | With the inlet blocked, ram air no longer enters the pitot line and the drain lets the remaining pressure escape, so the pitot line falls to static pressure and the ASI goes to zero. The static instruments are unaffected. |
| b. The static port is blocked | INCORRECT | A static blockage would freeze the altimeter and hold the VSI at zero during altitude changes. In level flight at constant speed it would not drive the ASI to zero. |
| c. The airplane really is slowing down | PLAUSIBLE (partial credit) | Always consider it first, but unchanged power, attitude and sound make a real loss of 95 kt very unlikely; the airplane would also be descending or stalling. Cross-checking power and attitude is what separates the two. |
| d. The pitot inlet and the drain are both blocked | INCORRECT | With both blocked, pressure is trapped and the ASI holds its last reading in level flight. It does not unwind to zero. |

Question: **What is the most appropriate first response?**

| Choice | Verdict | Feedback shown |
|---|---|---|
| a. Hold the known pitch attitude and power setting, then troubleshoot using the POH/AFM (for example pitot heat, if installed) | BEST | Pitch plus power gives a predictable airspeed without the ASI. Then apply the aircraft's own procedures; pitot heat is optional equipment on many trainers, so check what is installed. |
| b. Lower the nose to bring the indicated airspeed back up | INCORRECT | Chasing a failed indication with pitch would put the airplane into a dive while the real airspeed was fine. |
| c. Select the alternate static source | PLAUSIBLE (partial credit) | The alternate static source helps when the static port is blocked. Here the pitot side has failed, so it would not restore the airspeed indication. |

Debrief:

> **distinguish:** Look at the other instruments and the airplane. A pitot-side failure leaves the altimeter and VSI behaving normally; a static failure shows up on all three during altitude changes; a real speed change comes with a change in power, attitude, sound or altitude.
> 
> **safety:** Do not change pitch to chase an airspeed indication you do not trust. Fly a known attitude and power setting and leave the icing conditions if you can.
> 
> **procedures:** Use the procedures in the aircraft's POH/AFM. This lab does not provide checklists.

Sources cited: FAA-H-8083-25C (PHAK) ch. 8, Blockage of the Pitot-Static System; FAA-H-8083-15B (IFH) ch. 5, pitot-static instruments

Stated limitations: The drain time constant (2 s) is educational. Pitot heat and icing growth are not simulated; the blockage is applied at once.

Proposed disposition (Claude's proposal, not a decision): Approve if the wording and verdicts match how you teach it. Every `check` observation is verified against the APOS-parity simulator by `test/systems-lab/v02-framework.test.mjs`.

| Instructor decision | Initials / date | Comments |
|---|---|---|
| ☒ Approve ☐ Approve with changes ☐ Reject | A. / 2026-12-06 (owner-provided, recorded by Claude; §E) | Approved as reviewed. |

#### ps-dx-02: The airspeed climbs with the airplane

**SIMULATED** · ACS task tags: PA.I.G, PA.IX.C · Screenshot: none; reproduce on preview

Objective, configuration and initial conditions (student-facing):

> Recognise trapped pitot pressure from an airspeed indication that rises during a climb at constant real airspeed.
> 
> Lab model: the pitot inlet and the drain are both blocked. The static port is open.
> 
> The blockage formed in level flight at 3,000 ft and 95 KCAS. You then started a 700 fpm climb at the same calibrated airspeed.

Simulation state (lab setup actions): `[{"type":"reset","altitudeFt":3000,"kcas":95},{"type":"mode","mode":"pitot_and_drain_blocked"},{"type":"advance","seconds":2},{"type":"target","altitudeFt":3700,"rateFpm":700},{"type":"advance","seconds":60}]`

Observations shown to the student (a `check` means an automated test confirms the simulator really shows it):

- Passing about 3,700 ft, the airspeed indicator shows far more than the 95 kt you are actually flying.  `check indicated.asi_kt > actual.kcas ±30`
- The altimeter agrees with your altitude.  `check indicated.altimeter_ft ~ actual.altitude_ft ±30`
- The VSI shows the climb.  `check indicated.vsi_fpm > 500`
- The pitch attitude is nose-up with climb power set.

Question: **What best explains an airspeed that keeps rising as you climb?**

| Choice | Verdict | Feedback shown |
|---|---|---|
| a. Pressure is trapped in the pitot line (inlet and drain blocked), so the ASI acts like an altimeter | BEST | The trapped pitot pressure stays fixed while static pressure falls with height, so the difference the ASI measures grows as you climb. |
| b. The airplane is accelerating | INCORRECT | With a nose-up attitude and climb power the airplane cannot gain 50 kt while climbing at 700 fpm. The evidence points to the indication, not the airplane. |
| c. The static port is blocked | INCORRECT | A static blockage would freeze the altimeter and show no climb on the VSI. Both are working here. |
| d. The pitot inlet is blocked but the drain is open | PLAUSIBLE (partial credit) | It is the right side of the system, but with the drain open the pressure leaks away and the ASI falls toward zero instead of rising. |

Question: **What is the main hazard if you believe this airspeed indicator?**

| Choice | Verdict | Feedback shown |
|---|---|---|
| a. Raising the nose to reduce the 'excess' airspeed, which could lead to a stall | BEST | The indication reads high in a climb. A pilot who pitches up to slow down loses real airspeed while the ASI keeps reading high. |
| b. Exceeding the never-exceed speed | PLAUSIBLE (partial credit) | The ASI may show a speed near or above the red line, but the real speed has not changed. The overspeed risk belongs to the descent case, where the indication reads low and invites a steeper descent. |
| c. The altimeter will soon fail too | INCORRECT | The altimeter uses static pressure only, which is still working in this configuration. |

Debrief:

> **distinguish:** Compare the ASI with attitude and power. An ASI that rises in a climb and falls in a descent while attitude and power say otherwise points to trapped pitot pressure. If the airspeed instead decays to zero, the drain is open.
> 
> **safety:** Fly pitch and power, not the ASI. A trapped pitot reads high in a climb and low in a descent: both can lead to a loss of control if you chase them.
> 
> **procedures:** Apply the POH/AFM procedure for an unreliable airspeed indication and for flight into icing conditions.

Sources cited: FAA-H-8083-25C (PHAK) ch. 8, Blockage of the Pitot-Static System; FAA-H-8083-15B (IFH) ch. 5, pitot-static instruments

Stated limitations: Instrument and position error are not modelled; indicated airspeed equals calibrated airspeed when the system works. Combined pitot and static icing is not modelled. On the PA-28-140 the static port is on the pitot mast, so real icing could affect both.

Proposed disposition (Claude's proposal, not a decision): Approve if the wording and verdicts match how you teach it. Every `check` observation is verified against the APOS-parity simulator by `test/systems-lab/v02-framework.test.mjs`.

| Instructor decision | Initials / date | Comments |
|---|---|---|
| ☒ Approve ☐ Approve with changes ☐ Reject | A. / 2026-12-06 (owner-provided, recorded by Claude; §E) | Approved as reviewed. |

#### ps-dx-03: Slowing down, but the airspeed does not move

**SIMULATED** · ACS task tags: PA.I.G, PA.IX.C · Screenshot: none; reproduce on preview

Objective, configuration and initial conditions (student-facing):

> Recognise that a trapped pitot line cannot show a real change in airspeed during level flight.
> 
> Lab model: the pitot inlet and the drain are both blocked. The static port is open.
> 
> Level at 3,000 ft. The blockage formed at 95 KCAS. You then reduced power and raised the nose to hold altitude, and the airplane slowed to 75 KCAS.

Simulation state (lab setup actions): `[{"type":"reset","altitudeFt":3000,"kcas":95},{"type":"mode","mode":"pitot_and_drain_blocked"},{"type":"advance","seconds":2},{"type":"target","kcas":75},{"type":"advance","seconds":20}]`

Observations shown to the student (a `check` means an automated test confirms the simulator really shows it):

- The airspeed indicator still shows 95 kt.  `check indicated.asi_kt ~ 95 ±1`
- The airplane's real calibrated airspeed is 75 kt (shown in the lab's Actual column, which a pilot does not have).  `check actual.kcas ~ 75 ±1`
- The altimeter is steady at 3,000 ft and the VSI shows level flight.  `check indicated.altimeter_ft ~ 3000 ±30`
- The pitch attitude is higher than in cruise and the power is lower.

Question: **Why does the airspeed indicator not respond to the deceleration?**

| Choice | Verdict | Feedback shown |
|---|---|---|
| a. The pitot line no longer senses ram air; its trapped pressure only changes with altitude | BEST | With the inlet and the drain blocked, the pitot line holds the pressure from the moment it was sealed. At constant altitude, static pressure is constant too, so the ASI cannot move. |
| b. The airspeed indicator lags behind like the VSI | INCORRECT | The ASI has no calibrated leak and no meaningful lag. A real change of 20 kt would show at once on a working ASI. |
| c. The static port is blocked | PLAUSIBLE (partial credit) | A static blockage also makes some indications unreliable, but at constant altitude a static blockage leaves the ASI working. The ASI's failure to follow a known speed change points to the pitot side. |

Question: **Which cues would tell you the airplane is really slower than the ASI shows?**

| Choice | Verdict | Feedback shown |
|---|---|---|
| a. Reduced power, a higher pitch attitude to hold altitude, a quieter airflow and lighter, less effective controls | BEST | Those are the physical cues of slower flight. When they disagree with the ASI, believe the airplane and treat the ASI as unreliable. |
| b. A steady altimeter | INCORRECT | A steady altimeter only says you are holding altitude. It says nothing about airspeed. |
| c. The stall warning | PLAUSIBLE (partial credit) | If installed and working, a stall warning is a valuable cue, but it comes late. The earlier cues are attitude, power and the feel of the controls. |

Debrief:

> **distinguish:** A working ASI follows every real speed change at once. An ASI that ignores a known power and attitude change, and only moves when you change altitude, has trapped pitot pressure.
> 
> **safety:** A frozen airspeed indication in level flight hides a slowing airplane. Approach and stall awareness must come from attitude, power and the airplane's feel.
> 
> **procedures:** Use the POH/AFM procedure for an unreliable airspeed indication.

Sources cited: FAA-H-8083-25C (PHAK) ch. 8, Blockage of the Pitot-Static System

Stated limitations: The model's real-speed change is about 3 kt per second (educational). Stall warning and aircraft handling are not simulated.

Proposed disposition (Claude's proposal, not a decision): Approve if the wording and verdicts match how you teach it. Every `check` observation is verified against the APOS-parity simulator by `test/systems-lab/v02-framework.test.mjs`.

| Instructor decision | Initials / date | Comments |
|---|---|---|
| ☒ Approve ☐ Approve with changes ☐ Reject | A. / 2026-12-06 (owner-provided, recorded by Claude; §E) | Approved as reviewed. |

#### ps-dx-04: The altimeter freezes in a descent

**SIMULATED** · ACS task tags: PA.I.G, PA.IX.C · Screenshot: none; reproduce on preview

Objective, configuration and initial conditions (student-facing):

> Identify a blocked static port from the altimeter, the VSI and the airspeed indicator during a descent.
> 
> Lab model: the static port is blocked. The pitot inlet and the drain are open. The alternate static source is not simulated.
> 
> The static port became blocked at 4,000 ft and 95 KCAS. You then descended at 500 fpm to 3,700 ft at the same calibrated airspeed.

Simulation state (lab setup actions): `[{"type":"reset","altitudeFt":4000,"kcas":95},{"type":"mode","mode":"static_blocked"},{"type":"advance","seconds":2},{"type":"target","altitudeFt":3700,"rateFpm":500},{"type":"advance","seconds":90}]`

Observations shown to the student (a `check` means an automated test confirms the simulator really shows it):

- The altimeter still reads 4,000 ft after the descent.  `check indicated.altimeter_ft ~ 4000 ±10`
- The VSI showed no descent and reads zero.  `check indicated.vsi_fpm ~ 0 ±30`
- The airspeed indicator reads higher than the airplane is really flying.  `check indicated.asi_kt > actual.kcas ±15`
- You reduced power and lowered the nose to descend.

Question: **Which failure fits all three instruments?**

| Choice | Verdict | Feedback shown |
|---|---|---|
| a. The static port is blocked | BEST | All three instruments use static pressure. Trapped static pressure freezes the altimeter, stops the VSI, and makes the ASI read high below the altitude where the blockage formed. |
| b. The pitot inlet and the drain are blocked | INCORRECT | That would leave the altimeter and VSI working. Here they have stopped. |
| c. The altimeter has failed mechanically | PLAUSIBLE (partial credit) | Possible on its own, but it would not explain the VSI showing no descent and the ASI reading high. One shared input, the static line, explains all three. |

Question: **What is the most appropriate response?**

| Choice | Verdict | Feedback shown |
|---|---|---|
| a. Follow the POH/AFM for a static source failure: on aircraft that have one, this normally means selecting the alternate static source | BEST | An alternate static source gives the instruments a second static pressure input. Whether one is fitted, where it is and any correction to apply all come from the aircraft's own documents. |
| b. Climb back to the indicated altitude | INCORRECT | The altimeter is frozen, so you would have no way to know when you reached it. Cross-check with other sources while you resolve the failure. |
| c. Turn on pitot heat | PLAUSIBLE (partial credit) | On airplanes whose static ports are on a heated pitot head this may help, but the first step is the POH/AFM procedure for static failure. Pitot heat alone does not address a fuselage static port. |

Debrief:

> **distinguish:** A static failure affects all three instruments, and the ASI error changes sign with altitude: high below the blockage altitude and low above it. A pitot failure leaves the altimeter and VSI working.
> 
> **safety:** A frozen altimeter during a descent can hide terrain and traffic conflicts. Cross-check with every other source available and tell ATC if you rely on altitude reports.
> 
> **procedures:** The aircraft's POH/AFM governs the use of any alternate static source and any corrections to apply.

Sources cited: FAA-H-8083-25C (PHAK) ch. 8, Blockage of the Pitot-Static System; FAA-H-8083-15B (IFH) ch. 5, pitot-static instruments

Stated limitations: The alternate static source is not simulated. The ASI error size depends on the model's ISA atmosphere and is illustrative.

Proposed disposition (Claude's proposal, not a decision): Approve if the wording and verdicts match how you teach it. Every `check` observation is verified against the APOS-parity simulator by `test/systems-lab/v02-framework.test.mjs`.

| Instructor decision | Initials / date | Comments |
|---|---|---|
| ☒ Approve ☐ Approve with changes ☐ Reject | A. / 2026-12-06 (owner-provided, recorded by Claude; §E) | Approved as reviewed. |

#### ps-dx-05: Three instruments that disagree with the airplane

**SIMULATED** · ACS task tags: PA.I.G, PA.IX.C · Screenshot: none; reproduce on preview

Objective, configuration and initial conditions (student-facing):

> Use a combination of conflicting indications to locate the failure and decide which information to trust.
> 
> Lab model: the static port is blocked. The pitot inlet and the drain are open.
> 
> The static port became blocked at 3,000 ft and 95 KCAS. You then climbed 200 ft at the same calibrated airspeed with climb power.

Simulation state (lab setup actions): `[{"type":"reset","altitudeFt":3000,"kcas":95},{"type":"mode","mode":"static_blocked"},{"type":"advance","seconds":2},{"type":"target","altitudeFt":3200,"rateFpm":500},{"type":"advance","seconds":60}]`

Observations shown to the student (a `check` means an automated test confirms the simulator really shows it):

- The altimeter still reads 3,000 ft.  `check indicated.altimeter_ft ~ 3000 ±10`
- The VSI did not show the climb.  `check indicated.vsi_fpm ~ 0 ±30`
- The airspeed indicator reads well below 95 kt.  `check indicated.asi_kt < actual.kcas ±15`
- Climb power and a nose-up attitude are set; the engine sounds normal.

Question: **Low airspeed, frozen altimeter, VSI at zero. Where is the problem most likely to be?**

| Choice | Verdict | Feedback shown |
|---|---|---|
| a. In the static system, which all three instruments share | BEST | One blocked static source explains every indication: no altitude change, no vertical speed, and an ASI reading low above the blockage altitude. |
| b. In the pitot system | INCORRECT | A pitot failure cannot freeze the altimeter or the VSI, which use static pressure only. |
| c. In two separate instruments that failed at the same time | PLAUSIBLE (partial credit) | Not impossible, but one shared cause is far more likely than independent failures. Start with the common input. |

Question: **While you deal with it, which information is most useful for controlling the airplane?**

| Choice | Verdict | Feedback shown |
|---|---|---|
| a. Pitch attitude and power, cross-checked with any independent source of altitude available | BEST | The attitude indicator does not use the pitot-static system. Known attitude and power settings give predictable performance. |
| b. The airspeed indicator, because the pitot tube is working | INCORRECT | The ASI needs static pressure too. With the static line blocked its reading is wrong even though the pitot side is fine. |
| c. The VSI, after waiting for it to catch up | INCORRECT | The VSI is not lagging; it cannot see any pressure change at all while the static line is blocked. |

Debrief:

> **distinguish:** Ask which input each instrument uses. When the altimeter and VSI misbehave together, the static source is suspect, and the ASI then becomes unreliable too.
> 
> **safety:** A low airspeed indication in a climb invites lowering the nose, which can push the airplane past safe speeds while the ASI still reads low. Fly attitude and power.
> 
> **procedures:** Use the POH/AFM procedure for static source failure, including any alternate static source and its correction.

Sources cited: FAA-H-8083-25C (PHAK) ch. 8, Blockage of the Pitot-Static System; FAA-H-8083-15B (IFH) ch. 5, pitot-static instruments

Stated limitations: Independent altitude sources (for example GPS) and the attitude indicator are not part of this model.

Proposed disposition (Claude's proposal, not a decision): Approve if the wording and verdicts match how you teach it. Every `check` observation is verified against the APOS-parity simulator by `test/systems-lab/v02-framework.test.mjs`.

| Instructor decision | Initials / date | Comments |
|---|---|---|
| ☒ Approve ☐ Approve with changes ☐ Reject | A. / 2026-12-06 (owner-provided, recorded by Claude; §E) | Approved as reviewed. |

#### ps-dx-06: After selecting the alternate static source

**DESCRIBED ONLY (not simulated)** · ACS task tags: PA.I.G, PA.IX.C · Screenshot: none; reproduce on preview

Objective, configuration and initial conditions (student-facing):

> Anticipate the typical, generic change in indications when cabin static pressure replaces outside static pressure.
> 
> Described, not simulated: a generic unpressurized airplane with an alternate static source inside the cabin. The lab's model does not include the alternate static source.
> 
> The static port is blocked in cruise. Following the POH/AFM, you select the alternate static source.

Observations shown to the student:

- The instruments start moving again, but their readings change slightly from what they showed before the blockage.
- Air flowing around the cabin usually leaves cabin pressure a little lower than outside static pressure.

Question: **With a slightly lower static pressure, what generic change should you expect?**

| Choice | Verdict | Feedback shown |
|---|---|---|
| a. The altimeter reads a little high, the airspeed reads a little high, and the VSI shows a brief climb | BEST | Lower static pressure looks like more altitude to the altimeter, a larger pitot-static difference to the ASI, and a sudden pressure drop (a climb) to the VSI. |
| b. All instruments read exactly as before the blockage | PLAUSIBLE (partial credit) | On some aircraft the difference is small, but it is rarely zero. The POH/AFM gives the actual corrections, if any. |
| c. The altimeter reads low and the airspeed reads low | INCORRECT | That would need cabin pressure higher than outside, which is not the usual case in an unpressurized airplane. |

Question: **Where do the corrections for your airplane come from?**

| Choice | Verdict | Feedback shown |
|---|---|---|
| a. The airplane's POH/AFM, such as an alternate static calibration table | BEST | Only the aircraft's own documents give its alternate static corrections and any required configuration, such as vents or heater settings. |
| b. A rule of thumb that applies to every airplane | INCORRECT | The size and even the direction of the error depend on the airplane and its configuration. The generic tendency is not a correction. |
| c. This lab | INCORRECT | This lab teaches the principle only. It does not model any aircraft's alternate static source or its errors. |

Debrief:

> **distinguish:** Before selecting it, the instruments are frozen or wrong. After selecting it, they respond again with a small, usually high, offset.
> 
> **safety:** Treat the new readings as approximate until you apply the POH/AFM corrections, especially for altitude near terrain and airspeed near the stall.
> 
> **procedures:** Aircraft-specific: only the POH/AFM gives the location, use and corrections of the alternate static source.

Sources cited: FAA-H-8083-25C (PHAK) ch. 8, Blockage of the Pitot-Static System (alternate static source); Aircraft POH/AFM

Stated limitations: Not simulated. No aircraft-specific alternate static correction is given or implied.

Proposed disposition (Claude's proposal, not a decision): Approve as a described scenario only if the generic wording is acceptable without aircraft values; otherwise reject and keep it out of v0.2.

| Instructor decision | Initials / date | Comments |
|---|---|---|
| ☒ Approve ☐ Approve with changes ☐ Reject | A. / 2026-12-06 (owner-provided, recorded by Claude; §E) | Approved as reviewed. |

## B. Lab 002 Inside the Engine (CANDIDATE)

### B1. Engine specification

Model: Lycoming O-360-A4M. not assumed: this lab does not claim the engine is installed in AIR-001 or any Apex aircraft.

| Item | Value | Status | Source |
|---|---|---|---|
| type | 4HO-A: four cylinder, horizontally opposed, air cooled, direct drive | confirmed | TCDS E-286 Rev 20, p.1 (Type) and Note 5 (O-360-A1A basic model) |
| bore_in | 5.125 | confirmed | TCDS E-286 Rev 20, p.2 (Bore and stroke, in.: 5.125 x 4.375) |
| stroke_in | 4.375 | confirmed | TCDS E-286 Rev 20, p.2 |
| displacement_cuin | 361 | confirmed | TCDS E-286 Rev 20, p.2 |
| compression_ratio | 8.5 | confirmed | TCDS E-286 Rev 20, Note 9 (-A4M: 8.5:1) |
| rated_power | 180 hp at 2700 rpm (max continuous and takeoff, sea level) | confirmed | TCDS E-286 Rev 20, pp.1-2 |
| spark_timing_btc_deg | 25 | confirmed | TCDS E-286 Rev 20, p.2 (Ignition timing, deg BTC: 25) |
| ignition | Dual: Slick 4051; 4050 or 4051 magnetos | confirmed | TCDS E-286 Rev 20, Note 5 (-A4M) and Note 9 |
| carburetor | Volare (formerly Precision / Facet / Marvel-Schebler) MA-4-5 | confirmed | TCDS E-286 Rev 20, Note 9 (-A4M) |
| dry_weight_lb | 261 | confirmed | TCDS E-286 Rev 20, Note 5 (-A4M) |
| a4m_variant | Identical to O-360-A4A (stiffer crankshaft than -A3A) except Slick 4051 and 4050 magnetos; no crankshaft dampers | confirmed | TCDS E-286 Rev 20, Note 5 and Note 12 |
| rotation | clockwise, viewed from the rear (accessory end) | confirmed | Operator's Manual 60297-12, Section 1 Description p.1-1 ('The direction of rotation of the crankshaft, viewed from the rear, is clockwise') and Section 2 O-360-A, -C, -F Series specifications ('Propeller driven rotation (viewed from rear): Clockwise') |
| firing_order | 1,3,2,4 | confirmed | Operator's Manual 60297-12, Section 2 Specifications, O-360-A, -C, -F Series (FAA TC 286; covers -A4M), p.2-1: 'Firing order 1-3-2-4' |
| cylinder_numbering | 1 to 4 from front to rear; odd cylinders on the right, even on the left, viewed from the rear | confirmed | Operator's Manual 60297-12, Section 1 Description p.1-1: front = propeller end; left/right with the observer facing the rear of the engine (i.e. as installed); 'cylinders are numbered from front to rear, odd numbers on the right' |

Modelled: firing order 1-3-2-4; cycle offsets {"1":0,"2":360,"3":180,"4":540} crank degrees; spark 25° BTC.

Proposed disposition: **Hold** until TCDS E-286 Rev 21 is compared with Rev 20 (open release gate `tcds_latest_compared`).
All values above cite Rev 20.

| Instructor decision | Initials / date | Comments |
|---|---|---|
| ☒ Approve ☐ Approve with changes ☐ Reject | A. / 2026-12-06 (owner-provided, recorded by Claude; §E) | Approved as reviewed. Does not waive the engine release gates (TCDS current revision, Rev comparison, R7). |

### B2. Modelling assumptions shown or implied to students

1. Stroke boundaries at exactly 0, 180, 360 and 540 degrees are a teaching simplification. Real valve events lead and lag the dead centres, shown separately as 'actual-style' valve timing.
2. Valve timing values are representative textbook figures chosen to show lead, lag and overlap. They are not Lycoming O-360 camshaft data.
3. Valve lift is drawn as a smooth curve of normalised height; real lift profiles and clearances differ.
4. Connecting-rod length uses an educational rod-to-crank-radius ratio of 3.6; the real O-360 rod length is not in the TCDS.
5. Combustion is shown as a coloured glow after the spark; flame travel, pressure and heat are not modelled.
6. The engine runs at a fixed, very slow visual speed. No torque, power, rpm, mixture or temperature is simulated.
7. Geometry is representative (proportions from bore, stroke and the educational rod ratio). It is not a Lycoming drawing, an illustrated-parts reference or a maintenance reference.

Educational valve events (not Lycoming camshaft data): {"rod_to_crank_ratio":3.6,"intake_opens_btdc":20,"intake_closes_abdc":50,"exhaust_opens_bbdc":50,"exhaust_closes_atdc":20}

Lesson disclaimer (student-facing):

> Educational model only. Not a maintenance, overhaul or operating reference, and not a statement about any particular aircraft. Always use the current Lycoming publications and the aircraft's approved documents.

Proposed disposition: Approve if these simplifications are acceptable for private-pilot ground instruction.

| Instructor decision | Initials / date | Comments |
|---|---|---|
| ☒ Approve ☐ Approve with changes ☐ Reject | A. / 2026-12-06 (owner-provided, recorded by Claude; §E) | Approved as reviewed. Does not waive the engine release gates (TCDS current revision, Rev comparison, R7). |

### B3. Strokes, timing modes, numbering, firing order and rotation (lesson text)

#### ENG-PHASE-intake: Intake

> Piston moves away from the cylinder head. Fresh fuel-air mixture is drawn in.
> 
> The piston moves from top dead centre toward bottom dead centre. The intake valve is open, so the falling pressure in the cylinder draws in fuel-air mixture from the induction system.

Source: FAA-H-8083-25C (PHAK) ch. 7, Reciprocating Engines

#### ENG-PHASE-compression: Compression

> Both valves are closed. The piston squeezes the mixture toward the head.
> 
> With the intake valve now closed, the piston moves back toward the head and compresses the mixture. On the O-360-A4M the compression ratio is 8.5:1: the cylinder volume with the piston at the bottom is 8.5 times the volume left when it is at the top. Near the end of this stroke, before top dead centre, the spark plugs fire.

Source: FAA-H-8083-25C (PHAK) ch. 7; FAA TCDS E-286 Rev 20 Note 9 (8.5:1)

#### ENG-PHASE-power: Power

> The burning mixture expands and drives the piston toward the crankshaft.
> 
> The mixture was ignited just before top dead centre (25 degrees before top centre is the O-360-A4M ignition timing in the TCDS), so pressure builds as the piston passes the top. The expanding gas pushes the piston down and turns the crankshaft. This is the only stroke that produces power.

Source: FAA-H-8083-25C (PHAK) ch. 7; FAA TCDS E-286 Rev 20 p. 2 (timing 25 deg BTC)

#### ENG-PHASE-exhaust: Exhaust

> The exhaust valve is open. The piston pushes the burned gas out.
> 
> The exhaust valve opens and the piston moves back toward the head, pushing the burned gas out through the exhaust port. Then the cycle starts again with intake.

Source: FAA-H-8083-25C (PHAK) ch. 7, Reciprocating Engines

#### ENG-TIMING-simplified: Simplified strokes

> Each stroke is drawn as exactly half a revolution (180 degrees), beginning and ending at top or bottom dead centre. This is how the cycle is usually taught.

#### ENG-TIMING-valves: Valve events

> Real valves open early (lead) and close late (lag) to use the momentum of the moving gas, so near the top of the exhaust stroke both valves are briefly open (overlap). The values here are representative teaching figures, not Lycoming O-360 camshaft data.

Source: FAA-H-8083-32B (AMT Powerplant Handbook) ch. 1, valve timing

Proposed disposition: Approve if accurate; R7 (AMT Powerplant handbook) edition/section still to be confirmed by you.

| Instructor decision | Initials / date | Comments |
|---|---|---|
| ☒ Approve ☐ Approve with changes ☐ Reject | A. / 2026-12-06 (owner-provided, recorded by Claude; §E) | Approved as reviewed. Does not waive the engine release gates (TCDS current revision, Rev comparison, R7). |

### B4. Guided lesson: Guided lesson: one cylinder, two revolutions (screenshot 12)

#### ENG-LEARN-g1: Meet the engine

> Four cylinders, horizontally opposed, two on each side of one crankshaft. Drag to look around.
> 
> The O-360 is a 4HO engine: four cylinders, horizontally opposed, air cooled, direct drive (FAA TCDS E-286).

Simulation state: `[{"view":"exterior"},{"focus":"all"},{"crank":0},{"pause":true}]`

#### ENG-LEARN-g2: Look inside cylinder 1

> The cutaway makes the cylinder see-through. The piston is at top dead centre, ready to start intake.
> 
> Top dead centre (TDC) is the piston's position closest to the cylinder head.

Simulation state: `[{"view":"cutaway"},{"focus":1},{"crank":0},{"timing":"simplified"}]`

#### ENG-LEARN-g3: Intake

> Half a turn later the piston is near the bottom. The intake valve is open and the cylinder has filled.
> 
> Intake: 0 to 180 degrees of this cylinder's cycle in the simplified view.

Simulation state: `[{"focus":1},{"crank":120}]`

#### ENG-LEARN-g4: Compression and the spark

> Both valves are shut and the piston squeezes the mixture. Just before the top, the spark plugs fire.
> 
> Ignition happens 25 degrees before top centre on the O-360-A4M (FAA TCDS E-286), so the pressure peak arrives just after the top.

Simulation state: `[{"focus":1},{"crank":335}]`

#### ENG-LEARN-g5: Power

> The burning gas drives the piston back toward the crankshaft. This is the only stroke that does work on the crankshaft.
> 
> Power: 360 to 540 degrees. Notice that one cylinder needs two full turns of the crankshaft to make one power stroke.

Simulation state: `[{"focus":1},{"crank":430}]`

#### ENG-LEARN-g6: Exhaust

> The exhaust valve is open and the piston pushes the burned gas out. Then the cycle repeats.
> 
> Exhaust: 540 to 720 degrees, ending back at top dead centre.

Simulation state: `[{"focus":1},{"crank":630}]`

#### ENG-LEARN-g7: Real valve timing

> Switch to valve events. At the end of exhaust both valves are open at once: that is valve overlap.
> 
> Valves open early and close late to use the momentum of the gas. These angles are representative teaching values, not O-360 cam data.

Simulation state: `[{"focus":1},{"timing":"valves"},{"crank":712}]`

#### ENG-LEARN-g8: Four cylinders, one crankshaft

> Play the whole engine slowly. Each cylinder is always in a different stroke, so a power stroke starts every half turn.
> 
> With the O-360's firing order of 1-3-2-4, power strokes are spaced 180 degrees apart (Lycoming Operator's Manual 60297-12, Section 2).

Simulation state: `[{"view":"cutaway"},{"focus":"all"},{"timing":"simplified"},{"speed":0.25},{"pause":false}]`

Proposed disposition: Approve if accurate. Crank positions and stroke labels are checked by `test/systems-lab/o360-lesson.test.mjs`.

| Instructor decision | Initials / date | Comments |
|---|---|---|
| ☒ Approve ☐ Approve with changes ☐ Reject | A. / 2026-12-06 (owner-provided, recorded by Claude; §E) | Approved as reviewed. Does not waive the engine release gates (TCDS current revision, Rev comparison, R7). |

### B5. Knowledge check (7 questions, pass mark 5)

#### ENG-CHECK-q1: How much crankshaft rotation does one cylinder need to complete all four strokes?

- a. One revolution (360 degrees)
- **b. Two revolutions (720 degrees)** (keyed correct)
- c. Four revolutions

Feedback: Each stroke is half a turn, and there are four of them.  
Source: PHAK ch. 7

#### ENG-CHECK-q2: In which stroke are both valves closed while the piston moves toward the cylinder head?

- a. Intake
- **b. Compression** (keyed correct)
- c. Exhaust

Feedback: In exhaust the piston also moves toward the head, but the exhaust valve is open.  
Source: PHAK ch. 7

#### ENG-CHECK-q3: Which stroke does work on the crankshaft?

- a. Intake
- b. Compression
- **c. Power** (keyed correct)
- d. All four equally

Feedback: The other three strokes are driven by the crankshaft's momentum and the other cylinders.  
Source: PHAK ch. 7

#### ENG-CHECK-q4: When does ignition occur on the O-360-A4M, according to its type certificate data sheet?

- a. Exactly at top dead centre
- **b. 25 degrees before top centre** (keyed correct)
- c. 25 degrees after top centre

Feedback: Firing early gives the burning mixture time to build pressure as the piston passes the top.  
Source: FAA TCDS E-286 Rev 20, p. 2

#### ENG-CHECK-q5: With four cylinders firing evenly, how often does a power stroke begin?

- a. Every 90 degrees
- **b. Every 180 degrees** (keyed correct)
- c. Every 360 degrees

Feedback: Four power strokes share 720 degrees: one every 180 degrees.  
Source: Derived from the four-stroke cycle (PHAK ch. 7)

#### ENG-CHECK-q6: Why are both valves briefly open near the top of the exhaust stroke?

- a. It is a fault: a valve is sticking
- **b. Valve overlap: early opening and late closing use the gas's momentum** (keyed correct)
- c. To let the spark plugs cool

Feedback: Lead, lag and overlap are normal valve timing. The lab's exact angles are representative, not O-360 data.  
Source: FAA-H-8083-32B ch. 1

#### ENG-CHECK-q7: An 8.5:1 compression ratio means...

- **a. The cylinder volume at bottom dead centre is 8.5 times the volume at top dead centre** (keyed correct)
- b. The engine burns 8.5 parts air to 1 part fuel
- c. Cylinder pressure is 8.5 psi

Feedback: Compression ratio is a volume ratio, not a mixture ratio or a pressure.  
Source: PHAK ch. 7; TCDS E-286 Note 9

| Instructor decision | Initials / date | Comments |
|---|---|---|
| ☒ Approve ☐ Approve with changes ☐ Reject | A. / 2026-12-06 (owner-provided, recorded by Claude; §E) | Approved as reviewed. Does not waive the engine release gates (TCDS current revision, Rev comparison, R7). |

### B6. Component descriptions (DRAFT, screenshots 10 / 11)

| ID | Part | Function (student-facing) | Relationships (student-facing) | Source |
|---|---|---|---|---|
| ENG-COMP-piston | Piston | Moves in and out of the cylinder. Gas pressure on its crown during the power stroke is what turns the crankshaft. | Joined to the connecting rod by the piston pin. Draws mixture in, compresses it, and pushes exhaust out on the other three strokes. | FAA-H-8083-25C (PHAK) ch. 7 |
| ENG-COMP-rod | Connecting rod | Turns the piston's in-and-out motion into rotation of the crankshaft. | Links the piston pin to a crankpin on the crankshaft. Its length in this model is an educational proportion (rod ratio 3.6), not an O-360 dimension. | FAA-H-8083-32B (AMT Powerplant) ch. 1 |
| ENG-COMP-crank | Crankshaft | One shaft for all four cylinders; it drives the propeller directly on this direct-drive engine. | Each cylinder completes one cycle in two crankshaft turns (720 degrees). The four firings, in the order 1-3-2-4, are spaced 180 degrees apart. Rotation is clockwise viewed from the rear. | Lycoming 60297-12 §1-2; FAA TCDS E-286 |
| ENG-COMP-barrel | Cylinder barrel | The bore the piston slides in. Fins outside it carry heat away to the cooling air. | Bolted to the crankcase; the cylinder head closes its outer end. O-360: 5.125 in bore, 4.375 in stroke. | FAA TCDS E-286 |
| ENG-COMP-head | Cylinder head | Closes the cylinder and holds the intake and exhaust valves and two spark plugs. | The two spark plugs in each head are fed by the two magnetos (dual ignition). Valve and plug positions in this model are schematic. | FAA-H-8083-25C (PHAK) ch. 7; FAA TCDS E-286 (dual magnetos) |
| ENG-COMP-intake_valve | Intake valve | Lets fuel-air mixture into the cylinder. | Open for the intake stroke, closed for compression and power. Real engines open it slightly before top centre and close it after bottom centre; the model's timing is representative, not Lycoming cam data. | FAA-H-8083-32B (AMT Powerplant) ch. 1 |
| ENG-COMP-exhaust_valve | Exhaust valve | Lets burned gas out of the cylinder. | Opens near the end of the power stroke and stays open for the exhaust stroke. Briefly open together with the intake valve at top centre (valve overlap). | FAA-H-8083-32B (AMT Powerplant) ch. 1 |
| ENG-COMP-crankcase | Crankcase | Houses and supports the crankshaft and carries the cylinders. | Cylinders are horizontally opposed, two on each side: 1 and 3 on the right, 2 and 4 on the left, numbered front to rear (viewed from the rear). | Lycoming 60297-12 §1 |

Proposed disposition: Approve if accurate; PHAK ch. 7 page references to be confirmed.

| Instructor decision | Initials / date | Comments |
|---|---|---|
| ☒ Approve ☐ Approve with changes ☐ Reject | A. / 2026-12-06 (owner-provided, recorded by Claude; §E) | Approved as reviewed. Does not waive the engine release gates (TCDS current revision, Rev comparison, R7). |

### B7. Diagnose scenarios (DRAFT)

#### o3-dx-01: Which stroke is cylinder 1 in?

**SIMULATED** · ACS task tags: PA.I.G · Screenshot: 13

Objective, configuration and initial conditions (student-facing):

> Identify a stroke from the valve positions and the piston's direction, not from a label.
> 
> Lab model: Lycoming O-360-A4M educational cutaway, normal operation, simplified strokes view.
> 
> The crankshaft is stopped at 330 degrees. You are following cylinder 1.

Simulation state (lab setup actions): `[{"pause":true},{"view":"cutaway"},{"focus":1},{"timing":"simplified"},{"crank":330}]`

Observations shown to the student (a `check` means an automated test confirms the simulator really shows it):

- Both valves of cylinder 1 are closed.  `check cyl.1.intake_lift ~ 0`
- The piston is moving toward the cylinder head.  `check cyl.1.moving_in undefined undefined`
- The spark has not fired yet.  `check cyl.1.burning undefined undefined`

Question: **Which stroke is cylinder 1 in?**

| Choice | Verdict | Feedback shown |
|---|---|---|
| a. Compression | BEST | Valves closed and the piston moving toward the head: the mixture is being squeezed before the spark. |
| b. Power | INCORRECT | In the power stroke the valves are also closed, but the piston moves away from the head, pushed by the burning gas. |
| c. Exhaust | INCORRECT | The piston moves toward the head in the exhaust stroke too, but the exhaust valve is open. |
| d. Intake | INCORRECT | In the intake stroke the intake valve is open and the piston moves away from the head. |

Question: **What happens next in cylinder 1, shortly before top centre?**

| Choice | Verdict | Feedback shown |
|---|---|---|
| a. The spark plugs fire, 25 degrees before top centre | BEST | The O-360 type certificate gives ignition timing of 25 degrees before top centre, so the mixture is already burning when the piston starts the power stroke. |
| b. The exhaust valve opens | INCORRECT | The exhaust valve opens near the end of the power stroke, about one crankshaft turn later. |
| c. The spark fires exactly at top centre | PLAUSIBLE (partial credit) | That is the simplified picture, but the real timing is 25 degrees before top centre, because the mixture needs time to burn. |

Debrief:

> **distinguish:** Compression and power both have closed valves; the piston's direction separates them. Compression and exhaust both move the piston toward the head; the exhaust valve separates them.
> 
> **safety:** Understanding the cycle is the foundation for later lessons on ignition, carburetion and engine indications. It is not a troubleshooting procedure.

Sources cited: FAA-H-8083-25C (PHAK) ch. 7, Reciprocating Engines; FAA TCDS E-286 Rev 20 (ignition timing 25 degrees BTC)

Stated limitations: Stroke boundaries are the simplified 180-degree teaching version. Valve timing in the model is representative, not Lycoming cam data.

Proposed disposition (Claude's proposal, not a decision): Approve if accurate; the crank position and stroke shown are checked against the cycle model by `test/systems-lab/v02-framework.test.mjs`.

| Instructor decision | Initials / date | Comments |
|---|---|---|
| ☒ Approve ☐ Approve with changes ☐ Reject | A. / 2026-12-06 (owner-provided, recorded by Claude; §E) | Approved as reviewed. Does not waive the engine release gates (TCDS current revision, Rev comparison, R7). |

#### o3-dx-02: Which cylinder fires next?

**SIMULATED** · ACS task tags: PA.I.G · Screenshot: none; reproduce on preview

Objective, configuration and initial conditions (student-facing):

> Relate crankshaft position to cylinder events using the firing order 1-3-2-4.
> 
> Lab model: O-360-A4M educational cutaway, all cylinders shown.
> 
> The crankshaft is stopped at 370 degrees, just after cylinder 1 fired.

Simulation state (lab setup actions): `[{"pause":true},{"view":"cutaway"},{"focus":"all"},{"crank":370}]`

Observations shown to the student (a `check` means an automated test confirms the simulator really shows it):

- Cylinder 1 has just started its power stroke.  `check cyl.1.phase undefined undefined`
- Cylinder 3 is in its compression stroke.  `check cyl.3.phase undefined undefined`
- Cylinder 2 is starting its intake stroke and cylinder 4 is in its exhaust stroke.  `check cyl.4.phase undefined undefined`

Question: **Which cylinder fires next?**

| Choice | Verdict | Feedback shown |
|---|---|---|
| a. Cylinder 3 | BEST | The O-360's firing order is 1-3-2-4, and cylinder 3 is the one now compressing its charge. |
| b. Cylinder 2 | PLAUSIBLE (partial credit) | Numerical order would say 2, but cylinders do not fire in number order. Cylinder 2 has only just begun its intake stroke. |
| c. Cylinder 4 | INCORRECT | Cylinder 4 is pushing out exhaust; it fired one crankshaft turn ago and will not fire again until last in the sequence. |

Question: **How far does the crankshaft turn between one firing and the next?**

| Choice | Verdict | Feedback shown |
|---|---|---|
| a. 180 degrees | BEST | Four firings share a 720-degree cycle, one every 180 degrees, so a power stroke is always under way somewhere. |
| b. 360 degrees | INCORRECT | That would give only two firings per cycle. Each cylinder fires once per 720 degrees, and there are four cylinders. |
| c. 720 degrees | INCORRECT | 720 degrees is the time between two firings of the same cylinder. |

Debrief:

> **distinguish:** Find the cylinder that is compressing: it fires next. Then follow the firing order around.
> 
> **safety:** Firing order matters to maintenance work such as ignition lead routing; it is a fact to understand, not something a pilot adjusts.

Sources cited: Lycoming Operator's Manual 60297-12, Section 2 (firing order 1-3-2-4); FAA-H-8083-25C (PHAK) ch. 7

Stated limitations: The 180-degree spacing is shown by the model's crank geometry, which an instructor still has to confirm (technical review §3 item 4).

Proposed disposition (Claude's proposal, not a decision): Approve if accurate; the crank position and stroke shown are checked against the cycle model by `test/systems-lab/v02-framework.test.mjs`.

| Instructor decision | Initials / date | Comments |
|---|---|---|
| ☒ Approve ☐ Approve with changes ☐ Reject | A. / 2026-12-06 (owner-provided, recorded by Claude; §E) | Approved as reviewed. Does not waive the engine release gates (TCDS current revision, Rev comparison, R7). |

#### o3-dx-03: A valve open at the wrong time

**DESCRIBED ONLY (not simulated)** · ACS task tags: PA.I.G · Screenshot: none; reproduce on preview

Objective, configuration and initial conditions (student-facing):

> Explain why each valve must be closed during the power stroke, using the correct sequence as the reference.
> 
> Described, not simulated: a sketch shows cylinder 1's intake valve open during its power stroke. The lab model shows the correct sequence for comparison.
> 
> The lab is stopped at 450 degrees with cylinder 1 halfway through its power stroke.

Observations shown to the student:

- In the lab model, both of cylinder 1's valves are closed at this point.  `check cyl.1.exhaust_lift ~ 0`
- The sketch you are given shows the intake valve open at the same point.

Question: **If the intake valve really were open during the power stroke, what would happen?**

| Choice | Verdict | Feedback shown |
|---|---|---|
| a. Burning gas would escape into the induction system instead of pushing the piston, so that cylinder would make little or no power | BEST | The power stroke depends on a sealed cylinder. An open valve lets the pressure out instead of using it on the piston. |
| b. More power, because extra mixture could enter | INCORRECT | During the power stroke the cylinder pressure is far higher than in the intake, so gas flows out, not in. |
| c. Nothing noticeable, because the other cylinders make up for it | PLAUSIBLE (partial credit) | The other cylinders keep the engine turning, but the affected cylinder's contribution would be lost and the engine would run rough. That is not 'nothing'. |

Question: **During which stroke are both valves closed in the simplified cycle?**

| Choice | Verdict | Feedback shown |
|---|---|---|
| a. Compression and power | BEST | Both strokes need a sealed cylinder: to squeeze the mixture, then to use the burning gas. |
| b. Intake and exhaust | INCORRECT | Those are exactly the strokes in which one valve is open. |
| c. Only the power stroke | INCORRECT | Compression needs closed valves too, or the mixture would be pushed back out. |

Debrief:

> **distinguish:** Use the correct sequence as the reference: intake valve open for intake, both closed for compression and power, exhaust open for exhaust. Real engines add lead, lag and overlap around those boundaries.
> 
> **safety:** Valve and timing faults are diagnosed by maintenance personnel. A pilot notices their effects, such as roughness, and follows the POH/AFM.

Sources cited: FAA-H-8083-25C (PHAK) ch. 7, Reciprocating Engines; FAA-H-8083-32B (AMT Powerplant) ch. 1, valve timing

Stated limitations: Not simulated: the model cannot show a valve fault. No roughness, rpm or power change is modelled.

Proposed disposition (Claude's proposal, not a decision): Described only. Hold until the FAA-H-8083-32 (AMT Powerplant) edition and section are confirmed (R7). Approve only if acceptable as a described scenario.

| Instructor decision | Initials / date | Comments |
|---|---|---|
| ☒ Approve ☐ Approve with changes ☐ Reject | A. / 2026-12-06 (owner-provided, recorded by Claude; §E) | Approved as reviewed. Does not waive the engine release gates (TCDS current revision, Rev comparison, R7). |

#### o3-dx-04: A cylinder that will not hold compression

**DESCRIBED ONLY (not simulated)** · ACS task tags: PA.I.G · Screenshot: none; reproduce on preview

Objective, configuration and initial conditions (student-facing):

> Connect a leaking valve to lost compression and reduced power, and recognise what would confirm it.
> 
> Described, not simulated: cylinder 2's exhaust valve does not seat fully. The lab model shows normal compression for comparison.
> 
> The lab is stopped at crankshaft 560 degrees, with cylinder 2 early in its compression stroke.

Observations shown to the student:

- In the normal model, cylinder 2 is in its compression stroke.  `check cyl.2.phase undefined undefined`
- Described: in the faulty cylinder, some of the charge leaks past the exhaust valve as the piston rises.

Question: **What is the most likely effect on that cylinder?**

| Choice | Verdict | Feedback shown |
|---|---|---|
| a. Lower compression, so a weaker power stroke from that cylinder | BEST | Charge that leaks out is not compressed or burned in the cylinder, so less pressure is available to push the piston. |
| b. Higher compression | INCORRECT | A leak can only reduce the pressure the cylinder builds. |
| c. No effect, because both spark plugs still fire | INCORRECT | Dual ignition makes the spark more reliable; it cannot replace a charge that has leaked away. |

Question: **What would confirm a leak like this?**

| Choice | Verdict | Feedback shown |
|---|---|---|
| a. A compression test by a qualified maintenance technician | BEST | Compression testing, such as the differential pressure test described in the AMT Powerplant handbook, measures how well each cylinder seals. |
| b. Watching the cylinder in this lab | INCORRECT | The lab shows a normal engine only. It cannot diagnose a real engine. |
| c. Roughness during the engine run-up | PLAUSIBLE (partial credit) | Roughness is a reason to suspect a problem, but many faults cause roughness. It points to a check; it does not confirm the cause. |

Debrief:

> **distinguish:** Several faults reduce a cylinder's power, including ignition and induction problems. A compression test isolates the sealing of the cylinder from those causes.
> 
> **safety:** If an engine runs rough, follow the POH/AFM and have it inspected; do not fly to diagnose it.

Sources cited: FAA-H-8083-25C (PHAK) ch. 7; FAA-H-8083-32B (AMT Powerplant) ch. 1, compression testing

Stated limitations: Not simulated: no leak, pressure, rpm or power change is modelled.

Proposed disposition (Claude's proposal, not a decision): Described only. Hold until the FAA-H-8083-32 (AMT Powerplant) edition and section are confirmed (R7). Approve only if acceptable as a described scenario.

| Instructor decision | Initials / date | Comments |
|---|---|---|
| ☒ Approve ☐ Approve with changes ☐ Reject | A. / 2026-12-06 (owner-provided, recorded by Claude; §E) | Approved as reviewed. Does not waive the engine release gates (TCDS current revision, Rev comparison, R7). |

## C. Cross-cutting

| ID | Item | Decision | Comments |
|---|---|---|---|
| X1 | Self-check wording: lab results are not ACS evidence and do not change readiness | ☒ Approve ☐ Change | A. / 2026-12-06 (owner-provided) |
| X2 | ACS tags at task level only (PA.I.G both labs; PA.IX.C pitot); no element codes shown | ☒ Approve ☐ Change | A. / 2026-12-06 (owner-provided) |
| X3 | Hub "In development" wording promises no dates | ☒ Approve ☐ Change | A. / 2026-12-06 (owner-provided) |
| X4 | Safety framing: "fly pitch and power", "use the POH/AFM", no checklists in the lab | ☒ Approve ☐ Change | A. / 2026-12-06 (owner-provided) |

## D. Sign-off (reviewer completes)

| Scope | Reviewer (name, certificate type) | Date | Result |
|---|---|---|---|
| A. Pitot Diagnose ps-dx-01 … 06 | Andrew Serrazina, CFI/CFII (owner-provided approval) | 2026-12-06 | Approved. Ready for separate promotion; not promoted. |
| B. Engine lab (spec after Rev 21 comparison; content) | Andrew Serrazina, CFI/CFII (owner-provided approval) | 2026-12-06 | Content approved. Release still blocked: TCDS current revision and comparison, R7. |
| C. Cross-cutting | Andrew Serrazina, CFI/CFII (owner-provided approval) | 2026-12-06 | Approved. |

## E. Approval record

Source: Owner instruction given to Claude Code in the Systems Lab v0.2 acceptance session on 2026-12-06. Claude recorded it; Claude did not perform, and this record does not represent, an independent technical review.

Scope: The complete Systems Lab v0.2 instructor review package: all Pitot-Static and Four-Stroke Engine instructional content, component descriptions, modelling assumptions, diagnostic scenarios, knowledge checks and answer explanations.

Reviewed package: `docs/systems-lab-v0.2/INSTRUCTOR_REVIEW_PACKAGE.md` at commit 7016064 (blob `f0b8ae32e30078d640fdfe3013998aa7f9d36d71`); code candidate d929626. Record: `docs/systems-lab-v0.2/instructor-approval-record.json`.

Instructional content (release status and review metadata excluded) must still match the approved digest; the guard is
`test/systems-lab/release-package.test.mjs`.

| File | Version | Approved git blob | Content now |
|---|---|---|---|
| `site/systems-lab/content/pitot-static-diagnose.json` | 0.2.0 | `c59b67605a0e469e4121135000bf543dadc5eb3b` | unchanged |
| `site/systems-lab/content/pitot-static-lesson.json` | 0.1.0 | `e4d64f49b41093f924aa54f8040a9759aee7fc77` | unchanged |
| `site/systems-lab/packages/pitot-static/0.1.0/scenarios.json` | 0.1.0 | `c499f1bb73fdb2649bdeba119fada1180927cb1a` | unchanged |
| `site/systems-lab/content/o360-four-stroke-lesson.json` | 0.1.0 | `9dbab2f36b610a7f0e78a272b455a74d48902437` | unchanged |
| `site/systems-lab/content/o360-four-stroke-components.json` | 0.2.0 | `bcec527699055b785509e9fc71f4992ba0a343c2` | unchanged |
| `site/systems-lab/content/o360-four-stroke-diagnose.json` | 0.2.0 | `5ea70883cb09c0ab8bf4ef7e62bb49a58aab7d1f` | unchanged |
| `site/systems-lab/packages/o360-engine/0.1.1/manifest.json` | 0.1.1 | `2954a7bb40edf1992cdcc38707d2521cfd66dab0` | unchanged |
| `site/systems-lab/content/labs.json` | 0.2.0 | `9337be89ee3c0edc7e18995876e77fc979d329ed` | unchanged |

Not waived by this approval:

- TCDS E-286 current-revision verification and Rev 20 / current comparison (engine release gate tcds_latest_compared)
- FAA-H-8083-32 (AMT Powerplant) edition and section confirmation (R7)
- Physical-device and Safari acceptance
- Production release requirements: owner merge authorization, migration v172, packaging wiring, deployment

Release effect: None by itself. Pitot-Static Diagnose is prepared for separate promotion; the engine lab stays candidate until its technical source requirements are satisfied. No content is promoted by this record.
