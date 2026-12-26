# Workstream B — v0.3 Curriculum Source-Reconciliation Checklist

**Instructor Review Draft — internal checklist only**
**Do not use as a student syllabus, flight release, or regulatory substitute.**

## Stop conditions

- [ ] Obtain the authoritative Private Pilot Curriculum v0.3 baseline and record its exact filename, version, owner, and commit/document identifier.
- [ ] Obtain the current Ground School Framework, Master Instructor Guide, Module 1–3 production packages, PowerPoint system, and workbook system as editable source artifacts.
- [ ] Confirm the source set is the continuation baseline, not a replacement curriculum or a marketing/publication draft.
- [ ] Confirm Sporty’s remains the primary self-study path and Apex ground instruction remains supplemental, then document the approved handoff between them.
- [ ] Confirm March 2027 remains the planned launch month; record no exact day unless an authoritative owner-approved date exists.

## Baseline inventory

- [ ] Preserve existing lesson numbering exactly.
- [ ] Inventory all flight lessons by existing identifier and stage.
- [ ] Inventory all ground lessons/modules by existing identifier and stage.
- [ ] Capture current objectives verbatim before proposing changes.
- [ ] Capture current estimated flight duration and ground duration values verbatim.
- [ ] Capture current stage totals and identify whether totals are planned, minimum, target, or historical.
- [ ] Capture current progression criteria, remediation rules, and instructor sign-off points.
- [ ] Capture current student progression tracking fields, statuses, and completion semantics.
- [ ] Record all instructor-only materials and preserve draft labels.

## Focused refinement gates

### Lesson objectives

- [ ] Propose only objective-level edits supported by the v0.3 baseline, instructor direction, or an authoritative FAA source.
- [ ] Keep objective wording measurable and compatible with the existing lesson architecture.
- [ ] Map changed objectives to the applicable ACS task/element without inferring coverage from a module title.
- [ ] Mark every proposed objective change as `Instructor Review Draft` until approved.

### Flight durations and stage totals

- [ ] Reconcile each estimated flight duration to the existing lesson purpose and progression gate.
- [ ] Recalculate stage totals from the authoritative lesson table; do not estimate missing values.
- [ ] Preserve the distinction between planned hours, minimum regulatory hours, and expected completion hours.
- [ ] Document any arithmetic mismatch and its source before changing a total.

### Ground durations

- [ ] Reconcile the framework’s 2-hour class recommendation with its per-segment agenda before changing either.
- [ ] Assign any flex/setup/transition time explicitly if the v0.3 source defines it.
- [ ] Keep Sporty’s self-study work outside Apex live-ground duration totals unless the baseline explicitly combines them.

### Progression criteria

- [ ] Define stage-release criteria only from the existing v0.3 model and instructor-approved standards.
- [ ] Separate knowledge completion, flight proficiency, risk-management judgment, and instructor sign-off.
- [ ] Define remediation/repeat handling without changing lesson numbering.
- [ ] Avoid promising checkride readiness from a single quiz, attendance record, or portal status.

### Instructor usability

- [ ] Keep existing Apex branding and document conventions.
- [ ] Add instructor-only cues only where the Master Instructor Guide or existing package format supports them.
- [ ] Keep student-facing documents free of internal answer keys and instructor notes.
- [ ] Preserve source citations and aircraft-specific cautions.

### Student progression tracking

- [ ] Match every new status to an existing portal or record field where possible.
- [ ] Do not create a new status vocabulary if an existing one can express the same state.
- [ ] Record objective completion, instructor assessment, remediation, and stage sign-off separately.
- [ ] Verify that students can distinguish self-study completion, Apex ground completion, flight completion, and instructor approval.

## FAA/ACS alignment gate

- [ ] Use the FAA Private Pilot for Airplane Category ACS FAA-S-ACS-6C from the FAA ACS index as the current reference.
- [ ] Record exact ACS task and element identifiers for every changed objective.
- [ ] Verify knowledge, risk-management, and skill coverage separately.
- [ ] Flag any content that is aircraft-specific, school-specific, recommended practice, or regulatory rather than blending categories.
- [ ] Recheck current FAA source before approval if the launch window changes or the FAA publishes a superseding standard.

## Approval and validation

- [ ] Run repository tests relevant to any portal/tracking change.
- [ ] Validate all changed Markdown and structured curriculum data for numbering, cross-references, and totals.
- [ ] Review the diff against the v0.3 baseline with an instructor.
- [ ] Obtain explicit instructor approval before publication or production use.
- [ ] Record exact files, commit SHA, source references, validation output, unresolved issues, and next milestone.
