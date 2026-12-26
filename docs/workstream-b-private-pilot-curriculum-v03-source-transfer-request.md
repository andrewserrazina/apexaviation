# Workstream B Phase 2 — Private Pilot Curriculum v0.3 Source Transfer Request

**Status:** Blocked pending authoritative source transfer — internal request only  
**Campaign:** APEX Continuation Campaign Phase 2, Dec 26, 2026  
**Planned launch month:** March 2027 (month only; no day assigned)  
**Membership scope:** No membership changes; do not duplicate `APEX-MEM-020`

## Transfer decision

The authoritative Private Pilot Curriculum v0.3 materials are not accessible in this child-agent environment. The owner reports that the source materials exist in the ChatGPT project, but project attachments are not exposed here. No v0.3 curriculum draft, duration matrix, stage totals, progression gates, Sporty’s handoff, or ACS K/R/S crosswalk is created by this change.

This is a source-transfer request, not a substitute curriculum. Existing lesson text, durations, regulatory claims, ACS mappings, and approval states must remain unchanged until the authoritative baseline is received and instructor-reviewed.

## Exact source set required

Please transfer the following editable files or an archive containing them. Preserve the filenames, version labels, and internal links; do not rename files during export.

1. **Authoritative Private Pilot Curriculum v0.3 package** — exact owner filename, version/date, and document identifier required.
2. **Ground School Framework** — the v0.3 continuation baseline, not a replacement or marketing draft.
3. **Master Instructor Guide** — instructor-only delivery, progression, assessment, remediation, and sign-off rules.
4. **Production package for Module 1** — editable source, including its existing lesson number and branding.
5. **Production package for Module 2** — editable source, including its existing lesson number and branding.
6. **Production package for Module 3** — editable source, including its existing lesson number and branding.
7. **PowerPoint system** — editable slide master/theme and any source/reference rules used by v0.3.
8. **Workbook system** — editable student workbook template and instructor/student separation rules.
9. **Any flight-lesson table or stage plan** referenced by v0.3 — required to recover flight numbering, durations, stage totals, and completion criteria.
10. **Any Sporty’s/Apex handoff specification** — required to preserve Sporty’s as primary self-study and Apex as supplemental ground.
11. **Any approved v0.3 ACS crosswalk** — include the exact ACS edition and task/element identifiers; do not provide title-only mappings.

If a listed item does not exist, transfer a written owner decision stating `not applicable` or `not created`; do not silently omit it.

## Required transfer manifest

Include a manifest with one row per source artifact:

| Field | Required value |
|---|---|
| `filename` | Exact transferred filename, including extension |
| `version` | Exact version label as shown in the source |
| `owner` | Accountable owner or approving role |
| `source_date` | Source date, if present; otherwise `not stated` |
| `document_id` | Project/document identifier, if present |
| `sha256` | SHA-256 of the transferred file |
| `editable` | `yes` or `no` |
| `authority` | `authoritative baseline`, `supporting reference`, or `owner decision` |
| `approval_state` | Exact source label; do not infer approval |
| `notes` | Known exclusions, supersessions, or dependencies |

Transfer the files and manifest through an accessible repository path, upload, or link that this workstream can read. A statement that files exist in the project without the files or readable export is insufficient to unblock the work.

## Acceptance checks after transfer

The receiving workstream will first verify the manifest and hashes, then inventory the baseline without editing it. Only after that inventory will it prepare an **Instructor Review Draft** that:

- preserves the existing 20-module structure and existing lesson numbering;
- preserves Apex branding and the source package’s naming conventions;
- labels every non-source change `Proposed — Instructor Review`, and preserves source-approved labels verbatim;
- keeps Sporty’s as the primary self-study path and Apex supplemental ground only if the transferred baseline confirms that handoff;
- derives, rather than invents, a flight/ground duration matrix and stage totals;
- records progression and completion criteria separately for self-study, ground, flight, remediation, and instructor sign-off;
- maps FAA ACS knowledge, risk-management, and skill coverage using exact task/element identifiers from the transferred ACS source;
- includes a focused instructor review packet limited to changed items, open source questions, and approval decisions.

## Required duration reconciliation

The accessible baseline contains two different ground-duration signals: a **2-hour class recommendation** and a listed **110-minute agenda** (`10 + 40 + 25 + 20 + 10 + 5`). This is unresolved. The remaining 10 minutes must not be assigned to setup, break, transition, flex, assessment, or any other purpose unless the authoritative v0.3 source explicitly does so. The eventual draft must show the source values, arithmetic, owner decision, and proposed-vs-approved status.

## Verified artifacts currently available

These files are accessible and may be used only as supporting evidence, not as the missing v0.3 source package:

- `PrivateCurriculum.md` — Apex Advantage ground-school framework with 20 numbered modules, class-structure recommendation, slide standards, and workbook standards.
- `portal/src/data/privatePilotCurriculum.js` — structured `PPL-M01` through `PPL-M20` portal representation.
- `GROUND_SCHOOL_ACS_MAPPING_GAP_REPORT.md` — existing mapping-gap evidence; not a verified v0.3 crosswalk.
- `docs/checkride-prep/INSTRUCTOR_REVIEW_WORKFLOW.md` — draft/review/publish controls.
- `docs/workstream-b-private-pilot-curriculum-gap-report.md` — prior source-access and acceptance-gap record.
- `docs/workstream-b-private-pilot-curriculum-review-checklist.md` — prior source-reconciliation checklist.

## Explicitly unavailable in this environment

The following requested v0.3 source materials were not found in the accessible repository or remote refs inspected for this workstream:

- the authoritative Private Pilot Curriculum v0.3 package;
- the v0.3 Ground School Framework source package (the accessible `PrivateCurriculum.md` is supporting baseline material only);
- the Master Instructor Guide;
- editable production packages for Modules 1–3;
- the v0.3 PowerPoint system;
- the v0.3 workbook system;
- the authoritative flight/stage table and progression model;
- the authoritative Sporty’s/Apex handoff map;
- the approved v0.3 ACS K/R/S crosswalk.

## Unresolved until transfer

- flight lesson identifiers, durations, and stage totals;
- ground duration table and 2-hour versus 110-minute resolution;
- stage progression, remediation, and completion/sign-off criteria;
- Sporty’s self-study completion evidence and Apex supplemental-ground handoff;
- exact ACS edition and task/element crosswalk;
- instructor approval status for every proposed or existing item;
- focused instructor review packet content based on the actual v0.3 delta.

**Next milestone:** receive and hash the complete source manifest, confirm the continuation baseline with the owner/instructor, then produce a narrow v0.3 Instructor Review Draft and focused review packet. No curriculum publication or production promotion is authorized by this request.
