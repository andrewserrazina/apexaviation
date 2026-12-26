# Workstream E — Instructor Recruitment & Onboarding Readiness

**As-of:** 2026-12-26
**Scope:** internal, read-only inventory plus a focused pre-offer/onboarding checklist
**Planned launch month:** March 2027 (no exact date asserted)
**Candidate privacy:** this artifact contains no candidate contact details, application answers, or qualification claims. Candidate records remain in their source system.

## Status

**NO-GO for staffing or instructor activation.** The planned initial instructor slate is two people, identified in the work order as Will and Maggie, but hiring is not finalized. Their individual status, interview evidence, qualifications, compensation acceptance, and onboarding completion are not verified in this repository and are intentionally not restated here.

This document does not contact candidates, issue offers, change compensation, create portal accounts, alter production data, or publish a recruiting decision.

## Inventory of current records and artifacts

| Area | Verified artifact | Current evidence | Gap / disposition |
|---|---|---|---|
| Candidate applications | `site/jobs.html` (`cfiApplicationForm`) | Public CFI/CFII application exists and posts through the existing Formspree endpoint. It asks for applicant identity/contact data, qualifications, CFII status, flight/dual-given/PA-28 hours, approximate student counts, availability, and comments. It explicitly tells applicants not to include student personal information. | No repository-backed candidate ledger, interview record, evaluation rubric, decision history, or offer record was found. Keep those records in the approved private source system; do not duplicate them here. |
| Recruitment campaign | `site/jobs.html`; merged PR #368 (`claude/rec01-taylor-flight-instructor-recruitment`) | Taylor Municipal Airport (T74) is presented as planned for March 2027; the page labels compensation and arrangements as planned/competitive rather than setting a new rate. | Public recruiting copy is not evidence of a hire, accepted terms, or launch readiness. |
| Instructor portal onboarding | `portal/src/pages/Instructors.jsx`; `portal/supabase/functions/create-instructor-account/index.ts` | Existing admin-only flow lists instructor profiles, creates an account through the server-side Edge Function, promotes the new profile to `role='instructor'`, and stores certificates/bio. Auth/session handling is preserved server-side. | This is account provisioning, not candidate onboarding. There is no candidate-to-hire approval gate, qualification evidence checklist, interview record link, acceptance record, orientation checklist, or activation status. Do not use it for unapproved candidates. |
| Portal authentication/privacy | `portal/src/pages/Instructors.jsx`; `create-instructor-account` | Caller must have a valid session and `profiles.role='admin'`; the function uses the service role only inside the server boundary. Existing role-gated portal navigation remains the access boundary. | A future onboarding feature must reuse these boundaries and minimize displayed candidate data. No auth or RLS change is justified by this inventory. |
| Qualification policy | `site/jobs.html` required/preferred qualification sections | The public listing requires a Commercial Pilot or ATP certificate with ASEL privileges, a CFI certificate with applicable recent experience, ability to satisfy applicable FAA medical and aircraft-insurance requirements, communication/professionalism, safety commitment, reliable commute to T74, and U.S. work authorization. It prefers CFII, existing active students, PA-28 experience, Central Texas familiarity, and structured-curriculum experience. | Public copy is not a verification record. A private checklist needs evidence source/date and reviewer, without copying sensitive documents into the repository. |
| Compensation policy | `docs/pay01/PAY01-A_ARCHITECTURE_DISCOVERY.md`; `docs/pay01/PAY01-R2_FINAL_DELIVERABLES.md`; PAY01 migrations | PAY01 separates customer billing rates from instructor compensation rates and provides a compensation accrual ledger/UI as a prepared, not-production-ready capability. It explicitly does not build actual instructor payouts. | No compensation amount or new incentive is introduced here. Existing approved compensation and student-transfer incentive terms must be read from the authoritative owner-approved record before any offer or configuration. |
| Training standards | `PrivateCurriculum.md`; `docs/checkride-prep/INSTRUCTOR_REVIEW_WORKFLOW.md`; `docs/systems-lab-v0.2/INSTRUCTOR_REVIEW_CHECKLIST.md` | Curriculum and review artifacts define instructor-led delivery and review/approval concepts. Checkride content remains draft/review-gated where its docs say so. | There is no single instructor orientation packet tying the launch role to approved curriculum, safety, records, escalation, and review standards. The checklist below is intentionally a gate, not an approval. |
| Launch readiness | `docs/APEX_MKT_CENTRAL_TEXAS_CONVERSION_SPRINT.md`; `LAUNCH_READINESS_REPORT.md`; `docs/pay01/PAY01-R2_FINAL_DELIVERABLES.md` | March 2027 is a planning target; airport, aircraft, insurance, final rates, operating readiness, and several production gates remain pending. PAY01 is not production-ready. | Staffing cannot be marked verified or launch-ready from these artifacts. Candidate readiness must be reconciled with the broader launch gate after owner decisions. |

## Incomplete implementation and documentation

1. **No internal candidate workflow is represented in the repository.** The public form is an intake surface only; it does not provide a private, auditable path from application to interview, decision, offer, acceptance, and onboarding.
2. **The existing portal can provision an instructor account too early.** The admin-only account creator has no explicit pre-activation checklist or status gate proving that hiring and qualification review are complete.
3. **Qualification verification is not linked to the portal profile.** Certificates and bio are free-text profile fields, not evidence-backed qualification records.
4. **Training-standard handoff is fragmented.** Curriculum, checkride review, and systems-lab review artifacts exist separately; no launch-specific instructor orientation checklist identifies which materials are approved, draft, or out of scope.
5. **Compensation and incentive source-of-truth is not identified in this repository.** Existing PAY01 code/docs distinguish billing and compensation, but this workstream does not confirm the approved amount or student-transfer incentive terms. No value is inferred or changed.
6. **Launch dependencies remain open.** The March 2027 plan does not verify airport/aircraft/insurance/operating gates or instructor staffing, and the existing launch reports contain no verified Will/Maggie hiring state.

## Focused internal checklist

Use this checklist in the approved private workstream record. Record only a candidate reference, status, evidence link, reviewer, and date; do not paste contact details, student names, logbook pages, medical information, or résumé contents into this repository.

### A. Candidate decision gate — before any portal account or offer

- [ ] Candidate reference is recorded in the approved private source, not this repository.
- [ ] Application and interview records are present and access-controlled.
- [ ] Required certificate/eligibility evidence is reviewed by the designated qualified reviewer; record evidence location and review date only.
- [ ] Preferred qualifications are marked **verified**, **not verified**, or **not applicable**; never infer them from an application claim.
- [ ] Availability is recorded as planned/confirmed only when supported by the candidate's private record; March 2027 remains a planning month.
- [ ] Owner decision is recorded literally as evaluation-pending, advancing, not advancing, or hired/accepted. No silence is treated as acceptance.
- [ ] Approved compensation and student-transfer incentive terms are copied only from the authoritative owner-approved policy; no new term is proposed here.
- [ ] Offer/compensation approval is complete before any account provisioning.

### B. Account provisioning gate — after hiring approval only

- [ ] Admin confirms the approved hire decision and private evidence link.
- [ ] Admin uses the existing `create-instructor-account` flow; no direct client-side auth workaround is introduced.
- [ ] Portal account is created only for the approved instructor; no account is created for an evaluation-pending candidate.
- [ ] `role='instructor'` and profile fields are checked after creation without copying private candidate records into public-facing fields.
- [ ] Temporary credential handling follows the existing approved authentication process; credentials are not written to this repository or checklist.
- [ ] Existing portal authentication, RLS, and role-gated routes remain unchanged.

### C. Orientation and launch-readiness gate — before assigning instruction

- [ ] Instructor receives the approved training-standard packet and can identify which content is approved, draft, or unavailable for student use.
- [ ] Safety, aircraft/dispatch, records, scheduling, escalation, and student-privacy procedures are reviewed.
- [ ] Instructor profile has only the minimum operational fields needed by the portal.
- [ ] Compensation configuration, if separately authorized, uses the approved source terms and does not repurpose customer-facing billing rates.
- [ ] Student-transfer incentive handling, if applicable, uses the approved existing terms; no new incentive is created or widened.
- [ ] Owner signs off on activation against the launch gate; account existence alone is not activation evidence.

## Verification performed

- Read-only repository inventory from `origin/main` at starting SHA `22fac0e5a6f602a5b44f51dc173c7fb68a1fe7be`.
- Checked the merged recruitment implementation PR #368 and its changed surface (`site/jobs.html`, `site/script.js`, `site/sitemap.xml`).
- Read the current instructor account UI/function, PAY01 compensation documentation, curriculum/review artifacts, and March 2027 launch-readiness documentation.
- Searched the repository for candidate, interview, recruitment, onboarding, qualification, compensation, transfer-incentive, and launch-readiness records.
- No candidate PII was copied into this artifact. No external system, candidate, production record, portal account, compensation setting, offer, or deployment was changed.

## Next controlled step

The owner or designated hiring reviewer should reconcile the private application/interview records for the two planned candidates against the checklist, record the decision and evidence in the approved private source, and separately authorize any portal account provisioning. Until that readback and authorization occur, staffing remains **planned, not verified**, and launch remains **NO-GO for instructor activation**.
