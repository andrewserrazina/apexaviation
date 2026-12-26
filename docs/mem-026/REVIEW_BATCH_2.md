# APEX-ACS-026 Remediation Review Batch 2

Status: preparation-only packet for owner/CFI review. No production rows, statuses, or publication state were changed.

- Source ledger: `docs/mem-025/ITEM_REVIEW_LEDGER.json`
- Source commit: `598cd777571cd67d90eea05a1347773f6269d0b7`
- Batch size: 9
- Batch disposition: all items **STILL BLOCKED** pending aircraft-specific evidence and qualified human review.

## PPL-Q-GAP2-VII-07

- Item UUID: `6208e420-017e-4293-b04a-49979d80c9d8`
- Content hash (export): `95f57ca292fdb43645b37c56065a1d488d9d185a55f8045bdf9c2d598ab851e1`
- Collection: `questions`
- Version: `1`
- ACS codes: `PA.VII.A.R1`, `PA.VII.B.R3`, `PA.VII.C.R3`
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
    "PA.VII.A.R1",
    "PA.VII.B.R3",
    "PA.VII.C.R3"
  ],
  "category": "aerodynamics",
  "caveats": "The horn normally sounds in the flare on many airplanes; context matters.",
  "common_mistakes": [
    "Ignoring a short chirp",
    "Adding power but keeping the pitch",
    "Continuing the approach unchanged"
  ],
  "difficulty": 2,
  "dpe_evaluating": "Whether you treat warnings in normal operations as action items.",
  "explanation": "The warning senses angle of attack, so it reflects the actual loading, which the airspeed number does not. Acting on the first sound costs little compared with verifying it against the airspeed indicator.",
  "follow_ups": [
    "How is this different from a chirp during slow flight practice?"
  ],
  "id": "PPL-Q-GAP2-VII-07",
  "model_answer": "Outside a training maneuver or the last moment of the flare, a stall warning means my margin is nearly gone. I immediately lower the nose, keep the turn coordinated, shallow the bank and add power, then reassess and go around if the approach is not stable. I do not silence it mentally because airspeed looks right: bank, gusts or a skid can raise the stall speed. Then I ask how I got slow.",
  "question": "The stall horn chirps as you turn base. What does that mean and what do you do?",
  "real_world": "A chirp on a gusty day is data about your speed margin.",
  "requirement_level": "recommended",
  "sources": [
    {
      "ref": "FAA-H-8083-3C ch. 5"
    }
  ]
}
```

## PPL-Q-GAP2-VII-10

- Item UUID: `f3e615fd-7296-438d-ad5e-8a34fbe225c0`
- Content hash (export): `5ac60ec45253882ab6d902ce6fb9ea75b748fcc75018fa4b8fdf2f7ea4219f79`
- Collection: `questions`
- Version: `1`
- ACS codes: `PA.VII.A.R4`, `PA.VII.B.R6`, `PA.VII.C.R6`, `PA.VII.D.R4`
- Ledger classification: `BLOCKED`
- Source references (ledger): `FAA-H-8083-3C ch. 5`, `FAA-H-8083-25C ch. 11`, `FAA-H-8083-25C ch. 12`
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
    "PA.VII.A.R4",
    "PA.VII.B.R6",
    "PA.VII.C.R6",
    "PA.VII.D.R4"
  ],
  "category": "aerodynamics",
  "caveats": "",
  "common_mistakes": [
    "Saying stall IAS rises greatly with altitude",
    "Practising near storms",
    "Using sea-level recovery heights"
  ],
  "difficulty": 3,
  "dpe_evaluating": "Whether you include the environment in stall and spin risk.",
  "explanation": "Indicated stall speed is unchanged by density, but everything used to recover is weaker or bigger. Planning practice height and avoiding convective weather restore the lost margin.",
  "follow_ups": [
    "How would you change your practice altitude at a high field?"
  ],
  "id": "PPL-Q-GAP2-VII-10",
  "model_answer": "Gusts change angle of attack suddenly and can stall me above the usual speed or drop a wing, adding yaw. A microburst turns a headwind into a downdraft and tailwind, taking airspeed and height faster than power can restore. At high density altitude the engine and propeller give less power, true airspeed is higher, turn radius is larger and recovery costs more height. So I add margin, practise higher and avoid convective weather entirely.",
  "question": "How can turbulence, a microburst and high density altitude affect slow flight, stalls and spin risk?",
  "real_world": "Terrain that is easy to clear on a cool day may not be in summer.",
  "requirement_level": "recommended",
  "sources": [
    {
      "ref": "FAA-H-8083-3C ch. 5"
    },
    {
      "ref": "FAA-H-8083-25C ch. 11"
    },
    {
      "ref": "FAA-H-8083-25C ch. 12"
    }
  ]
}
```

## PPL-Q-GAP2-VII-11

- Item UUID: `09dc103a-102c-45ac-83b5-f8f08232c362`
- Content hash (export): `777ed24bce65f5491f2ac342c67402e219bea12eb7c80d251361d911d180db08`
- Collection: `questions`
- Version: `1`
- ACS codes: `PA.VII.A.R5`, `PA.VII.B.R7`, `PA.VII.C.R7`, `PA.VII.D.R5`
- Ledger classification: `BLOCKED`
- Source references (ledger): `FAA-H-8083-3C ch. 5`, `AIM 8-1-6`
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
    "PA.VII.A.R5",
    "PA.VII.B.R7",
    "PA.VII.C.R7",
    "PA.VII.D.R5"
  ],
  "category": "aerodynamics",
  "caveats": "Follow local practice area procedures.",
  "common_mistakes": [
    "One quick glance",
    "Not looking below",
    "Relying on ADS-B"
  ],
  "difficulty": 1,
  "dpe_evaluating": "Whether your clearing is real and repeated.",
  "explanation": "The nose-high attitude blocks forward view and the maneuver changes altitude, so the space has to be checked before entry. Repeating the checks between maneuvers accounts for traffic that has arrived since.",
  "follow_ups": [
    "What is your entry altitude and why?"
  ],
  "id": "PPL-Q-GAP2-VII-11",
  "model_answer": "I choose an area away from airways, pattern traffic and known training congestion, at an altitude allowing recovery, generally no lower than 1,500 feet AGL for single-engine airplanes or higher if the POH says. I make clearing turns looking above, level and especially below, since I will lose height. I announce on the practice area frequency or use flight following, check ADS-B as a supplement and repeat clearing turns between maneuvers.",
  "question": "Before slow flight or stalls, how do you protect against a collision?",
  "real_world": "Flight schools concentrate in the same practice areas.",
  "requirement_level": "recommended",
  "sources": [
    {
      "ref": "FAA-H-8083-3C ch. 5"
    },
    {
      "ref": "AIM 8-1-6"
    }
  ]
}
```

## PPL-Q-GAP2-VIII-14

- Item UUID: `61aab992-0df5-48d2-8b04-a3030932e479`
- Content hash (export): `46b2cdddc32b27ac33af7d7d33e82da9801e4c7912a45e7c5dfba146a8c98441`
- Collection: `questions`
- Version: `1`
- ACS codes: `PA.VIII.E.K2`, `PA.VIII.E.R9`, `PA.VIII.E.R10`
- Ledger classification: `BLOCKED`
- Source references (ledger): `FAA-H-8083-15B ch. 7`, `FAA-H-8083-3C ch. 5`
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
    "PA.VIII.E.K2",
    "PA.VIII.E.R9",
    "PA.VIII.E.R10"
  ],
  "category": "aircraft-systems",
  "caveats": "An attitude indicator may tumble or be wrong; cross-check.",
  "common_mistakes": [
    "Pulling before leveling in a dive",
    "Reacting to body feel",
    "Snatching at the controls"
  ],
  "difficulty": 3,
  "dpe_evaluating": "Whether you diagnose first and apply the correct sequence.",
  "explanation": "The order protects against the nearer limit: stall when slow, overstress when fast. Reading the airspeed trend is what tells you which limit is closer.",
  "follow_ups": [
    "What if the attitude indicator has failed?"
  ],
  "id": "PPL-Q-GAP2-VIII-14",
  "model_answer": "First I read airspeed, altimeter and VSI trend with the attitude indicator and turn coordinator. Nose-high, speed falling: add power, apply forward pressure to lower the nose, then roll level, all nearly together. Nose-low, speed rising: reduce power, level the wings, then gently raise the nose, unloading first if in a tight spiral. I use smooth coordinated inputs, stop the pitch at level as the needles reverse, then restore power and climb if needed. The POH procedure takes priority.",
  "question": "How do you assess and recover from a nose-high and a nose-low unusual attitude by instruments?",
  "real_world": "Checking the airspeed trend takes a second and decides everything after.",
  "requirement_level": "mixed",
  "sources": [
    {
      "ref": "FAA-H-8083-15B ch. 7"
    },
    {
      "ref": "FAA-H-8083-3C ch. 5"
    }
  ]
}
```

## PPL-Q-GAP2-XI-02

- Item UUID: `6f7e8417-080f-4c22-bf1f-15eddf69b87b`
- Content hash (export): `62e425a0158c51d96274ff7c06381f593fe8a39e04190ee17cb108f510d23507`
- Collection: `questions`
- Version: `1`
- ACS codes: `PA.XI.A.K3`, `PA.XI.A.R7`
- Ledger classification: `BLOCKED`
- Source references (ledger): `14 CFR 91.205(c)`, `14 CFR 91.213`, `14 CFR 91.209`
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
    "PA.XI.A.K3",
    "PA.XI.A.R7"
  ],
  "category": "airport-operations",
  "caveats": "Operating limitations or an AD may require more than 91.205.",
  "common_mistakes": [
    "Saying a landing light is always required",
    "Skipping the placard",
    "Ignoring the KOEL or POH"
  ],
  "difficulty": 2,
  "dpe_evaluating": "Whether you determine legality and then assess risk.",
  "explanation": "Legal to defer is not the same as wise to fly without. Work through legality first, then ask whether today's flight is still acceptable without it.",
  "follow_ups": [
    "Can you still fly in daylight with the dead position light?"
  ],
  "id": "PPL-Q-GAP2-XI-02",
  "model_answer": "Day VFR equipment plus position lights, an anticollision light system, an adequate electrical source and spare fuses if used. An electric landing light is required only for hire. For an inoperative item I apply 91.213: MEL if there is one; otherwise check the type data, KOEL, 91.205 and ADs, then remove or deactivate and placard. A position light is required at night, so that stops the night flight. A landing light on a private flight may be deferrable, but I judge the risk.",
  "question": "Before a night VFR flight, what equipment is required, and what do you do if the landing light or a position light is out?",
  "real_world": "Check lights in the daytime preflight if a night return is possible.",
  "requirement_level": "regulatory",
  "sources": [
    {
      "ref": "14 CFR 91.205(c)"
    },
    {
      "ref": "14 CFR 91.213"
    },
    {
      "ref": "14 CFR 91.209"
    }
  ]
}
```

## PPL-Q-I-B-001

- Item UUID: `3cd782e4-4252-422c-b60b-dbe8763db06a`
- Content hash (export): `5b64bdbcd3f287d7ff67e7a1a483742dc93b827a724b3cf016463953a8ef899a`
- Collection: `questions`
- Version: `1`
- ACS codes: `PA.I.B.K1c`
- Ledger classification: `BLOCKED`
- Source references (ledger): `14 CFR 91.403(a)`, `14 CFR 91.417(a)`, `FAA-H-8083-25C ch. 7`, `FAA-H-8083-25C ch. 9`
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
    "PA.I.B.K1c"
  ],
  "category": "airworthiness",
  "caveats": "Regulatory: ADs (part 39). Advisory: SAIBs.",
  "common_mistakes": [
    "Calling a SAIB a minor AD",
    "Assuming AD compliance covers every known issue"
  ],
  "difficulty": 2,
  "dpe_evaluating": "Whether the applicant distinguishes mandatory action from safety information.",
  "explanation": "Not mandatory does not mean irrelevant; the concern is real even where no AD exists. Owners and pilots benefit because a bulletin often describes early service experience, including symptoms worth looking for, before any mandatory action exists.",
  "follow_ups": [
    "Who keeps AD records?",
    "What if a recurring AD comes due mid-trip?"
  ],
  "id": "PPL-Q-I-B-001",
  "model_answer": "An AD is a regulation: if it applies, I may not operate the aircraft unless it is complied with. A SAIB is information the FAA publishes to alert owners and pilots to an airworthiness concern and recommend action, but it is not mandatory. I read applicable SAIBs because they can change what I look for on preflight or how I operate, and I ask maintenance whether the recommendation has been considered. Both are searchable by make and model.",
  "question": "How is a Special Airworthiness Information Bulletin different from an Airworthiness Directive, and why would you read one?",
  "real_world": "A SAIB on fuel caps or propeller behavior can shape your next preflight.",
  "requirement_level": "mixed",
  "sources": [
    {
      "ref": "14 CFR 91.403(a)"
    },
    {
      "ref": "14 CFR 91.417(a)"
    },
    {
      "ref": "FAA-H-8083-25C ch. 7"
    },
    {
      "ref": "FAA-H-8083-25C ch. 9"
    }
  ]
}
```

## PPL-Q-I-B-003

- Item UUID: `1ab19cb8-95d3-4053-adbf-cbe2dd73997f`
- Content hash (export): `e01fa542a84a1592572a25f68ae2c49d6b2fd42ceee43c05ecb087d124067c56`
- Collection: `questions`
- Version: `1`
- ACS codes: `PA.I.B.K3b`, `PA.I.B.K3c`, `PA.I.B.K3d`
- Ledger classification: `BLOCKED`
- Source references (ledger): `14 CFR 91.213`, `FAA-H-8083-25C ch. 9`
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
    "PA.I.B.K3b",
    "PA.I.B.K3c",
    "PA.I.B.K3d"
  ],
  "category": "airworthiness",
  "caveats": "Most light training airplanes have no MEL; content of a KOEL is airplane specific.",
  "common_mistakes": [
    "Treating a master MEL as usable by itself",
    "Ignoring the records entry and conditions under an MEL"
  ],
  "difficulty": 3,
  "dpe_evaluating": "Whether the applicant can apply both lists and record the discrepancy.",
  "explanation": "A KOEL tells you what must work; an MEL tells you what may be inoperative and how. Neither one replaces the rest of the rules: equipment required by regulation or an airworthiness directive still has to operate for the flight planned.",
  "follow_ups": [
    "What goes in the logbook when you deactivate an item?",
    "Can an MEL defer an AD-required item?"
  ],
  "id": "PPL-Q-I-B-003",
  "model_answer": "A KOEL is the manufacturer's list in the POH or AFM of equipment required for each kind of operation, such as day or night VFR. If an item is required there, it must work. An MEL is a specific approval for one aircraft, used with a letter of authorization, that allows operation with listed items inoperative under its conditions; records must show the discrepancy, and I follow any placard or procedure. Without an MEL I use 91.213(d).",
  "question": "What is the difference between an MEL and a KOEL, and how does each affect dispatch with something inoperative?",
  "real_world": "Ask which system your flight school uses before your first squawk.",
  "requirement_level": "regulatory",
  "sources": [
    {
      "ref": "14 CFR 91.213"
    },
    {
      "ref": "FAA-H-8083-25C ch. 9"
    }
  ]
}
```

## PPL-Q-I-B-004

- Item UUID: `62e9711b-0cf9-4ab0-85be-c0fa8022be80`
- Content hash (export): `9a84e7e5c999dd36df3683e58fc0f6333a5e1cfd8cb6d4329e6b2b48a59eb597`
- Collection: `questions`
- Version: `1`
- ACS codes: `PA.I.B.K4`
- Ledger classification: `BLOCKED`
- Source references (ledger): `14 CFR 91.319`, `14 CFR 91.327`, `14 CFR 91.203`, `FAA-H-8083-25C ch. 9`
- Disposition: **STILL BLOCKED**

### Exact blocking reason
aircraft-specific or POH/AFM-dependent language; no POH/AFM source reference for aircraft-specific claim; regulatory/NTSB claim requires current-section verification; currentness-sensitive claim requires dated authoritative check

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
    "PA.I.B.K4"
  ],
  "category": "airworthiness",
  "caveats": "91.319, 91.327 and aircraft-specific limitations differ; recent amendments affect light-sport aircraft, so confirm current text.",
  "common_mistakes": [
    "Assuming all airplanes may carry passengers anywhere",
    "Believing a special certificate means unsafe"
  ],
  "difficulty": 2,
  "dpe_evaluating": "Whether the applicant links certificate type to operating limitations.",
  "explanation": "The certificate type tells you which operating rules and limitations attach to the airframe. It matters to a renter or borrower because the airplane may look ordinary while carrying limits on who and what can be flown.",
  "follow_ups": [
    "Where is the certificate displayed?",
    "Does a standard certificate expire?"
  ],
  "id": "PPL-Q-I-B-004",
  "model_answer": "Standard certificates are issued for categories such as normal, utility, acrobatic, commuter and transport. Special certificates cover primary, restricted, limited, light-sport, provisional, experimental and special flight permit cases. Special categories usually carry operating limitations; for example experimental aircraft are limited in purpose and compensation and by default fly day VFR, with passengers told of the experimental status. I check the certificate in the airplane and its limitations before assuming I can fly a mission.",
  "question": "What is the difference between a standard and a special airworthiness certificate, and why does it matter to you as pilot?",
  "real_world": "A friend's experimental airplane may not allow the trip you have in mind.",
  "requirement_level": "regulatory",
  "sources": [
    {
      "ref": "14 CFR 91.319"
    },
    {
      "ref": "14 CFR 91.327"
    },
    {
      "ref": "14 CFR 91.203"
    },
    {
      "ref": "FAA-H-8083-25C ch. 9"
    }
  ]
}
```

## PPL-Q-REV-aw-16

- Item UUID: `7fc1e67a-a2ea-4860-9c59-42ecd85446d9`
- Content hash (export): `1f77d27785c4b02eeb19aa4a172e57543470a0abec5e5bc8e837ac13b4f67a76`
- Collection: `questions`
- Version: `1`
- ACS codes: `PA.I.B.K1b`, `PA.I.B.K1e`
- Ledger classification: `BLOCKED`
- Source references (ledger): `14 CFR 1.1`, `14 CFR 91.417(a)`, `14 CFR 91.9(a)`, `FAA-H-8083-25C ch. 9`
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
    "PA.I.B.K1b",
    "PA.I.B.K1e"
  ],
  "category": "airworthiness",
  "caveats": "Classification is a maintenance determination; a pilot's role is to check that records and supplements exist.",
  "common_mistakes": [
    "Requiring both an airworthiness effect and unusual methods before calling it major",
    "Assuming good workmanship makes approval paperwork unnecessary"
  ],
  "difficulty": 2,
  "dpe_evaluating": "Whether the applicant can connect alterations to the records that show the airplane remains airworthy.",
  "explanation": "The definition is 'not in the specifications' plus either an airworthiness effect or a non-elementary method, so a skillfully done change can still be major. The label matters because it decides what approval data and records must exist before the airplane is returned to service.",
  "follow_ups": [
    "What is a supplemental type certificate?",
    "Why might the POH now have a supplement?"
  ],
  "id": "PPL-Q-REV-aw-16",
  "model_answer": "A major alteration is one not listed in the aircraft, engine or propeller specifications that either might appreciably affect weight, balance, structural strength, performance, powerplant operation, flight characteristics or other airworthiness qualities, or is not done by accepted practices or elementary operations. Either branch is enough. I would expect properly approved data, commonly recorded on FAA Form 337, a maintenance record entry, and any revised weight and balance, equipment list or flight manual supplement.",
  "question": "What does it mean for an aircraft alteration to be a \"major alteration,\" and how does that affect the aircraft's airworthiness documentation?",
  "real_world": "Before flying a newly modified rental, look for the approval and the new weight and balance.",
  "requirement_level": "regulatory",
  "revises": "aw-16",
  "revision_reason": "The old definition joins the two branches with 'and'; 14 CFR 1.1 makes either one sufficient.",
  "sources": [
    {
      "ref": "14 CFR 1.1"
    },
    {
      "ref": "14 CFR 91.417(a)"
    },
    {
      "ref": "14 CFR 91.9(a)"
    },
    {
      "ref": "FAA-H-8083-25C ch. 9"
    }
  ]
}
```
