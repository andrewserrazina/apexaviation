# Private Pilot question bank audit, part 2

Draft for instructor review. Certificate `private_airplane`, ACS FAA-S-ACS-6C, ASEL.
Scope: the categories crosscountry, adm, aircraft-systems, emergency, aerodynamics and airport-operations of the
production export (read only). Checked against the downloaded eCFR, AIM, PHAK, AFH and IFH text.

## Totals

| Category | Reviewed | Revised | Kept |
|---|---|---|---|
| crosscountry | 41 | 6 | 35 |
| adm | 40 | 7 | 33 |
| aircraft-systems | 33 | 7 | 26 |
| emergency | 24 | 2 | 22 |
| aerodynamics | 24 | 3 | 21 |
| airport-operations | 16 | 3 | 13 |
| **Total** | **178** | **28** | **150** |

"Kept" means no material change is warranted; a few carry the minor notes below. The bank's aircraft-specific
statements were not checked against any POH.

Revisions are in `content/checkride-prep/private_airplane/questions/revisions-part2.json` as `PPL-Q-REV-<id>`.

## Findings

| Id | Severity | What | Why | Source |
|---|---|---|---|---|
| ppl-aero-23 | High | Skid described as the airplane yawing "outward"; inside rudder yaws the nose into the turn while the airplane slides outward. | Safety-relevant confusion in the base-to-final case. | AFH ch. 9, ch. 5 |
| adm-30 | High | States the left-seat occupant is legally responsible. | PIC responsibility does not follow the seat. | 14 CFR 91.3(a) |
| xc-14 | High | Missed-TFR answer never says to remain clear or exit first. | Risk of airspace violation or interception. | 14 CFR 91.137, 91.141; AIM 3-5-3 |
| acsys-24 | High | Model answer opens by rebutting a statement the question never made; leans on an unverified certification rule. | Unusable as written. | 14 CFR 91.205(b), 91.151 |
| acsys-21 | Medium | Calls the no-ice RPM drop temporary. | It persists while heat is on; misreading leads to removing heat. | PHAK ch. 7 |
| acsys-11 | Medium | Alternate static airspeed error direction left vague. | Direction is stated in the handbook and affects margins. | PHAK ch. 8 |
| acsys-9 | Medium | Roughness flow omits aircraft control, landing site, tank switch and pump. | Incomplete emergency practice. | AFH ch. 18 |
| acsys-6 | Medium | Question tests power-change sequence; answer omits it. | Core of the question missing. | PHAK ch. 7 |
| acsys-14 | Medium | Plain flap described as mainly drag with modest lift. | Handbook describes significant lift increase and much drag. | PHAK ch. 6 |
| acsys-25 | Medium | Promises alternate air restores normal operation; omits automatic operation. | Overstated protection. | PHAK ch. 7 |
| aero-06 | Medium | Uses "steep spiral" (a commercial maneuver) for a spiral dive; no recovery order. | Terminology and recovery gap. | AFH ch. 5 |
| aero-14 | Medium | Weight effect on VA not explained. | DPE note asks for the reason. | PHAK ch. 5; AFH ch. 10 |
| airport-01 | Medium | Elevator position and quartering tailwind omitted. | Half of the technique missing. | AFH ch. 2 |
| airport-10 | Medium | Go-around made conditional on assured landing and ATC permission. | Invites delay. | AFH ch. 9 |
| airport-12 | Medium | PAPI/VASI color meanings never stated. | Question cannot be answered from it. | AIM 2-1-2 |
| xc-6 | Medium | FROM radial and TO course blurred; no tolerances. | Orientation error. | 14 CFR 91.171; AIM 1-1-4 |
| xc-13 | Medium | Answer says MEF is no margin; examiner and real-world notes say reduce your buffer. | Self-contradiction toward less terrain clearance. | PHAK ch. 16; Chart Users' Guide |
| xc-18 | Medium | Sunset arrival omits 45-minute reserve, lights and passenger currency. | Regulatory items missing. | 14 CFR 91.151, 91.209, 61.57(b) |
| xc-25 | Medium | Suggests an instrument approach as an alternate criterion for VFR. | Unusable to the applicant. | PHAK ch. 16 |
| xc-1 | Low | Planning list omits NOTAMs, alternates, airspace. | 91.103 items missing. | 14 CFR 91.103 |
| emerg-11 | Low | Real-world note calls an open door a non-event; answer warns against that. | Contradiction. | AFH ch. 18 |
| emerg-16 | Low | Calls NMAC reporting non-punitive; AIM says each report is investigated. | Overpromise; definition missing. | AIM 7-7-3 |
| adm-7 | Low | Unsupported "disproportionate number of accidents" claim. | No invented statistics. | PHAK ch. 2 |
| adm-10 | Low | 5 P decision points incomplete. | Omits descent and pattern entry. | PHAK ch. 2 |
| adm-18 | Low | Scenario does not cleanly show anti-authority. | Ambiguous answer. | PHAK ch. 2 |
| adm-24 | Low | "Halo effect" misapplied to self-assessment. | Not an FAA ADM concept. | PHAK ch. 2 |
| adm-33 | Low | 90-day landings presented as currency generally. | It is a passenger requirement. | 14 CFR 61.56, 61.57 |
| adm-37 | Low | Claims how a DPE typically tests. | Editorial rule; restated from the ACS. | FAA-S-ACS-6C |

## Minor notes (not revised)

- Duplicates worth retiring or differentiating: acsys-10 and acsys-28; acsys-4 and acsys-29; acsys-1 and acsys-30;
  acsys-18, acsys-26 and emerg-3; xc-2 and xc-19; xc-8 and xc-17; aero-02 and aero-03 overlap.
- xc-10: heading conversion chain is muddled (true heading and magnetic heading not named).
- airport-05: does not mention the night acknowledgment (blink lights) or code 7600.
- airport-14, airport-15: acceptable; wording could track AIM 2-3-3 and 4-3-21 more closely.
- emerg-6: thin on when an emergency descent is needed (covered by GAP2-IX-01 to IX-04).
- emerg-9: generic fire flow omits the airspeed increase some POHs call for.
- acsys-13: typical trainer warnings include pneumatic horns, not only tabs. acsys-20: "whirring" description is loose.
- adm-38: risk homeostasis is a debated model; present it as such. adm-39: could cite 14 CFR 61.53 and 91.13.
- `acs_reference` strings are inconsistent; many carry no element codes. `maps.json` gives task-level mapping only.
  Some tags are off-subject (emerg-8, NTSB reporting, is mapped to I.A rather than III.A).

## Scenario realism

98 of the 178 questions are flagged `is_scenario`; only 10 carry a `scenario_order` (emerg-1 to 8, xc-3, xc-4).

- Many flagged items are definitions or recall with no situation or decision (for example aero-02, aero-06,
  emerg-4, adm-11, emerg-8). The flag should not be used to mean "scenario".
- Genuine situations (xc-11, xc-39, adm-36, emerg-18, emerg-24, airport-09) are realistic but end after one
  decision. None changes the facts after the first answer.
- Little combines two problems (night plus weather, electrical failure plus towered arrival, terrain plus
  engine failure). `scenarios.json` adds 11 multi-decision scenarios for this.
- Aircraft, loading, altitude and weather numbers are usually absent, so performance judgment is rarely exercised.

## Difficulty progression

The export has no difficulty field, so progression cannot be verified from data. `sort_order` and topic order do
not show a recall, application, judgment ladder within categories; definitions and judgment items are interleaved.
ADM is heavy on naming biases and attitudes and light on applying them to a changing flight.
Recommendation: add difficulty 1 to 3 to existing items and use `scenario_order` only for real sequences. New items
here carry difficulty, mostly 2, with 3 reserved for integration; the 5 oral flows run level 1 to 4.

## Gaps filled

`gaps-part2.json` adds 119 questions (ids `PPL-Q-GAP2-*`) for Areas IV, V, VII, VIII, IX, XI and XII. The bank
had very little on takeoff, landing, slip and go-around tasks, instrument reference, night and postflight.
With these files, every K and R element without sub-elements in those areas is cited except the archived codes
PA.VIII.E.K1a-d and PA.IX.C.K1a-d, which the generated ACS file still lists. They should be excluded from coverage.
A cited code means the item addresses it, not that the element is exhausted. Several IV and VIII questions serve
the same element across sibling tasks, and task-specific practice may still be wanted.

## Binder completeness (27 sections against the PA ACS)

The binder is strong on applicant eligibility, aircraft records, cross-country packet, weather, W&B and
performance, ADM, oral technique and checkride logistics. It is weak or silent on:

| Gap | ACS areas | Added |
|---|---|---|
| Light signals, lost communications, runway safety, NTSB | III | PPL-B-P2-01 |
| Abnormal and emergency procedures | IX | PPL-B-P2-02 |
| ELT, extinguisher, survival gear, parachute or autoland | IX.D | PPL-B-P2-03 |
| Flight-test maneuver preparation and ACS tolerances | IV, V, VII | PPL-B-P2-04 |
| Night equipment, lighting, proficiency | XI | PPL-B-P2-05 |
| Instrument reference and inadvertent IMC | VIII | PPL-B-P2-06 |
| Navigation equipment, transponder, intercepts | VI, I.D | PPL-B-P2-07 |
| Postflight, discrepancies, ramp safety, security | XII | PPL-B-P2-08 |

`readiness.json` and `study_recommendations.json` have one entry for each ASEL area (I to IX, XI, XII).

## Instructor checks

- Chart Users' Guide text (MEF charting allowance) was not available locally; confirm xc-13 revision.
- GAP2-IX-18 (extinguisher) is deliberately general; agent type and hazards need a current FAA source.
- GAP2-VIII-08 and IX-20 cite or mention rules (91.109, 91.509) that should be read once more in context.
- GAP2-IV-19 gust additive, VIII-14 recovery order and VII-09 spin sequence are handbook generics; the POH governs.
- Night passenger currency and 61.57 wording reflect the downloaded eCFR; re-verify at approval time.
- Sources cited at chapter level should be spot-checked for the exact passage.
