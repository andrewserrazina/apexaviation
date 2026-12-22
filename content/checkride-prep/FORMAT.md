# Checkride Prep content contract

Files here are the source of truth for new and revised checkride content. Nothing in this
directory is published by being committed: the loader imports every item as `draft`, and only
an instructor review in the admin portal can move it to `approved`.

Run `node scripts/checkride/validate.mjs` after any edit. It must report zero errors.

## Layout

```
content/checkride-prep/
  acs/<certificate>.json            generated from the FAA PDF (do not edit)
  sources/index.json                generated citation index (do not edit)
  <certificate_key>/
    questions/<name>.json           array of question objects
    scenarios.json                  array
    oral_flows.json                 array
    quick_reference.json            array
    binder.json                     array
    readiness.json                  array
    study_recommendations.json      array
```

| certificate_key     | id prefix | ACS file                 | ACS code prefix |
|---------------------|-----------|--------------------------|-----------------|
| private_airplane    | PPL       | private_airplane.json    | PA              |
| instrument_airplane | IRA       | instrument_airplane.json | IR              |
| commercial_asel     | CAS       | commercial_airplane.json | CA              |

Ids are globally unique and never reused: `<PREFIX>-<Q|S|F|R|B|C|T>-<anything>`, for example
`IRA-Q-VI-A-001` (Q question, S scenario, F oral flow, R quick reference, B binder section,
C readiness criterion, T study recommendation).

`acs` arrays hold element codes exactly as written in the ACS file. Only airplane single-engine
land (ASEL) tasks are in scope.

## Sources

Every item has a non-empty `sources` array of `{ "ref": "...", "note": "optional" }`.
`ref` must be one of these forms, and is machine-checked against `sources/index.json`:

- `14 CFR 91.175` or `14 CFR 91.175(c)` / `49 CFR 830.5`
- `AIM 5-4-7`
- `FAA-H-8083-15B ch. 7` (8083-25C PHAK, -3C AFH, -15B IFH, -16B IPH, -28B AWH, -2A RMH)
- `AC 91-74` (only circulars the ACS itself references)
- `FAA-S-ACS-8C` (the certificate's own ACS)
- `FAA Chart Supplement`, `FAA Aeronautical Chart Users' Guide`, `POH/AFM`

Read the cited passage before citing it. If no source supports a statement, remove the statement.

## Question

```json
{
  "id": "IRA-Q-VI-A-001",
  "acs": ["IR.VI.A.K1", "IR.VI.A.R2"],
  "category": "approaches",
  "difficulty": 2,
  "question": "Examiner's spoken question.",
  "model_answer": "What a strong applicant says, in plain first-person-neutral prose.",
  "explanation": "Why it is so: the understanding behind the answer.",
  "common_mistakes": ["..."],
  "dpe_evaluating": "What the question is testing.",
  "real_world": "How it matters on an actual flight.",
  "requirement_level": "regulatory",
  "caveats": "Exceptions, ambiguity, or aircraft-specific limits. Empty string if none.",
  "follow_ups": ["A harder probe an examiner could ask next."],
  "sources": [{ "ref": "14 CFR 91.175(c)" }]
}
```

`difficulty`: 1 recall with understanding, 2 application, 3 judgment or integration.
`requirement_level`: `regulatory`, `recommended`, `aircraft_specific`, or `mixed` (say which
part is which in the text).

A question that revises an existing production question adds `"revises": "<existing id>"` and
`"revision_reason": "..."`.

Commercial items may carry `"aircraft_class": "ASEL"` or `"common"` so a later multi-engine pack
can reuse only the common material.

## Scenario

```json
{
  "id": "IRA-S-001", "acs": ["..."], "title": "...", "difficulty": 3,
  "situation": "...",
  "decision_points": [{ "prompt": "...", "strong_response": "...", "red_flags": ["..."] }],
  "debrief": "...",
  "sources": [{ "ref": "..." }]
}
```

## Oral flow (progressive simulated oral)

```json
{
  "id": "IRA-F-01", "acs": ["..."], "title": "...",
  "opening": "Examiner sets the situation.",
  "stages": [{ "level": 1, "prompt": "...", "expected": "...", "if_weak": "probe down", "if_strong": "probe up" }],
  "sources": [{ "ref": "..." }]
}
```

## Quick reference

```json
{ "id": "IRA-R-01", "acs": ["..."], "title": "...",
  "rows": [{ "item": "...", "detail": "...", "source": "AIM 5-3-8" }],
  "sources": [{ "ref": "..." }] }
```

## Binder section

```json
{ "id": "IRA-B-01", "acs": ["..."], "title": "...", "part": "Applicant",
  "items": [{ "id": "medical", "label": "...", "tip": "..." }],
  "sources": [{ "ref": "..." }] }
```

`part` is one of `Applicant`, `Aircraft`, `Flight`, `Oral`, `Final Readiness`.

## Readiness criterion

```json
{ "id": "IRA-C-I", "acs": ["..."], "area": "I", "title": "...",
  "ready_when": ["Observable behavior"], "not_ready_signs": ["..."],
  "sources": [{ "ref": "..." }] }
```

## Study recommendation

```json
{ "id": "IRA-T-I", "acs": ["..."], "area": "I", "title": "...",
  "read": ["FAA-H-8083-28B ch. 13"], "practice": ["Concrete exercise"],
  "sources": [{ "ref": "..." }] }
```

## Editorial rules

- Original wording. Do not paste FAA text beyond a short defined phrase.
- Do not invent examiner anecdotes, pass rates, statistics, or endorsements. `dpe_evaluating`
  states what the ACS element asks an evaluator to assess, not what "examiners always do".
- Say plainly whether something is a regulation, a recommendation, or aircraft-specific.
- Test understanding and decisions, not trivia.
