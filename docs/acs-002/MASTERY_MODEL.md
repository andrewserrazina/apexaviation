# ACS-002 Mastery Model

Source: `portal/src/lib/acs/mastery.js`. Keep this document in sync with `RULES` and `elementMastery`.

A mastery status describes the evidence on record for one ACS element. It does **not** predict a checkride result.

## Evidence channels

There are four channels. They are stored and shown separately and are never merged into a single score.

| Channel | Source | Notes |
|---|---|---|
| Self-reported | Item self-ratings, bookmarks, knowledge-test deficiency entries | Never moves an element past "Studying" by itself |
| Knowledge | Self-graded attempts on `questions` and `oral_flows` | Graded by the student against the model answer |
| Scenario | Self-graded attempts on `scenarios` | Required for Risk (R) elements that have a mapped scenario |
| Instructor | `acs_instructor_assessments` (staff insert only, append-only) | The only way an element becomes "proficient" |

## Rules (`RULES`)

- `recencyDays` = 45
- `recentAttemptsPerItem` = 3 (only the latest 3 attempts per item count)
- `minAttempts` = 2
- `minDistinctItems` = 2 (capped at the number of linked practice items, minimum 1)
- `demonstratedAccuracy` = 0.80
- `needsReviewAccuracy` = 0.60
- Outcome scores: correct 1, partial 0.5, incorrect 0

## Status order (first match wins)

1. The latest instructor assessment is `proficient` → **Instructor assessed proficient**.
2. No graded attempts:
   - instructor `not_yet` or an open deficiency → **Needs review**;
   - any rating, bookmark or deficiency → **Studying**;
   - otherwise → **Not started**.
3. Instructor `not_yet`, the same item missed on its last two attempts, or recent accuracy below 60% → **Needs review**.
4. An open deficiency with no correct attempt since it was added → **Needs review**.
5. Enough accurate attempts, but last practiced more than 45 days ago → **Needs review**.
6. Not enough attempts, accuracy below 80%, or an R element with a mapped scenario but no correct scenario attempt → **Practicing**.
7. A Skill (S) element that reaches this point → **Instructor assessment required**. Practice never marks a flight maneuver proficient.
8. Otherwise → **Knowledge demonstrated**.

Each status carries human-readable `reasons` that the UI shows next to the badge.
