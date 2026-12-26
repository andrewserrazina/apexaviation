# Workstream B — Private Pilot Curriculum v0.3 Gap Report

**Status:** Instructor Review Draft — internal only; not publication-ready
**Campaign context:** Apex Aviation continuation campaign, Dec 26, 2026
**Planned launch window:** March 2027 (month only; no day assigned)
**Scope:** Continue the existing Private Pilot Curriculum v0.3. Do not replace it or promote this report as a curriculum revision.

## Executive finding

The repository contains an Apex Advantage ground-school framework and a structured 20-module portal representation, but it does **not** contain the named v0.3 source package set required for a safe focused refinement: `Ground School Framework`, `Master Instructor Guide`, production packages for Modules 1–3, a PowerPoint system, or a workbook system as editable production artifacts. The only locally accessible slide/workbook material is the standards section embedded in `PrivateCurriculum.md`.

Because the authoritative v0.3 curriculum materials are not locally accessible, no lesson objectives, flight durations, stage totals, progression gates, or student-tracking rules were rewritten. This is intentional: changing those values without the authoritative baseline would risk inventing curriculum architecture or regulatory content.

## Repository and remote inspection

- Local repository inspected: `C:/Users/andre/apexaviation`.
- Baseline used for this isolated worktree: `origin/main` at `22fac0e` (`feat(membership): enforce MEM-015 premium entitlements`).
- Relevant remote branch located: `origin/private-pilot-syllabus-2026-11` at `ca69c91`; it contains the same `PrivateCurriculum.md` family and the portal syllabus implementation, not the requested v0.3 production package set.
- Exact-name and content searches across the repository and available remote refs did not locate the named `Ground School Framework`, `Master Instructor Guide`, Module 1–3 production packages, or editable PowerPoint/workbook source systems.

## Completed work verified in the accessible baseline

### Ground-school framework (`PrivateCurriculum.md`)

- 20 numbered modules across 7 phases are present.
- Each module has an existing purpose, learning objectives, core knowledge areas, scenario workshop, Checkride Corner, Apex Challenge, and simulator-integration field where applicable.
- A standard ground-class structure is present: a recommended 2-hour session and a six-part agenda.
- Slide-master standards are present: Apex branding, typography, slide types, accessibility, layout, source/reference treatment, and visual consistency rules.
- A reusable student workbook template is present: module cover, objectives, guided notes, glossary, scenario worksheet, Checkride Corner notes, knowledge checks, reflection, Apex Challenge, and resources.
- The file explicitly treats each module as implementation input for lesson plans, slides, workbooks, and quizzes.

### Portal representation

- `portal/src/data/privatePilotCurriculum.js` represents the 20 modules as schedulable `PPL-M01` through `PPL-M20` lessons.
- Existing comments state that the portal uses one module as one schedulable ground lesson and that it should remain aligned with `PrivateCurriculum.md`.

### Existing ACS-ground-school work

- `GROUND_SCHOOL_ACS_MAPPING_GAP_REPORT.md` documents 454 mapped Ground School content rows, 12 newly mapped modules, and 7 intentionally unmapped modules in that specific mapping work.
- `docs/checkride-prep/INSTRUCTOR_REVIEW_WORKFLOW.md` requires all aviation content to remain a draft until instructor approval and describes the review/publish separation for checkride-prep questions.
- These artifacts are useful evidence of existing review discipline, but they are not a substitute for the missing v0.3 curriculum package or a verified v0.3-to-ACS crosswalk.

## Completed vs. unfinished acceptance areas

| Area requested for Workstream B | Completed in accessible materials | Unfinished / not safe to change without v0.3 source |
|---|---|---|
| Lesson objectives | Existing objectives for the 20 ground modules | No authoritative v0.3 objective baseline or instructor-approved revision set |
| Existing lesson numbering | Ground modules are numbered 1–20 and portal IDs are `PPL-M01`–`PPL-M20` | Requested flight-lesson numbering and its relationship to v0.3 are not present |
| Estimated flight durations | None found in the accessible curriculum artifacts | Per-lesson flight estimates and assumptions are missing |
| Stage totals | None found | Stage-by-stage flight/ground totals are missing; no totals were invented |
| Ground lesson durations | Framework recommends a 2-hour session and supplies a 110-minute segment agenda | No v0.3 duration table, remaining 10-minute allocation rule, or instructor-approved per-module duration table |
| Progression criteria | Framework includes objectives and self-rating concepts in the workbook standard | No authoritative stage-release gates, minimum performance rules, remediation rules, or instructor sign-off model |
| Instructor usability | Slide/workbook standards and an instructor-review workflow exist | No Master Instructor Guide or Module 1–3 production packages to refine |
| Student progression tracking | Portal has ground-school catalog/module UI and objective/evidence-related components in the repository | No v0.3 student progression schema, flight-log fields, stage dashboard specification, or authoritative completion semantics |
| Sporty’s primary self-study / Apex supplemental ground | Sporty’s is not represented in the accessible curriculum source; the framework describes live Apex-led ground school | No approved v0.3 integration map assigning Sporty’s self-study, Apex supplements, and instructor evidence |
| FAA/ACS alignment | FAA current source is identifiable; repository has older/partial ACS-related content and mapping artifacts | No verified v0.3 crosswalk to current Private Pilot Airplane ACS (FAA-S-ACS-6C) was found |

## Important internal consistency note

`PrivateCurriculum.md` labels the ground-school class as 2 hours, but its listed agenda segments total 110 minutes (10 + 40 + 25 + 20 + 10 + 5). This is recorded as a reconciliation item, not corrected here, because the missing v0.3 package may define the remaining time as setup, breaks, transition, or module-specific flex time.

## Source references verified for follow-up

### Repository sources

- `PrivateCurriculum.md` — accessible baseline ground-school framework, modules 1–20, class structure, slide standards, workbook standards.
- `portal/src/data/privatePilotCurriculum.js` — structured portal representation of the 20 ground modules.
- `GROUND_SCHOOL_ACS_MAPPING_GAP_REPORT.md` — existing content-to-ACS mapping scope and intentional gaps.
- `docs/checkride-prep/INSTRUCTOR_REVIEW_WORKFLOW.md` — instructor-review and draft/publish controls.

### External authoritative references

- FAA Airman Certification Standards index: <https://faa.gov/training_testing/testing/acs>
- FAA Private Pilot for Airplane Category ACS, FAA-S-ACS-6C: <https://faa.gov/training_testing/testing/acs/private_airplane_acs_6.pdf>
- FAA ACS Companion Guide for Pilots, FAA-G-ACS-2: <https://faa.gov/training_testing/testing/acs/acs_companion_guide_pilots.pdf>
- Sporty’s Private Pilot course landing page: <https://www.sportys.com/learn-to-fly-course-private-pilot-test-prep-online-app-and-tv.html>
- Sporty’s course preview: <https://courses.sportys.com/training/portal/course/PRIVATE/welcome>

The FAA ACS page identifies FAA-S-ACS-6C as the Private Pilot for Airplane Category standard and lists its effective date. Any v0.3 alignment pass must use the exact current FAA document and preserve task/elements rather than infer alignment from module titles.

## Safe conclusion

No substantive curriculum-file refinement was made. The available baseline is sufficient to create an internal review gate and a source-reconciliation checklist, but insufficient to safely revise v0.3 lesson objectives, flight estimates, stage totals, progression criteria, or student tracking. The next milestone is source recovery and instructor-baseline confirmation, followed by a narrow, cited v0.3 diff.

## Change control

- No publication, external communication, production change, merge, or spending performed.
- No external curriculum values were fabricated.
- This document is an internal gap report and remains an **Instructor Review Draft**.
