# APEX-ACS-026 Remediation Review Batch 3

Status: preparation-only packet for owner/CFI review. No production rows, statuses, or publication state were changed.

- Source ledger: `docs/mem-025/ITEM_REVIEW_LEDGER.json`
- Source commit: `598cd777571cd67d90eea05a1347773f6269d0b7`
- Batch size: 8
- Batch disposition: all items **STILL BLOCKED** pending aircraft-specific evidence and qualified human review.

## PPL-Q-REV-aw-19

- Item UUID: `88a38abc-8a17-4a67-83b9-a791a069eab0`
- Content hash (export): `d53006523b21d31a5f53316f1841567592348c3a385fda5ba70bbf3b8b6afffa`
- Collection: `questions`
- Version: `1`
- ACS codes: `PA.I.B.K1e`, `PA.I.B.R1`
- Ledger classification: `BLOCKED`
- Source references (ledger): `14 CFR 91.3(a)`, `14 CFR 91.403(a)`, `14 CFR 91.213(e)`, `FAA-H-8083-25C ch. 9`
- Disposition: **STILL BLOCKED**

### Exact blocking reason
aircraft-specific or POH/AFM-dependent language; no POH/AFM source reference for aircraft-specific claim; regulatory/NTSB claim requires current-section verification

### Proposed corrected wording (supportable preparation text only)
> Use the applicable aircraft make/model POH or AFM (revision/date and section/page) for aircraft-specific procedures, speeds, configurations, limitations, and performance; use the current FAA ACS/handbook/AIM or eCFR source for general/regulatory claims; do not substitute generic values or procedures for aircraft-manual data.

This proposal intentionally does not supply aircraft-specific values, procedures, limitations, or human-review conclusions. It does not clear the block.

### FAA/source evidence and citations
- ACS baseline: [FAA Private Pilot Airplane ACS, FAA-S-ACS-6C](https://www.faa.gov/training_testing/testing/acs/private_airplane_acs_6.pdf).
- General aeronautical knowledge: [FAA Pilot's Handbook of Aeronautical Knowledge](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/phak) and [FAA Airplane Flying Handbook](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/airplane_handbook).
- Current operating rules: [14 CFR Part 91, eCFR](https://www.ecfr.gov/current/title-14/chapter-I/subchapter-F/part-91).
- Pilot certification rules where applicable: [14 CFR Part 61, eCFR](https://www.ecfr.gov/current/title-14/chapter-I/subchapter-D/part-61).
- Current FAA procedures/information: [Aeronautical Information Manual](https://www.faa.gov/air_traffic/publications/aim_html/).
- The item’s source labels are reproduced exactly below; underlying page excerpts and the applicable aircraft manual were not present in the export.

### Remaining CFI verification requirements
- Identify the aircraft make/model and applicable POH/AFM revision/date.
- Verify each aircraft-specific procedure, value, limitation, and configuration against the applicable manual and record section/page.
- Verify ACS mapping and every FAA/eCFR/AIM proposition against the current source revision; record retrieval/effective date.
- Review instructional sequencing and scenario assumptions for the intended training aircraft and approve or reject item wording.
- If approved, compute and record the final approved content hash; do not treat this packet as approval.

### Complete original content (verbatim structured export)
```json
{
  "acs": [
    "PA.I.B.K1e",
    "PA.I.B.R1"
  ],
  "category": "airworthiness",
  "caveats": "Regulatory: the PIC's airworthiness responsibility. Recommended: the reporting and documentation practice.",
  "common_mistakes": [
    "Looking for a go/no-go size in the POH that may not exist",
    "Accepting that it flew yesterday as proof it is fine"
  ],
  "difficulty": 3,
  "dpe_evaluating": "Whether the applicant manages a discovered defect conservatively and uses qualified help.",
  "explanation": "Airworthiness means conforming to the approved design and being in condition for safe operation; a pilot usually cannot judge structural damage against that standard alone. The responsible choice is to get the judgment of someone qualified to compare the damage with maintenance data.",
  "follow_ups": [
    "Who is primarily responsible for maintenance?",
    "Who issues a special flight permit and what does it allow?"
  ],
  "id": "PPL-Q-REV-aw-19",
  "model_answer": "I do not decide from size alone, and a POH normally is not where structural damage limits are published. As PIC I must determine the airplane is safe for flight, so I would not depart on my own estimate. I would photograph it, record the discrepancy through the operator, and have an appropriately rated mechanic evaluate it against maintenance data. If it needs repair away from base, a special flight permit may be an option.",
  "question": "On preflight you find a small crease in the wing skin that nobody has written up. How do you decide whether to go?",
  "real_world": "The schedule pressure is highest right before a lesson or trip; the write-up protects the next pilot too.",
  "requirement_level": "mixed",
  "revises": "aw-19",
  "revision_reason": "The old question assumes the POH publishes wing-skin damage limits, which teaches applicants to self-approve structural damage.",
  "sources": [
    {
      "ref": "14 CFR 91.3(a)"
    },
    {
      "ref": "14 CFR 91.403(a)"
    },
    {
      "ref": "14 CFR 91.213(e)"
    },
    {
      "ref": "FAA-H-8083-25C ch. 9"
    }
  ]
}
```

## PPL-Q-REV-ppl-aero-06

- Item UUID: `2f610a11-9edb-40f9-b63d-3349eb6f0a93`
- Content hash (export): `4cefea00655f7996e4527143743a1eaff421492db6a57cc4e8711383e0e09784`
- Collection: `questions`
- Version: `1`
- ACS codes: `PA.VII.D.K2`, `PA.VII.D.R1`
- Ledger classification: `BLOCKED`
- Source references (ledger): `FAA-H-8083-3C ch. 5`
- Disposition: **STILL BLOCKED**

### Exact blocking reason
aircraft-specific or POH/AFM-dependent language; no POH/AFM source reference for aircraft-specific claim

### Proposed corrected wording (supportable preparation text only)
> Use the applicable aircraft make/model POH or AFM (revision/date and section/page) for aircraft-specific procedures, speeds, configurations, limitations, and performance; use the current FAA ACS/handbook/AIM or eCFR source for general/regulatory claims; do not substitute generic values or procedures for aircraft-manual data.

This proposal intentionally does not supply aircraft-specific values, procedures, limitations, or human-review conclusions. It does not clear the block.

### FAA/source evidence and citations
- ACS baseline: [FAA Private Pilot Airplane ACS, FAA-S-ACS-6C](https://www.faa.gov/training_testing/testing/acs/private_airplane_acs_6.pdf).
- General aeronautical knowledge: [FAA Pilot's Handbook of Aeronautical Knowledge](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/phak) and [FAA Airplane Flying Handbook](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/airplane_handbook).
- Current operating rules: [14 CFR Part 91, eCFR](https://www.ecfr.gov/current/title-14/chapter-I/subchapter-F/part-91).
- Pilot certification rules where applicable: [14 CFR Part 61, eCFR](https://www.ecfr.gov/current/title-14/chapter-I/subchapter-D/part-61).
- Current FAA procedures/information: [Aeronautical Information Manual](https://www.faa.gov/air_traffic/publications/aim_html/).
- The item’s source labels are reproduced exactly below; underlying page excerpts and the applicable aircraft manual were not present in the export.

### Remaining CFI verification requirements
- Identify the aircraft make/model and applicable POH/AFM revision/date.
- Verify each aircraft-specific procedure, value, limitation, and configuration against the applicable manual and record section/page.
- Verify ACS mapping and every FAA/eCFR/AIM proposition against the current source revision; record retrieval/effective date.
- Review instructional sequencing and scenario assumptions for the intended training aircraft and approve or reject item wording.
- If approved, compute and record the final approved content hash; do not treat this packet as approval.

### Complete original content (verbatim structured export)
```json
{
  "acs": [
    "PA.VII.D.K2",
    "PA.VII.D.R1"
  ],
  "category": "aerodynamics",
  "caveats": "The POH/AFM spin procedure overrides the generic sequence. Some airplanes transition from an incipient spin into a spiral dive.",
  "common_mistakes": [
    "Judging by nose-low attitude alone",
    "Pulling back first in a spiral dive",
    "Rolling and pulling at the same time during the pullout"
  ],
  "difficulty": 3,
  "dpe_evaluating": "Whether you can diagnose the aerodynamic state before choosing a control input.",
  "explanation": "Airspeed trend is the quickest clue. Pulling in a spiral dive tightens it and can overstress the airframe, while a spin needs the angle of attack reduced and the rotation stopped.",
  "follow_ups": [
    "Why unload the wing before rolling level?",
    "Why is the ball a poor guide to spin direction?"
  ],
  "id": "PPL-Q-REV-ppl-aero-06",
  "model_answer": "In a spin the wing is stalled and yawing, so the airplane autorotates while indicated airspeed stays low and fairly steady. In a spiral dive the wing is not stalled: airspeed and load factor build quickly in a steep, tightening turn. For a spiral dive I reduce power to idle, apply enough forward pressure to unload the wing, roll level, then ease out of the dive gently and restore power. For a spin I follow the POH recovery, generically power idle, ailerons neutral, full opposite rudder, briskly forward elevator, then neutralize rudder and recover from the dive.",
  "question": "How would you tell a spin from a spiral dive, and why does the difference change what you do first?",
  "real_world": "Spiral dives often follow disorientation or distraction, where the sound of rising airspeed may be the first cue.",
  "requirement_level": "mixed",
  "revises": "ppl-aero-06",
  "revision_reason": "Used \"steep spiral\" (a commercial performance maneuver) for the unintended spiral dive, and gave no recovery sequence.",
  "sources": [
    {
      "ref": "FAA-H-8083-3C ch. 5"
    }
  ]
}
```

## PPL-Q-REV-ppl-aero-23

- Item UUID: `5d72418f-6ed6-4c99-8ce8-8d8c13782b6b`
- Content hash (export): `232494e303cbb81dd9fd33c51b17ae3abc239d7a87efd07a23ffec2c30882918`
- Collection: `questions`
- Version: `1`
- ACS codes: `PA.IV.M.K1`, `PA.VII.B.R5`
- Ledger classification: `BLOCKED`
- Source references (ledger): `FAA-H-8083-3C ch. 9`, `FAA-H-8083-3C ch. 5`
- Disposition: **STILL BLOCKED**

### Exact blocking reason
aircraft-specific or POH/AFM-dependent language; no POH/AFM source reference for aircraft-specific claim

### Proposed corrected wording (supportable preparation text only)
> Use the applicable aircraft make/model POH or AFM (revision/date and section/page) for aircraft-specific procedures, speeds, configurations, limitations, and performance; use the current FAA ACS/handbook/AIM or eCFR source for general/regulatory claims; do not substitute generic values or procedures for aircraft-manual data.

This proposal intentionally does not supply aircraft-specific values, procedures, limitations, or human-review conclusions. It does not clear the block.

### FAA/source evidence and citations
- ACS baseline: [FAA Private Pilot Airplane ACS, FAA-S-ACS-6C](https://www.faa.gov/training_testing/testing/acs/private_airplane_acs_6.pdf).
- General aeronautical knowledge: [FAA Pilot's Handbook of Aeronautical Knowledge](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/phak) and [FAA Airplane Flying Handbook](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/airplane_handbook).
- Current operating rules: [14 CFR Part 91, eCFR](https://www.ecfr.gov/current/title-14/chapter-I/subchapter-F/part-91).
- Pilot certification rules where applicable: [14 CFR Part 61, eCFR](https://www.ecfr.gov/current/title-14/chapter-I/subchapter-D/part-61).
- Current FAA procedures/information: [Aeronautical Information Manual](https://www.faa.gov/air_traffic/publications/aim_html/).
- The item’s source labels are reproduced exactly below; underlying page excerpts and the applicable aircraft manual were not present in the export.

### Remaining CFI verification requirements
- Identify the aircraft make/model and applicable POH/AFM revision/date.
- Verify each aircraft-specific procedure, value, limitation, and configuration against the applicable manual and record section/page.
- Verify ACS mapping and every FAA/eCFR/AIM proposition against the current source revision; record retrieval/effective date.
- Review instructional sequencing and scenario assumptions for the intended training aircraft and approve or reject item wording.
- If approved, compute and record the final approved content hash; do not treat this packet as approval.

### Complete original content (verbatim structured export)
```json
{
  "acs": [
    "PA.IV.M.K1",
    "PA.VII.B.R5"
  ],
  "category": "aerodynamics",
  "caveats": "Some airplanes restrict slips with flaps or with low fuel; check the POH.",
  "common_mistakes": [
    "Calling all crossed controls a skid",
    "Saying any slip will spin",
    "Tightening a base-to-final turn with rudder"
  ],
  "difficulty": 2,
  "dpe_evaluating": "Whether you understand coordination and the different risks of slips and skids.",
  "explanation": "A stall in a slip shows comparatively little yawing tendency. A skidding stall already has the yaw needed for autorotation and often gives little warning.",
  "follow_ups": [
    "What does the inclinometer show in each?",
    "What do you do instead of skidding on an overshoot?"
  ],
  "id": "PPL-Q-REV-ppl-aero-23",
  "model_answer": "In a slip there is too much bank for the rate of turn; in a skid there is too much rate of turn for the bank. Intentional slips cross the controls, aileron one way and opposite rudder, to lose height without gaining speed or to hold the centerline in a crosswind. In a skid, usually excess inside rudder, the nose is pushed toward the inside of the turn while the airplane slides toward the outside, often with opposite aileron holding the bank. A stall from a skid can roll abruptly into a spin, so I never skid to fix an overshoot.",
  "question": "Explain the aerodynamic difference between a forward slip and a skid. Which one is commonly used intentionally, and which one is especially dangerous near a stall?",
  "real_world": "The skidding base-to-final turn happens low, where there is little altitude to recover.",
  "requirement_level": "recommended",
  "revises": "ppl-aero-23",
  "revision_reason": "The description of a skid was wrong or confusing (\"yaws outward\"): excess inside rudder yaws the nose toward the inside of the turn while the airplane slides to the outside.",
  "sources": [
    {
      "ref": "FAA-H-8083-3C ch. 9"
    },
    {
      "ref": "FAA-H-8083-3C ch. 5"
    }
  ]
}
```

## PPL-C-P2-I

- Item UUID: `e4355d96-7d5e-43b7-8324-d8a28cd9b2f2`
- Content hash (export): `d4b3a6658817fc5763d7b1882cf4504416932213a5ca365389ff3b3e15fb7f71`
- Collection: `readiness`
- Version: `1`
- ACS codes: `PA.I.A.K2`, `PA.I.C.R1b`, `PA.I.D.K3c`, `PA.I.H.K4`
- Ledger classification: `BLOCKED`
- Source references (ledger): `14 CFR 61.3`, `14 CFR 91.103`
- Disposition: **STILL BLOCKED**

### Exact blocking reason
aircraft-specific or POH/AFM-dependent language; no POH/AFM source reference for aircraft-specific claim; regulatory/NTSB claim requires current-section verification

### Proposed corrected wording (supportable preparation text only)
> Use the applicable aircraft make/model POH or AFM (revision/date and section/page) for aircraft-specific procedures, speeds, configurations, limitations, and performance; use the current FAA ACS/handbook/AIM or eCFR source for general/regulatory claims; do not substitute generic values or procedures for aircraft-manual data.

This proposal intentionally does not supply aircraft-specific values, procedures, limitations, or human-review conclusions. It does not clear the block.

### FAA/source evidence and citations
- ACS baseline: [FAA Private Pilot Airplane ACS, FAA-S-ACS-6C](https://www.faa.gov/training_testing/testing/acs/private_airplane_acs_6.pdf).
- General aeronautical knowledge: [FAA Pilot's Handbook of Aeronautical Knowledge](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/phak) and [FAA Airplane Flying Handbook](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/airplane_handbook).
- Current operating rules: [14 CFR Part 91, eCFR](https://www.ecfr.gov/current/title-14/chapter-I/subchapter-F/part-91).
- Pilot certification rules where applicable: [14 CFR Part 61, eCFR](https://www.ecfr.gov/current/title-14/chapter-I/subchapter-D/part-61).
- Current FAA procedures/information: [Aeronautical Information Manual](https://www.faa.gov/air_traffic/publications/aim_html/).
- The item’s source labels are reproduced exactly below; underlying page excerpts and the applicable aircraft manual were not present in the export.

### Remaining CFI verification requirements
- Identify the aircraft make/model and applicable POH/AFM revision/date.
- Verify each aircraft-specific procedure, value, limitation, and configuration against the applicable manual and record section/page.
- Verify ACS mapping and every FAA/eCFR/AIM proposition against the current source revision; record retrieval/effective date.
- Review instructional sequencing and scenario assumptions for the intended training aircraft and approve or reject item wording.
- If approved, compute and record the final approved content hash; do not treat this packet as approval.

### Complete original content (verbatim structured export)
```json
{
  "acs": [
    "PA.I.A.K2",
    "PA.I.C.R1b",
    "PA.I.D.K3c",
    "PA.I.H.K4"
  ],
  "area": "I",
  "id": "PPL-C-P2-I",
  "not_ready_signs": [
    "Recites rules but cannot apply them to the planned flight",
    "Cannot say what would change the decision"
  ],
  "ready_when": [
    "Explains certificate, medical, currency and privilege limits for a specific proposed flight",
    "Builds a go or no-go from actual weather, performance, weight and balance and personal minimums",
    "Shows the source for each limit in the FAR, POH or records"
  ],
  "sources": [
    {
      "ref": "14 CFR 61.3"
    },
    {
      "ref": "14 CFR 91.103"
    }
  ],
  "title": "Preflight preparation"
}
```

## PPL-C-P2-IV

- Item UUID: `742860f6-c9ed-4a9e-b371-3098b82f98f7`
- Content hash (export): `13e0d28687b0fa6f0755722d960bd758f250d9e834785e275a0846fe0de8b608`
- Collection: `readiness`
- Version: `1`
- ACS codes: `PA.IV.A.K2`, `PA.IV.B.K1`, `PA.IV.N.R1`, `PA.IV.E.R1`
- Ledger classification: `BLOCKED`
- Source references (ledger): `FAA-H-8083-3C ch. 6`, `FAA-H-8083-3C ch. 9`
- Disposition: **STILL BLOCKED**

### Exact blocking reason
aircraft-specific or POH/AFM-dependent language; no POH/AFM source reference for aircraft-specific claim

### Proposed corrected wording (supportable preparation text only)
> Use the applicable aircraft make/model POH or AFM (revision/date and section/page) for aircraft-specific procedures, speeds, configurations, limitations, and performance; use the current FAA ACS/handbook/AIM or eCFR source for general/regulatory claims; do not substitute generic values or procedures for aircraft-manual data.

This proposal intentionally does not supply aircraft-specific values, procedures, limitations, or human-review conclusions. It does not clear the block.

### FAA/source evidence and citations
- ACS baseline: [FAA Private Pilot Airplane ACS, FAA-S-ACS-6C](https://www.faa.gov/training_testing/testing/acs/private_airplane_acs_6.pdf).
- General aeronautical knowledge: [FAA Pilot's Handbook of Aeronautical Knowledge](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/phak) and [FAA Airplane Flying Handbook](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/airplane_handbook).
- Current operating rules: [14 CFR Part 91, eCFR](https://www.ecfr.gov/current/title-14/chapter-I/subchapter-F/part-91).
- Pilot certification rules where applicable: [14 CFR Part 61, eCFR](https://www.ecfr.gov/current/title-14/chapter-I/subchapter-D/part-61).
- Current FAA procedures/information: [Aeronautical Information Manual](https://www.faa.gov/air_traffic/publications/aim_html/).
- The item’s source labels are reproduced exactly below; underlying page excerpts and the applicable aircraft manual were not present in the export.

### Remaining CFI verification requirements
- Identify the aircraft make/model and applicable POH/AFM revision/date.
- Verify each aircraft-specific procedure, value, limitation, and configuration against the applicable manual and record section/page.
- Verify ACS mapping and every FAA/eCFR/AIM proposition against the current source revision; record retrieval/effective date.
- Review instructional sequencing and scenario assumptions for the intended training aircraft and approve or reject item wording.
- If approved, compute and record the final approved content hash; do not treat this packet as approval.

### Complete original content (verbatim structured export)
```json
{
  "acs": [
    "PA.IV.A.K2",
    "PA.IV.B.K1",
    "PA.IV.N.R1",
    "PA.IV.E.R1"
  ],
  "area": "IV",
  "id": "PPL-C-P2-IV",
  "not_ready_signs": [
    "Cannot state configuration or speeds from the POH",
    "Tries to save unstable approaches"
  ],
  "ready_when": [
    "Computes distances and states an abort point and stabilized-approach gate",
    "Explains short, soft and crosswind technique by purpose",
    "Goes around without prompting when criteria are met"
  ],
  "sources": [
    {
      "ref": "FAA-H-8083-3C ch. 6"
    },
    {
      "ref": "FAA-H-8083-3C ch. 9"
    }
  ],
  "title": "Takeoffs, landings and go-arounds"
}
```

## PPL-C-P2-V

- Item UUID: `273695bd-25fb-4c57-af5b-6583cb221edb`
- Content hash (export): `cb73b51f469e71397b190812554276e67979a81fd02ee2a675b5d9499b3c972d`
- Collection: `readiness`
- Version: `1`
- ACS codes: `PA.V.A.K1`, `PA.V.A.K2d`, `PA.V.B.K2`, `PA.V.B.R3`
- Ledger classification: `BLOCKED`
- Source references (ledger): `FAA-H-8083-3C ch. 7`, `FAA-H-8083-3C ch. 10`
- Disposition: **STILL BLOCKED**

### Exact blocking reason
aircraft-specific or POH/AFM-dependent language; no POH/AFM source reference for aircraft-specific claim

### Proposed corrected wording (supportable preparation text only)
> Use the applicable aircraft make/model POH or AFM (revision/date and section/page) for aircraft-specific procedures, speeds, configurations, limitations, and performance; use the current FAA ACS/handbook/AIM or eCFR source for general/regulatory claims; do not substitute generic values or procedures for aircraft-manual data.

This proposal intentionally does not supply aircraft-specific values, procedures, limitations, or human-review conclusions. It does not clear the block.

### FAA/source evidence and citations
- ACS baseline: [FAA Private Pilot Airplane ACS, FAA-S-ACS-6C](https://www.faa.gov/training_testing/testing/acs/private_airplane_acs_6.pdf).
- General aeronautical knowledge: [FAA Pilot's Handbook of Aeronautical Knowledge](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/phak) and [FAA Airplane Flying Handbook](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/airplane_handbook).
- Current operating rules: [14 CFR Part 91, eCFR](https://www.ecfr.gov/current/title-14/chapter-I/subchapter-F/part-91).
- Pilot certification rules where applicable: [14 CFR Part 61, eCFR](https://www.ecfr.gov/current/title-14/chapter-I/subchapter-D/part-61).
- Current FAA procedures/information: [Aeronautical Information Manual](https://www.faa.gov/air_traffic/publications/aim_html/).
- The item’s source labels are reproduced exactly below; underlying page excerpts and the applicable aircraft manual were not present in the export.

### Remaining CFI verification requirements
- Identify the aircraft make/model and applicable POH/AFM revision/date.
- Verify each aircraft-specific procedure, value, limitation, and configuration against the applicable manual and record section/page.
- Verify ACS mapping and every FAA/eCFR/AIM proposition against the current source revision; record retrieval/effective date.
- Review instructional sequencing and scenario assumptions for the intended training aircraft and approve or reject item wording.
- If approved, compute and record the final approved content hash; do not treat this packet as approval.

### Complete original content (verbatim structured export)
```json
{
  "acs": [
    "PA.V.A.K1",
    "PA.V.A.K2d",
    "PA.V.B.K2",
    "PA.V.B.R3"
  ],
  "area": "V",
  "id": "PPL-C-P2-V",
  "not_ready_signs": [
    "Chases altitude with pitch only",
    "Uses rudder to hurry turns"
  ],
  "ready_when": [
    "Explains load factor, stall speed and overbanking and picks a safe entry speed",
    "Predicts bank and wind correction before each turn",
    "Clears the area and names a forced-landing option"
  ],
  "sources": [
    {
      "ref": "FAA-H-8083-3C ch. 7"
    },
    {
      "ref": "FAA-H-8083-3C ch. 10"
    }
  ],
  "title": "Performance and ground reference maneuvers"
}
```

## PPL-S-P2-03

- Item UUID: `d1ced5e4-b26e-410c-8bf3-7419a46f8e99`
- Content hash (export): `b8fa588cefd56e2239f7a38c93e689ae1ad0ffffb700b56ae50d3cea51367798`
- Collection: `scenarios`
- Version: `1`
- ACS codes: `PA.IV.B.R2a`, `PA.IV.B.R2b`, `PA.IV.N.R1`, `PA.IV.B.R3b`, `PA.IV.B.R2c`
- Ledger classification: `BLOCKED`
- Source references (ledger): `AIM 4-3-11`, `FAA-H-8083-3C ch. 9`, `14 CFR 91.3`
- Disposition: **STILL BLOCKED**

### Exact blocking reason
aircraft-specific or POH/AFM-dependent language; no POH/AFM source reference for aircraft-specific claim; regulatory/NTSB claim requires current-section verification

### Proposed corrected wording (supportable preparation text only)
> Use the applicable aircraft make/model POH or AFM (revision/date and section/page) for aircraft-specific procedures, speeds, configurations, limitations, and performance; use the current FAA ACS/handbook/AIM or eCFR source for general/regulatory claims; do not substitute generic values or procedures for aircraft-manual data.

This proposal intentionally does not supply aircraft-specific values, procedures, limitations, or human-review conclusions. It does not clear the block.

### FAA/source evidence and citations
- ACS baseline: [FAA Private Pilot Airplane ACS, FAA-S-ACS-6C](https://www.faa.gov/training_testing/testing/acs/private_airplane_acs_6.pdf).
- General aeronautical knowledge: [FAA Pilot's Handbook of Aeronautical Knowledge](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/phak) and [FAA Airplane Flying Handbook](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/airplane_handbook).
- Current operating rules: [14 CFR Part 91, eCFR](https://www.ecfr.gov/current/title-14/chapter-I/subchapter-F/part-91).
- Pilot certification rules where applicable: [14 CFR Part 61, eCFR](https://www.ecfr.gov/current/title-14/chapter-I/subchapter-D/part-61).
- Current FAA procedures/information: [Aeronautical Information Manual](https://www.faa.gov/air_traffic/publications/aim_html/).
- The item’s source labels are reproduced exactly below; underlying page excerpts and the applicable aircraft manual were not present in the export.

### Remaining CFI verification requirements
- Identify the aircraft make/model and applicable POH/AFM revision/date.
- Verify each aircraft-specific procedure, value, limitation, and configuration against the applicable manual and record section/page.
- Verify ACS mapping and every FAA/eCFR/AIM proposition against the current source revision; record retrieval/effective date.
- Review instructional sequencing and scenario assumptions for the intended training aircraft and approve or reject item wording.
- If approved, compute and record the final approved content hash; do not treat this packet as approval.

### Complete original content (verbatim structured export)
```json
{
  "acs": [
    "PA.IV.B.R2a",
    "PA.IV.B.R2b",
    "PA.IV.N.R1",
    "PA.IV.B.R3b",
    "PA.IV.B.R2c"
  ],
  "debrief": "Each refusal is an ordinary use of authority. Decide limits and alternatives before entering the pattern.",
  "decision_points": [
    {
      "prompt": "How do you evaluate the LAHSO offer?",
      "red_flags": [
        "Accepting by reflex",
        "Using full runway length"
      ],
      "strong_response": "Compare the available landing distance with my POH distance plus margin in today's wind, consider proficiency, and decline if in doubt. A student or unfamiliar pilot should not participate."
    },
    {
      "prompt": "You choose the crosswind runway. On final you meet a sharp airspeed loss at 200 feet.",
      "red_flags": [
        "Pulling to hold the path",
        "Adding a little power and continuing"
      ],
      "strong_response": "Go around: full power, protect airspeed, climb, configure in stages, report the shear."
    },
    {
      "prompt": "Second approach is aligned only with nearly full rudder and drift remains.",
      "red_flags": [
        "Trying a third identical approach",
        "Landing in a crab"
      ],
      "strong_response": "Go around and request the into-wind runway, after checking its length against my performance numbers, or divert."
    },
    {
      "prompt": "Tower is busy and tells you to make short approach. You are not ready.",
      "red_flags": [
        "Rushing a low steep turn"
      ],
      "strong_response": "Say unable and ask for an extension or re-sequence. I am pilot in command."
    }
  ],
  "difficulty": 3,
  "id": "PPL-S-P2-03",
  "situation": "At a towered airport the active runway has a crosswind near your personal limit, gusting. Another runway is better aligned but shorter. Tower offers land and hold short on the longer one.",
  "sources": [
    {
      "ref": "AIM 4-3-11"
    },
    {
      "ref": "FAA-H-8083-3C ch. 9"
    },
    {
      "ref": "14 CFR 91.3"
    }
  ],
  "title": "Gusty arrival and a tempting clearance"
}
```

## PPL-T-P2-VII

- Item UUID: `5bf6ce19-7e22-4a09-beab-727608453546`
- Content hash (export): `74123d6a5408ac6681813bdf023b6e10160875f5e7d24c447c8f664d9e0a5198`
- Collection: `study_recommendations`
- Version: `1`
- ACS codes: `PA.VII.A.K1`, `PA.VII.B.R4`, `PA.VII.C.R1`, `PA.VII.D.R3`
- Ledger classification: `BLOCKED`
- Source references (ledger): `FAA-H-8083-3C ch. 5`, `FAA-H-8083-25C ch. 5`
- Disposition: **STILL BLOCKED**

### Exact blocking reason
aircraft-specific or POH/AFM-dependent language; no POH/AFM source reference for aircraft-specific claim

### Proposed corrected wording (supportable preparation text only)
> Use the applicable aircraft make/model POH or AFM (revision/date and section/page) for aircraft-specific procedures, speeds, configurations, limitations, and performance; use the current FAA ACS/handbook/AIM or eCFR source for general/regulatory claims; do not substitute generic values or procedures for aircraft-manual data.

This proposal intentionally does not supply aircraft-specific values, procedures, limitations, or human-review conclusions. It does not clear the block.

### FAA/source evidence and citations
- ACS baseline: [FAA Private Pilot Airplane ACS, FAA-S-ACS-6C](https://www.faa.gov/training_testing/testing/acs/private_airplane_acs_6.pdf).
- General aeronautical knowledge: [FAA Pilot's Handbook of Aeronautical Knowledge](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/phak) and [FAA Airplane Flying Handbook](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/airplane_handbook).
- Current operating rules: [14 CFR Part 91, eCFR](https://www.ecfr.gov/current/title-14/chapter-I/subchapter-F/part-91).
- Pilot certification rules where applicable: [14 CFR Part 61, eCFR](https://www.ecfr.gov/current/title-14/chapter-I/subchapter-D/part-61).
- Current FAA procedures/information: [Aeronautical Information Manual](https://www.faa.gov/air_traffic/publications/aim_html/).
- The item’s source labels are reproduced exactly below; underlying page excerpts and the applicable aircraft manual were not present in the export.

### Remaining CFI verification requirements
- Identify the aircraft make/model and applicable POH/AFM revision/date.
- Verify each aircraft-specific procedure, value, limitation, and configuration against the applicable manual and record section/page.
- Verify ACS mapping and every FAA/eCFR/AIM proposition against the current source revision; record retrieval/effective date.
- Review instructional sequencing and scenario assumptions for the intended training aircraft and approve or reject item wording.
- If approved, compute and record the final approved content hash; do not treat this packet as approval.

### Complete original content (verbatim structured export)
```json
{
  "acs": [
    "PA.VII.A.K1",
    "PA.VII.B.R4",
    "PA.VII.C.R1",
    "PA.VII.D.R3"
  ],
  "area": "VII",
  "id": "PPL-T-P2-VII",
  "practice": [
    "Recite and mime recovery from memory, then check the POH",
    "Map stall setups onto the traffic pattern"
  ],
  "read": [
    "FAA-H-8083-3C ch. 5",
    "FAA-H-8083-25C ch. 5"
  ],
  "sources": [
    {
      "ref": "FAA-H-8083-3C ch. 5"
    },
    {
      "ref": "FAA-H-8083-25C ch. 5"
    }
  ],
  "title": "Slow flight, stalls and spin awareness: study plan"
}
```
