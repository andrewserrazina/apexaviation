# Systems Lab v0.2: instructor review checklist

**Nothing here is approved.** Every box is unticked; Claude has not recorded and must not record any approval.
Review on a preview host (a `*.pages.dev` deploy of this branch, or `localhost`) so DRAFT modes are visible.

Model-level checklists live in APOS: `docs/reviews/PITOT_STATIC_V1_1_TECHNICAL_REVIEW.md` (unsigned) and
`docs/reviews/O360_ENGINE_V0_2_SOURCE_REGISTER_AND_REVIEW_CHECKLIST.md` (new, unsigned).

## Lab 001 Pitot-Static — Diagnose (DRAFT, `content/pitot-static-diagnose.json` 0.2.0)

For each scenario: observations match what the instruments show; the "best" answer is the one you would want;
"plausible" answers deserve partial credit; feedback text is correct; debrief, safety note and sources are right.

- [ ] ps-dx-01 Airspeed unwinds in level cruise (pitot blocked, drain open)
- [ ] ps-dx-02 Airspeed climbs with the airplane (trapped pitot, 700 fpm climb)
- [ ] ps-dx-03 Slowing down, airspeed does not move (trapped pitot, level deceleration 95→75 kt)
- [ ] ps-dx-04 Altimeter freezes in a descent (static blocked; ASI reads high)
- [ ] ps-dx-05 Three instruments disagree (static blocked; small climb; ASI low)
- [ ] ps-dx-06 Alternate static source (described, not simulated; no aircraft values; POH referenced)
- [ ] Safety framing ("fly pitch and power") is appropriate for private-pilot students
- [ ] ACS task tags PA.I.G / PA.IX.C appropriate

## Lab 002 Inside the Engine (CANDIDATE)

- [ ] Engine model checklist in APOS (rotation, numbering, firing order, timing, educational valve events)
- [ ] Component panel text (`content/o360-four-stroke-components.json`, DRAFT): 8 parts
- [ ] Diagnose o3-dx-01 … o3-dx-04 (DRAFT; 03 and 04 described, not simulated)
- [ ] Reference R7 (AMT Powerplant handbook) edition and section confirmed or replaced
- [ ] SL-001 Diagnose v1 draft (o3-dx-05 preignition, o3-dx-06 detonation, o3-dx-07 spark plug fouling, conceptual illustrations): checklist in `SL001_ENGINE_DIAGNOSE_V1.md` section 7

## Cross-cutting

- [ ] Self-check wording: results are not ACS evidence and do not change readiness
- [ ] Hub "In development" wording promises no dates
- [ ] Mobile reading on your own phone (emulation is not a substitute)

## Sign-off (reviewer completes)

| Item | Reviewer | Date | Result / notes |
|---|---|---|---|
| Pitot Diagnose content | | | |
| Engine model + content | | | |
| Promote modes to `released` (owner) | | | |
