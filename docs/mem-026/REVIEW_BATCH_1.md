# APEX-ACS-026 Remediation Review Batch 1

Status: preparation-only packet for owner/CFI review. No production rows, statuses, or publication state were changed.

- Source ledger: `docs/mem-025/ITEM_REVIEW_LEDGER.json`
- Source commit: `598cd777571cd67d90eea05a1347773f6269d0b7`
- Batch size: 9
- Batch disposition: all items **STILL BLOCKED** pending aircraft-specific evidence and qualified human review.

## PPL-F-P2-02

- Item UUID: `fe45a325-8a68-4253-93bd-f5c9b0ee4ea8`
- Content hash (export): `dec547e315a8257ebac554497733b275121fe282c939d06371ca98ea98ed1ebc`
- Collection: `oral_flows`
- Version: `1`
- ACS codes: `PA.VII.A.K1`, `PA.VII.B.K1`, `PA.VII.C.K1`, `PA.VII.D.K1`, `PA.V.A.K2d`, `PA.V.A.K2b`
- Ledger classification: `BLOCKED`
- Source references (ledger): `FAA-H-8083-3C ch. 5`, `FAA-H-8083-3C ch. 10`, `FAA-H-8083-25C ch. 5`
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
    "PA.VII.B.K1",
    "PA.VII.C.K1",
    "PA.VII.D.K1",
    "PA.V.A.K2d",
    "PA.V.A.K2b"
  ],
  "id": "PPL-F-P2-02",
  "opening": "We are going to talk about why airplanes stall.",
  "sources": [
    {
      "ref": "FAA-H-8083-3C ch. 5"
    },
    {
      "ref": "FAA-H-8083-3C ch. 10"
    },
    {
      "ref": "FAA-H-8083-25C ch. 5"
    }
  ],
  "stages": [
    {
      "expected": "Exceeding the critical angle of attack, at any speed or attitude.",
      "if_strong": "Ask how weight changes stall speed.",
      "if_weak": "Ask whether a nose-down airplane can stall.",
      "level": 1,
      "prompt": "What makes a wing stall?"
    },
    {
      "expected": "Load factor about 1.4, stall speed about 19 percent higher, more drag, overbanking tendency.",
      "if_strong": "Ask for the figure at 60 degrees.",
      "if_weak": "Ask what lift must do in a turn.",
      "level": 2,
      "prompt": "What happens in a 45 degree level turn?"
    },
    {
      "expected": "Power-on: higher nose, stronger left yaw, often sharper break; power-off: subtler cues, high sink.",
      "if_strong": "Ask why a trim stall can follow a go-around.",
      "if_weak": "Ask which needs more rudder.",
      "level": 3,
      "prompt": "Compare power-on and power-off stall behavior."
    },
    {
      "expected": "Yaw plus stall gives spin entry; recognize, recover with POH procedure, prevention first.",
      "if_strong": "Ask why some airplanes must never be spun.",
      "if_weak": "Ask for the two spin ingredients.",
      "level": 4,
      "prompt": "Now add rudder into the turn at the stall."
    }
  ],
  "title": "Angle of attack to spin"
}
```

## PPL-Q-GAP2-IV-09

- Item UUID: `e7f1fd78-6778-4bf4-a411-dfe6342956db`
- Content hash (export): `f65dfc37e67dba7b6c9bab678cc4cea36fe7257b897f2413f510aa48c74548ec`
- Collection: `questions`
- Version: `1`
- ACS codes: `PA.IV.A.R2b`, `PA.IV.C.R2b`, `PA.IV.E.R2b`
- Ledger classification: `BLOCKED`
- Source references (ledger): `AIM 7-1-22`, `FAA-H-8083-3C ch. 6`, `FAA-H-8083-25C ch. 12`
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
    "PA.IV.A.R2b",
    "PA.IV.C.R2b",
    "PA.IV.E.R2b"
  ],
  "category": "airport-operations",
  "caveats": "Gentler gusty conditions may be flown with extra speed per POH guidance.",
  "common_mistakes": [
    "Rotating faster and going anyway",
    "Treating the report as applying only to large aircraft",
    "Chasing airspeed into a stall"
  ],
  "difficulty": 3,
  "dpe_evaluating": "Whether you recognize warning signs and decline the departure.",
  "explanation": "Wind shear changes airspeed faster than a light airplane can accelerate. Avoidance is the only reliable defense. A delay costs minutes; an unrecoverable airspeed loss near the ground has no second attempt.",
  "follow_ups": [
    "What clouds or signs on the field would worry you?"
  ],
  "id": "PPL-Q-GAP2-IV-09",
  "model_answer": "I delay. A loss of that size low down can exceed what my airplane can recover from, particularly heavy or at high density altitude, and a nearby storm can produce a microburst. I wait for the cell to move away and for reports to improve. If I ever meet shear after takeoff, I use full power, hold the best climb attitude the airplane will tolerate without stalling, keep the configuration unless the POH says otherwise, and avoid turns.",
  "question": "Thunderstorms are building nearby and the windsock is swinging. A departing pilot reports a 15 knot airspeed loss at 300 feet. What do you do?",
  "real_world": "Waiting twenty minutes often removes the problem.",
  "requirement_level": "recommended",
  "sources": [
    {
      "ref": "AIM 7-1-22"
    },
    {
      "ref": "FAA-H-8083-3C ch. 6"
    },
    {
      "ref": "FAA-H-8083-25C ch. 12"
    }
  ]
}
```

## PPL-Q-GAP2-IV-16

- Item UUID: `fcdff209-f327-42ba-b369-742edff462d8`
- Content hash (export): `66de6768016b77fc28226457bbf9e4a35eedc4237fca8b95ada1129ccd5fd5d2`
- Collection: `questions`
- Version: `1`
- ACS codes: `PA.IV.A.R5`, `PA.IV.C.R5`, `PA.IV.E.R5`
- Ledger classification: `BLOCKED`
- Source references (ledger): `FAA-H-8083-3C ch. 6`, `FAA-H-8083-3C ch. 5`
- Disposition: **STILL BLOCKED**

### Exact blocking reason
empty caveats field; aircraft-specific or POH/AFM-dependent language; no POH/AFM source reference for aircraft-specific claim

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
    "PA.IV.A.R5",
    "PA.IV.C.R5",
    "PA.IV.E.R5"
  ],
  "category": "airport-operations",
  "caveats": "",
  "common_mistakes": [
    "Pulling harder",
    "Banking steeply to dodge",
    "Glancing down to reconfigure"
  ],
  "difficulty": 3,
  "dpe_evaluating": "Whether you resist instinct and manage energy near terrain.",
  "explanation": "Climb angle peaks at VX. Any other pitch, higher or lower, gives less height at the obstacle. The instinct to pull is strong precisely when it makes the problem worse.",
  "follow_ups": [
    "At what point before this should you have stopped?"
  ],
  "id": "PPL-Q-GAP2-IV-16",
  "model_answer": "The trap is pulling the nose higher, which puts me below VX, reduces climb and leads toward a stall at full power with no height to recover, possibly with yaw that starts a spin. I hold the best angle speed, keep the ball centered and confirm full power and correct configuration. A gentle turn toward lower ground may help if safe; steep turns raise stall speed. The real fix is earlier: an abort point and a go or no-go based on numbers.",
  "question": "On an obstacle climb you see the trees may be closer than planned. What are the traps, and what do you do?",
  "real_world": "Controlled flight into terrain and departure stalls often start this way.",
  "requirement_level": "recommended",
  "sources": [
    {
      "ref": "FAA-H-8083-3C ch. 6"
    },
    {
      "ref": "FAA-H-8083-3C ch. 5"
    }
  ]
}
```

## PPL-Q-GAP2-IV-23

- Item UUID: `bc6b03d4-d18c-46a6-b560-a240de278c07`
- Content hash (export): `99253beb5de7a5a20b3a89c32c43542a0e1eb7aec5048529c9752026e0824570`
- Collection: `questions`
- Version: `1`
- ACS codes: `PA.IV.B.R2b`, `PA.IV.D.R2b`, `PA.IV.F.R2b`, `PA.IV.M.R2b`
- Ledger classification: `BLOCKED`
- Source references (ledger): `AIM 7-1-22`, `FAA-H-8083-3C ch. 9`
- Disposition: **STILL BLOCKED**

### Exact blocking reason
empty caveats field; aircraft-specific or POH/AFM-dependent language; no POH/AFM source reference for aircraft-specific claim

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
    "PA.IV.B.R2b",
    "PA.IV.D.R2b",
    "PA.IV.F.R2b",
    "PA.IV.M.R2b"
  ],
  "category": "airport-operations",
  "caveats": "",
  "common_mistakes": [
    "Pulling back to hold the path",
    "Continuing with a small power addition",
    "Not reporting it"
  ],
  "difficulty": 2,
  "dpe_evaluating": "Whether you recognize shear and give priority to energy.",
  "explanation": "Airplane inertia keeps the ground speed up while the air changes, so airspeed takes the hit. Power restores energy; pitch alone trades it away.",
  "follow_ups": [
    "What would a shear that adds headwind look like, and why is it also a trap?"
  ],
  "id": "PPL-Q-GAP2-IV-23",
  "model_answer": "I have probably lost headwind through shear, so airspeed fell and lift with it. I go around: full power, lower the nose as needed to protect airspeed, then climb, without raising the nose just to stop the sink. I retract flaps in stages only as the POH directs. I report the shear. In a slip I would remove it at once to shed drag. If conditions persist, I wait or divert.",
  "question": "On short final the airspeed suddenly drops 15 knots and the airplane starts to sink. What happened and what do you do?",
  "real_world": "Shear is likely near storms, fronts, hills and buildings.",
  "requirement_level": "recommended",
  "sources": [
    {
      "ref": "AIM 7-1-22"
    },
    {
      "ref": "FAA-H-8083-3C ch. 9"
    }
  ]
}
```

## PPL-Q-GAP2-IV-29

- Item UUID: `4dde47f0-d64b-496e-86c6-086100de4044`
- Content hash (export): `4b9e94b5a9bf2933236b65060f46f9f8a04989fd5de420acbf7191b983eda124`
- Collection: `questions`
- Version: `1`
- ACS codes: `PA.IV.B.R3b`, `PA.IV.D.R3b`, `PA.IV.F.R3b`, `PA.IV.M.R3b`
- Ledger classification: `BLOCKED`
- Source references (ledger): `AIM 4-3-11`, `FAA Chart Supplement`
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
    "PA.IV.B.R3b",
    "PA.IV.D.R3b",
    "PA.IV.F.R3b",
    "PA.IV.M.R3b"
  ],
  "category": "airport-operations",
  "caveats": "AIM guidance also expects basic VFR weather for LAHSO.",
  "common_mistakes": [
    "Accepting by reflex",
    "Using runway length instead of available landing distance",
    "Slipping or floating past the point"
  ],
  "difficulty": 2,
  "dpe_evaluating": "Whether you know your authority and the performance check.",
  "explanation": "An accepted clearance binds you like any other, so the time to say no is before accepting it. Comparing distances in advance turns a time-pressured radio call into a simple yes or no.",
  "follow_ups": [
    "You float long after accepting. What do you do?"
  ],
  "id": "PPL-Q-GAP2-IV-29",
  "model_answer": "I need to know the available landing distance from the Chart Supplement or ATC and compare it with my POH landing distance plus margin, with today's wind, weight, surface and my proficiency. Student pilots and those unfamiliar should not participate, and I may decline any LAHSO clearance. If I accept, I read it back including \"hold short of\", and stop or exit before that point. A rejected landing is still allowed: I keep separation and tell ATC promptly.",
  "question": "Tower clears you to land and hold short of a crossing runway. What do you consider before accepting?",
  "real_world": "Know your answer before the frequency gets busy.",
  "requirement_level": "mixed",
  "sources": [
    {
      "ref": "AIM 4-3-11"
    },
    {
      "ref": "FAA Chart Supplement"
    }
  ]
}
```

## PPL-Q-GAP2-IV-36

- Item UUID: `861dc3cb-9947-4da5-8adb-b64f2b110238`
- Content hash (export): `944dcc2ebea99ef01dcbbe2f78b5b2c0d94c0272ad07e586a121d402bcaf32a4`
- Collection: `questions`
- Version: `1`
- ACS codes: `PA.IV.M.R8`, `PA.IV.M.R9`
- Ledger classification: `BLOCKED`
- Source references (ledger): `FAA-H-8083-3C ch. 9`
- Disposition: **STILL BLOCKED**

### Exact blocking reason
empty caveats field; aircraft-specific or POH/AFM-dependent language; no POH/AFM source reference for aircraft-specific claim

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
    "PA.IV.M.R8",
    "PA.IV.M.R9"
  ],
  "category": "airport-operations",
  "caveats": "",
  "common_mistakes": [
    "Removing rudder abruptly at the last moment",
    "Accepting a crooked touchdown",
    "Treating a go-around as a failure"
  ],
  "difficulty": 2,
  "dpe_evaluating": "Whether you apply stability criteria to a slip approach.",
  "explanation": "A slip fixes height, not instability. If it has not settled the approach by the gate, its job was not done. Judging the whole approach, not only altitude, keeps the decision honest.",
  "follow_ups": [
    "What does releasing rudder pressure abruptly do?"
  ],
  "id": "PPL-Q-GAP2-IV-36",
  "model_answer": "I go around: full power, coordinate, set the climb attitude and configure per the POH. A landing with the nose off the track loads the gear sideways and can cause a ground loop or gear damage, and an approach with unsteady speed is unstable. On the next circuit I start the descent correction earlier so the slip is finished and the approach settled before the flare.",
  "question": "At 100 feet your slip is still in, speed is wandering and you are not sure you will be aligned at touchdown. What do you do?",
  "real_world": "A second circuit is cheap compared with side-loaded gear.",
  "requirement_level": "recommended",
  "sources": [
    {
      "ref": "FAA-H-8083-3C ch. 9"
    }
  ]
}
```

## PPL-Q-GAP2-V-03

- Item UUID: `fefb9d39-1c85-46ad-af0f-0c54e660ffde`
- Content hash (export): `7df2da0da6a9f2da74daa668532980eaa10bb9a2b59b6e78e12d6bb28295c985`
- Collection: `questions`
- Version: `1`
- ACS codes: `PA.V.A.R3`, `PA.V.A.R5`
- Ledger classification: `BLOCKED`
- Source references (ledger): `FAA-H-8083-3C ch. 10`, `FAA-H-8083-3C ch. 5`, `FAA-H-8083-25C ch. 5`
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
    "PA.V.A.R3",
    "PA.V.A.R5"
  ],
  "category": "aerodynamics",
  "caveats": "Practise at altitudes your instructor and the ACS call for.",
  "common_mistakes": [
    "Tightening with rudder",
    "Practising steep turns low",
    "Assuming airspeed above the 1 G stall speed is safe"
  ],
  "difficulty": 3,
  "dpe_evaluating": "Whether you link load factor, coordination and terrain.",
  "explanation": "A spin needs a stall plus yaw. Steep low turns supply the first and careless rudder supplies the second. Shallow coordinated turns near terrain keep both ingredients apart.",
  "follow_ups": [
    "What is stall speed at 45 degrees if it is 50 knots level?"
  ],
  "id": "PPL-Q-GAP2-V-03",
  "model_answer": "Bank raises load factor and stall speed, about 40 percent higher at 60 degrees. If I add rudder to hurry the turn, the airplane skids; a stall then has yaw, which can produce a spin with no height to recover. A slip is more forgiving but still costs altitude. Low down, the temptation to tighten a turn for a runway or a landmark is strong. I keep turns coordinated and shallow near the ground and go around or widen out instead.",
  "question": "Why is an uncoordinated steep turn at low altitude so dangerous?",
  "real_world": "Sightseeing turns around a house are a common trap.",
  "requirement_level": "recommended",
  "sources": [
    {
      "ref": "FAA-H-8083-3C ch. 10"
    },
    {
      "ref": "FAA-H-8083-3C ch. 5"
    },
    {
      "ref": "FAA-H-8083-25C ch. 5"
    }
  ]
}
```

## PPL-Q-GAP2-V-07

- Item UUID: `a5c55ede-b178-4ca6-8b4b-b497acd4ec02`
- Content hash (export): `37b314db6b08d205e9e0712c61533c476596bf6d7b8dd9e7ae0fe4192596fcc1`
- Collection: `questions`
- Version: `1`
- ACS codes: `PA.V.B.R3`, `PA.V.B.R5`
- Ledger classification: `BLOCKED`
- Source references (ledger): `FAA-H-8083-3C ch. 7`, `FAA-H-8083-3C ch. 5`
- Disposition: **STILL BLOCKED**

### Exact blocking reason
empty caveats field; aircraft-specific or POH/AFM-dependent language; no POH/AFM source reference for aircraft-specific claim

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
    "PA.V.B.R3",
    "PA.V.B.R5"
  ],
  "category": "aerodynamics",
  "caveats": "",
  "common_mistakes": [
    "Skidding the turn",
    "Yanking to tighten",
    "Forgetting terrain while fixing the shape"
  ],
  "difficulty": 3,
  "dpe_evaluating": "Whether you protect the airplane ahead of a perfect ground track.",
  "explanation": "Corrections made with rudder alone create yaw without the matching bank, which is what turns a stall into a spin. Accepting an imperfect track is always better than distorting coordination at low height.",
  "follow_ups": [
    "How would you set up the turn earlier next time?"
  ],
  "id": "PPL-Q-GAP2-V-07",
  "model_answer": "I must not push the nose around with extra rudder or pull hard with a steep bank at low height. That skids the airplane or raises load factor near stall speed, the combination that leads to a spin. I hold coordinated flight, accept the wider track, and adjust bank within limits, then correct gently on the next leg and plan the next turn earlier. In a real pattern the answer to a bad overshoot is a go-around.",
  "question": "On the downwind-to-base turn of a rectangular course you are drifting wide. What must you not do?",
  "real_world": "This is the training version of the base-to-final accident.",
  "requirement_level": "recommended",
  "sources": [
    {
      "ref": "FAA-H-8083-3C ch. 7"
    },
    {
      "ref": "FAA-H-8083-3C ch. 5"
    }
  ]
}
```

## PPL-Q-GAP2-VII-04

- Item UUID: `78c89631-ade3-4386-a7c3-5428ec2e1af0`
- Content hash (export): `10314b4f5882624b60fbcc8ff4a6057e23a19ce726f6d4e532667c0b6fc3b834`
- Collection: `questions`
- Version: `1`
- ACS codes: `PA.VII.B.K3`, `PA.VII.B.R1`
- Ledger classification: `BLOCKED`
- Source references (ledger): `FAA-H-8083-3C ch. 5`, `FAA-H-8083-3C ch. 9`
- Disposition: **STILL BLOCKED**

### Exact blocking reason
empty caveats field; aircraft-specific or POH/AFM-dependent language; no POH/AFM source reference for aircraft-specific claim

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
    "PA.VII.B.K3",
    "PA.VII.B.R1"
  ],
  "category": "aerodynamics",
  "caveats": "",
  "common_mistakes": [
    "Pulling to reach the field",
    "Steepening a skidding turn",
    "Ignoring the horn on short final"
  ],
  "difficulty": 2,
  "dpe_evaluating": "Whether you can name real situations and prevention.",
  "explanation": "Each case involves asking the wing for more lift when there is little power or height to fix it. Prevention is mostly energy planning done before the situation becomes tight.",
  "follow_ups": [
    "You are short of the field in a glide. What now?"
  ],
  "id": "PPL-Q-GAP2-VII-04",
  "model_answer": "Stretching a glide after an engine failure, raising the nose on a low final, a slow overshooting base-to-final turn with bottom rudder, and slowing while distracted by traffic or checklists. Prevention is a stabilized approach at target speed, coordinated turns with bank limits, going around instead of stretching, trimming correctly and treating the warning as a command to lower the nose. After an engine failure I fly best glide and accept the landing area it can reach.",
  "question": "Which situations lead to an inadvertent power-off stall, and how do you prevent them?",
  "real_world": "Most stall accidents start as ordinary approaches that drifted.",
  "requirement_level": "recommended",
  "sources": [
    {
      "ref": "FAA-H-8083-3C ch. 5"
    },
    {
      "ref": "FAA-H-8083-3C ch. 9"
    }
  ]
}
```
