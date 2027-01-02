# AO-OPS-003 — Digital Operational Records Foundation
## Implementation Review Report

**Status: READY FOR OWNER REVIEW WITH CONDITIONS** (see Section 11)

Branch: `claude/apex-member-portal-w3yoej` · Repository: `andrewserrazina/apexaviation` · Application directory: `portal/`
Supabase project (not modified): ApexAdvantage (`wqzfhcjsfzwrimvsudxy`)
Inputs: AO-OPS-001 Revision B (discovery), AO-OPS-002 Implementation Readiness Report
Scope: AO-OPS-003 PR1 — foundation only. No individual form is digitized in this PR.

---

## 1. Executive Summary

This PR implements the secure, versioned, auditable foundation for Apex's digital
controlled-records initiative, as PR1 of a multi-PR plan. It does **not** digitize any of the
ten named forms (PSE-001, CHK-001, OPS-001, INS-001, SQK-001, SOL-001, DSP-001, PSK-001,
PSK-002, ARA-001) and does **not** touch production in any way.

Four new migration files (`v190`–`v193`, none applied to production) add:

- A server-enforced **company owner** authorization primitive (Decision C) that cannot be
  self-assigned, is independent of `profiles.role`, and currently has **zero rows** — no
  owner privileges have been bootstrapped anywhere, including production.
- A genuine **append-only audit log** (`audit_events`) and a `record_audit_event()` function
  that pins the actor to `auth.uid()` server-side — never a caller-supplied value.
- A **controlled-documents / form-definitions / form-submissions / policy-approval / evidence
  metadata** schema (Decision C / Section 5) with owner-only, append-only-approval activation,
  immutable finalized submissions, and no document seeded as active.
- An explicit, constrained **link between `dispatch_releases` (preflight checklist evidence)
  and `flight_dispatches` (the authoritative dispatch record)** (Decision B), fully backward
  compatible with every existing call site.
- A **separately reviewable, unapplied** N3939K data-quality remediation script (Decision A)
  that corrects one aircraft's status without implementing any part of the OPS-001 acceptance
  workflow itself.

A new isolated test file
(`portal/test/opsOps003DigitalRecords.pglite.test.js`, 63 tests) exercises all five of Section
10's required categories against a real embedded Postgres engine (`@electric-sql/pglite`),
running the actual migration SQL read from disk — not a JS reimplementation of it. The full
existing test suite (`79` files / `2086` tests) and `oxlint` were also re-run to confirm no
regression. **All actual results are reported in Section 9 — nothing here is a claimed or
assumed result.**

Pre-test code review and the test run itself found and fixed **three real defects** before any
of this reached an owner's eyes, the most serious of which (Finding S-1, Section 8) would have
broken every existing production dispatch call the moment `v192` was applied. All three are
documented in Section 8 as part of this report's own deliverable, not hidden.

Production, the Supabase project, and Google Drive controlled documents were **not** modified
at any point during this task. See Section 10 for the explicit confirmation.

---

## 2. Owner Decisions Implemented

### Decision A — Aircraft N3939K (unapplied remediation, read-only verification only)

- Confirmed read-only against production (2026-12-20): `aircraft.id =
  01fc7326-80b2-481a-bed4-710a2381307a`, `tail_number = N3939K`, `status = 'available'`,
  `grounded_until = null`, `grounded_reason = null`, created 2026-11-09.
- `v193` prepares a self-guarded, idempotence-checked correction (status →
  `'unavailable'`, with a `grounded_reason` explaining why) that:
  - **Has not been run against production** at any point in this task.
  - Preserves the row (`UPDATE`, never delete+recreate) and its full history.
  - Refuses to run with its placeholder authorizing-operator UUID still in place, and refuses
    to run a second time or against a row some other change has already altered (it checks
    `status = 'available'` before proceeding and aborts otherwise).
  - Writes one `aircraft_status_event` row and one `audit_events` row documenting the
    correction, explicitly stating that the correction is **not** itself an OPS-001 acceptance
    decision.
  - Does **not** implement, invent, or activate any OPS-001 acceptance criteria — that remains
    PR3 scope per Section 7.

### Decision B — Linked Dispatch Architecture

- `dispatch_releases` (preflight checklist/release-gate evidence) and `flight_dispatches`
  (authoritative dispatch/return record + PAY01 billing integration) are both **retained**,
  with no third dispatch authority introduced.
- `v192` gives `dispatch_releases` a real `status` (`completed` / `voided`) lifecycle, a
  `void_dispatch_release()` function, and a nullable `flight_dispatch_id` — set **only** by
  `create_flight_dispatch()` when it is called with a new, optional
  `p_dispatch_release_id` argument.
- A completed-but-unlinked checklist is never treated as proof a flight was dispatched —
  `flight_dispatches` remains the sole authoritative record, exactly as the ticket requires.
- See Section 5 for the full state-transition diagram and the cardinality/lifecycle
  investigation that drove these choices.

### Decision C — Company Owner Identity

- Read-only verification (unchanged from AO-OPS-002/this task's investigation phase):
  `aserrazina101@gmail.com` → `auth.users.id = 2b1a2051-fddb-4ae3-92bc-afb57c7ea69a`, active,
  `profiles.role = 'admin'`.
- `v190` introduces `company_owner_grants` (stable `user_id uuid` referencing `auth.users`,
  `granted_by`, `granted_at`, `revoked_by`, `revoked_at`, `notes`) and `is_owner(p_uid uuid)` /
  `is_owner()` — **completely independent of `profiles.role`**, so an admin is never
  automatically an owner.
- **No row has been inserted into `company_owner_grants` in production, or anywhere outside
  this task's isolated pglite test database.** The table ships with zero rows and, deliberately,
  **no INSERT/UPDATE/DELETE policy for any app-facing role at all** — only a staff-readable
  `SELECT` policy. Ownership can only ever be provisioned out-of-band (e.g. directly by Supabase
  project owners with service-role access), never through the application, never through an
  editable profile field, and never by an administrator acting through any exposed RPC.
- Every owner-only write path (`approve_policy_revision()`, and by extension controlled-document
  activation) independently re-verifies `is_owner(auth.uid())` server-side — it is not merely an
  RLS-policy decision that a bug elsewhere could bypass.

---

## 3. Files Changed

| File | Status | Lines | Purpose |
|---|---|---|---|
| `portal/supabase-portal-schema-v190-owner-authorization-and-audit.sql` | new | 236 | `company_owner_grants`, `is_owner()`, `audit_events`, `record_audit_event()` |
| `portal/supabase-portal-schema-v191-digital-records-foundation.sql` | new | 604 | Controlled documents/revisions, form definitions, submissions/answers, policy approvals, evidence metadata, aircraft status events |
| `portal/supabase-portal-schema-v192-dispatch-release-reconciliation.sql` | new | 327 | `dispatch_releases` status/voiding/link, extended `create_flight_dispatch()` |
| `portal/supabase-portal-schema-v193-n3939k-status-remediation.sql` | new | 104 | Decision A remediation — **unapplied**, separately gated |
| `portal/test/opsOps003DigitalRecords.pglite.test.js` | new | 828 | Isolated test suite, 63 tests, Section 10 coverage |
| `docs/ao-ops-003/AO-OPS-003_IMPLEMENTATION_REVIEW.md` | new | this file | This report |

No existing file was modified. No file outside `portal/` and `docs/ao-ops-003/` was touched. APOS
CLI, CrewCue, and all other Apex projects are untouched.

---

## 4. Database Entities and Authorization Policies Introduced

**v190:**
- `company_owner_grants` — RLS enabled; policies: `SELECT` (staff) only. No write policy for any role.
- `is_owner(p_uid uuid)`, `is_owner()` — `SECURITY DEFINER`-equivalent `STABLE SQL`, granted to `authenticated`.
- `audit_events` — append-only; `audit_events_metadata_bounded` check (`pg_column_size(metadata) < 8000`); indexes on `(affected_table, affected_id)`, `(actor_id, occurred_at desc)`, `(correlation_id) where correlation_id is not null`; RLS: `SELECT` only, `is_staff() or is_owner(auth.uid())`; full-immutability guard trigger.
- `record_audit_event(p_event_type, p_affected_table, p_affected_id, p_state_transition, p_correlation_id, p_metadata)` — `SECURITY DEFINER`, pins `actor_id := auth.uid()` internally (no caller-supplied actor parameter exists at all — verified by both static source inspection and a direct test), granted to `authenticated`.

**v191:**
- `controlled_documents` / `controlled_document_revisions` — states draft/active/superseded/retired; partial unique index `controlled_document_revisions_one_active` (`where state = 'active'`); RLS: staff `SELECT`, owner-only `ALL`; activation guard trigger fires on **both** `INSERT` and `UPDATE` (see Finding S-2) and only permits a transition to `active` from inside `approve_policy_revision()` (via a `current_setting('app.policy_approval_in_progress')` guard).
- `form_definitions` — versioned, `schema jsonb` with an object-shape check, partial unique index `form_definitions_one_active_per_code`.
- `form_submissions` / `form_answers` — draft rows freely editable; non-draft rows provenance-immutable (identity/content fields locked) but lifecycle fields (status) remain mutable where legitimate; corrections happen via `supersedes_submission_id`, never in-place edits; both tables fully delete-proof.
- `policy_approvals` — owner-only `INSERT` RLS `with_check`; a `BEFORE INSERT` defense-in-depth trigger (`policy_approvals_guard_decider()`) independently re-verifies `decided_by` resolves to a *current* owner even if RLS were somehow bypassed; fully immutable once inserted (no `UPDATE`/`DELETE` policy and a guard trigger).
- `approve_policy_revision(p_revision_id, p_effective_at)` — owner-only; requires the **single most recent** `policy_approvals` decision for the revision to be `'approved'` (see Finding S-3); supersedes the prior active revision; writes an audit event.
- `form_evidence` — metadata-only (no bucket created, no upload path); immutable once `is_finalized`.
- `aircraft_status_event` — append-only, staff-`SELECT`-only, fully immutable; foundation only for PR3; only `status_correction` is actually used, by `v193`.

**v192:**
- `dispatch_releases.status` (`completed`/`voided`, default `completed`), `.flight_dispatch_id` (nullable FK to `flight_dispatches`, `UNIQUE`), `.voided_at`, `.voided_by`, `.void_reason`; constraint `dispatch_releases_void_fields_present`.
- Partial unique index `dispatch_releases_one_live_per_lesson` (`where status = 'completed' and lesson_id is not null`).
- Provenance-immutable/lifecycle-mutable guard trigger (`dispatch_releases_guard_immutability()`).
- `void_dispatch_release(p_release_id, p_void_reason)` — staff-authorized, requires a non-empty reason, refuses to void an already-linked or already-voided release, writes an audit event.
- `create_flight_dispatch(...)` — re-declared with the original 10 parameters plus a new, optional, trailing `p_dispatch_release_id`. The **old 10-parameter function is explicitly dropped first** (see Finding S-1) so exactly one function exists afterward.

---

## 5. Dispatch Reconciliation Design (Decision B)

### Investigation summary

- `dispatch_releases` (pre-existing; **no `CREATE TABLE` for it exists in any tracked migration
  file in this repo** — it predates the local snapshot history, the same category of gap already
  documented for production versions v187–v189) was, before this PR, a bare `id`, `lesson_id`
  (nullable, non-unique FK), `released_by`, `checklist jsonb`, `created_at` — no status column,
  no aircraft reference, no uniqueness of any kind, populated by a bare client-side
  `supabase.from('dispatch_releases').insert(...)` in `Schedule.jsx` with no RPC and no
  server-side validation beyond a blanket staff-manage-all RLS policy.
- `flight_dispatches` (v176) is the authoritative record with real invariants (the partial unique
  index `flight_dispatches_one_active_per_aircraft`) and full PAY01 billing integration, created
  only through `create_flight_dispatch()`.
- The two tables shared **no FK and no RPC-level dependency** before this PR.
  `DispatchCenter.jsx`'s dispatch-eligibility filter checks only `flight_dispatches`, never
  `dispatch_releases` — a flight could be fully dispatched with no checklist ever completed, and
  a checklist could be completed (any number of times, since nothing prevented duplicates) with no
  flight ever dispatched. Both tables had 0 rows in production at the time of inspection.

### State-transition diagram

```mermaid
stateDiagram-v2
    [*] --> completed: insert (Schedule.jsx checklist submit)
    completed --> linked: create_flight_dispatch(..., p_dispatch_release_id)
    completed --> voided: void_dispatch_release()
    linked --> [*]
    voided --> [*]

    note right of completed
      dispatch_releases_one_live_per_lesson:
      at most one unresolved checklist
      per lesson at a time
    end note

    note right of linked
      flight_dispatch_id set (UNIQUE) --
      a release can be linked to at most
      one flight_dispatches row, ever
    end note

    note right of voided
      requires a non-empty reason;
      an already-linked release can
      never be voided
    end note
```

```mermaid
erDiagram
    dispatch_releases ||--o| flight_dispatches : "flight_dispatch_id (nullable, UNIQUE)"
    lessons ||--o{ dispatch_releases : "lesson_id (nullable)"
    lessons ||--o{ flight_dispatches : "lesson_id (nullable)"
    aircraft ||--o{ flight_dispatches : "aircraft_id (NOT NULL)"
```

### Rules enforced

1. A checklist is never required to dispatch — omitting `p_dispatch_release_id` reproduces
   today's `DispatchCenter.jsx` behavior exactly (verified by test).
2. A checklist can only ever be linked to **one** `flight_dispatches` row (`UNIQUE` constraint,
   not just an application check — verified by a raw bypassing `UPDATE` test, not only through
   the RPC).
3. Only a `'completed'`, unlinked release can be linked; an already-`'voided'` or
   already-linked release is rejected with a specific error.
4. If the dispatch names a `lesson_id` and the release names a different one, linking is
   rejected (`"belongs to a different lesson"`).
5. Rescheduling a lesson does not touch this table at all; staff explicitly void a stale
   checklist via `void_dispatch_release()` rather than leaving an ambiguous orphaned row, and a
   fresh checklist can then be completed for the same lesson (the partial unique index only
   blocks a second *live* `completed` row).
6. Historical rows are **never backfilled** with a manufactured link — `NULL` on an old row means
   "no link was ever recorded," not "no flight happened."

### Application wiring — explicitly deferred

`Schedule.jsx` and `DispatchCenter.jsx` are **not modified** in this PR. The new
`p_dispatch_release_id` parameter and `void_dispatch_release()` function exist at the database
layer only; nothing in the UI passes a checklist's id into `create_flight_dispatch()` yet. Wiring
the UI to actually use the link is an application-facing change and, per this task's scope, is
left for a separately approved follow-up (Section 11, Condition 4) rather than bundled into PR1.

---

## 6. Owner Authorization Design (Decision C)

- **Identity, not role.** `company_owner_grants.user_id` is a stable `auth.users.id`, never the
  mutable `email` on `profiles`, and ownership is tracked independently of `profiles.role` — an
  admin is never implicitly an owner, and changing someone's `role` can never grant or revoke
  ownership.
- **No self-assignment path.** There is no INSERT/UPDATE/DELETE RLS policy on
  `company_owner_grants` for *any* role, including `admin` — the only way a row can exist is
  direct out-of-band provisioning (e.g. by a Supabase project owner with service-role access),
  which is itself outside the scope of this PR and has not been exercised in production.
- **Defense in depth beyond RLS.** `policy_approvals_guard_decider()` (a `BEFORE INSERT` trigger)
  independently re-checks that `decided_by` is a current owner, so a bug or future change to the
  RLS policy alone could not silently let a non-owner's approval through — the check is
  duplicated at the trigger layer, which fires unconditionally regardless of role.
- **Reversible, auditable, not deletable.** A grant is revoked via `revoked_at`/`revoked_by`,
  never deleted — `is_owner()` reflects only unrevoked grants, but full grant history (including
  any later-revoked grant) is permanently preserved.
- **Full policy-management UI is out of scope for this PR** (Section 5.4) — this PR delivers the
  DB + authorization foundation only.

---

## 7. Document and Record Integrity Design

- **Controlled documents.** A document's permanent identity (`controlled_documents`) is distinct
  from each revision (`controlled_document_revisions`); only one revision per document may be
  `active` at a time (partial unique index, backed by a trigger guard); **no document is seeded
  as active by any migration** — `controlled_documents` and `controlled_document_revisions` both
  start, and remain, empty after these migrations run.
- **Activation is a single, owner-gated choke point.** `approve_policy_revision()` is the only
  path that may move a revision to `active` — direct `INSERT` or `UPDATE` attempts are rejected
  by the trigger guard (see Finding S-2), and the function itself requires the single most recent
  `policy_approvals` decision for that revision to be `'approved'` (see Finding S-3).
- **Form definitions** are versioned per `form_code`, with at most one `active` version per code,
  and `schema` is validated to be a JSON object (not an array or scalar).
- **Form submissions/answers.** A draft is freely editable by its submitter. Once a submission
  leaves `draft`, its identity/content fields (submitter, form definition, timestamps) become
  immutable, but a correction is made by inserting a new submission that references the old one
  via `supersedes_submission_id` — never by editing history. Neither table permits `DELETE` at
  any lifecycle stage. `form_answers` follow the same draft-mutable / finalized-immutable split,
  keyed off their parent submission's status.
- **Evidence metadata.** `form_evidence` stores only storage references and metadata — no bucket
  is created and no file is ever uploaded by this PR. A non-finalized row (e.g. an accidental
  upload) can still be deleted; once `is_finalized`, it becomes fully immutable (no delete, no
  storage-reference change). Evidence type is restricted to an approved list.
- **Aircraft status events.** Append-only, staff-readable only, fully immutable — a foundation
  table for PR3's acceptance workflow with exactly one event type in actual use today
  (`status_correction`, by `v193`).

---

## 8. Security Findings

All three findings below were found and fixed during this task, **before** any of this code
reached an owner or any live environment. They are reported here in full rather than silently
absorbed into the diff, per this report's own obligation to disclose remediation history.

### S-1 — CONFIRMED, FIXED — `create_flight_dispatch()` overload ambiguity (would have broken production)

**Severity: High (would have broken every existing dispatch call site in production the moment
`v192` was applied).**

An earlier draft of `v192` extended `create_flight_dispatch()` with a new trailing, defaulted
parameter using a plain `CREATE OR REPLACE FUNCTION`, on the assumption (stated explicitly in
that draft's own comment) that Postgres would treat this as replacing the original function.
**It does not.** Postgres identifies a function by its full ordered parameter-type list; a
10-type signature and an 11-type signature are different functions, so `CREATE OR REPLACE` would
instead have **added a second, overloaded function while leaving the original 10-parameter one
in place.**

This was caught empirically, not by inspection: a dedicated regression test calling
`create_flight_dispatch()` using Supabase/PostgREST's actual named-argument RPC call style (the
same style `DispatchCenter.jsx` uses today), supplying only the original 10 parameter names,
failed with:

```
error: function create_flight_dispatch(p_aircraft_id => unknown, p_student_id => unknown, ...)
is not unique
```

Both the plain positional 10-argument call and the named-argument call were ambiguous once both
overloads existed, because Postgres had two equally valid candidates (one exact match, one with
a single default substituted).

**Fix applied:** `v192` now executes `drop function if exists
public.create_flight_dispatch(uuid, uuid, uuid, text, numeric, numeric, uuid, uuid, numeric,
text);` immediately before `create or replace function public.create_flight_dispatch(...11
params...)`, so exactly one function exists after the migration runs. Re-verified by test:
`pg_proc` shows exactly one `create_flight_dispatch` row with the 11-parameter signature; both
the original positional-10-argument call and the named-argument call now resolve unambiguously
and succeed.

### S-2 — CONFIRMED, FIXED — `controlled_document_revisions` activation guard only fired on `UPDATE`

**Severity: Medium (would have let a direct `INSERT` bypass the entire owner-approval gate).**

The original guard trigger was declared `before update on controlled_document_revisions`. An
owner (who already passes the table's owner-`ALL` RLS `with_check`) could `INSERT` a new row with
`state = 'active'` directly, skipping `approve_policy_revision()` and its requirement for a
recorded `policy_approvals` decision entirely, since the guard only fired on `UPDATE`.

**Fix applied:** the trigger now fires `before insert or update`, and the function body handles
`tg_op = 'INSERT'` (where `OLD` does not exist). Re-verified by a dedicated test asserting a
direct `INSERT ... state = 'active'` is rejected with the same error as a direct `UPDATE`.

### S-3 — CONFIRMED, FIXED — `approve_policy_revision()` checked "ever approved," not "currently approved"

**Severity: Medium (a later rejection would not have blocked activation if an earlier approval
already existed).**

The original logic was `exists (select 1 from policy_approvals where ... and decision =
'approved')`. Because `policy_approvals` is intentionally append-only (a reversal is recorded as
a new row, never an edit), an owner who approved a revision and *later* recorded a `'rejected'`
decision would still have activation succeed, because the earlier `'approved'` row was still
found by `exists`.

**Fix applied:** the function now selects the single most recent decision (`order by decided_at
desc, created_at desc limit 1`) and requires it to equal `'approved'`. Re-verified by a dedicated
test: an earlier `'approved'` row followed by a later `'rejected'` row now correctly blocks
activation.

### Carried forward from AO-OPS-002 — VERIFIED SAFE, not merely advisor-flagged

The Supabase advisor's `anon_security_definer_function_executable` WARN×75 finding, as it applies
to the 8 PAY01 RPCs named in Section 4 of the ticket (`create_draft_invoice`,
`create_flight_dispatch`, `record_ground_instruction_session`, `record_instructor_compensation`,
`record_maintenance_event`, `record_meter_replacement`, `return_flight_dispatch`,
`void_flight_dispatch`), was re-confirmed this task by direct source inspection: each function's
`GRANT EXECUTE` targets `authenticated`, not `anon`, and each enforces its own internal
`auth.uid()`-based authorization check before any write. This resolves AO-OPS-002's open
limitation on this point — it is not an assumption carried forward unverified.

### Known documentation gaps (not vulnerabilities)

- `dispatch_releases`'s `CREATE TABLE` does not exist in any tracked migration file in this
  repo — it was created directly against Supabase outside any locally snapshotted migration, the
  same category of gap already found and reported for production versions v187–v189 (see DB01 /
  PAY01-R4 prior work). Noted here for completeness; does not block this PR.
- Local migration-file numbering resumes at v190 because production is already at v189 with no
  corresponding local snapshot for v187–v189 (pre-existing, unrelated to this PR).

### Testing-methodology limitation (not a vulnerability)

PGlite's bootstrap connection runs as an effective superuser, which bypasses RLS entirely
(including `FORCE ROW LEVEL SECURITY`). This suite therefore cannot directly exercise "does RLS
itself reject this write" for controls that exist *only* as an RLS policy with no backing
function/trigger check — specifically, `company_owner_grants`'s "no app-facing role may write"
property. That property was instead verified by querying the `pg_policies` system catalog
directly (confirming only a `SELECT` policy exists), which is real, queryable server state
independent of which role is connected, but is not the same as a live denied-write test against
the `anon`/`authenticated` Postgres roles through an actual RLS-enforcing connection. See Section
11, Condition 2.

---

## 9. Test Commands and Actual Results

All commands below were run in this session, in this order, against the final state of the
branch. **These are the actual results, not assumed or claimed results.**

```
$ npx vitest run test/opsOps003DigitalRecords.pglite.test.js
```
First run (before fixes): **5 of 63 tests failed** — 1 was Finding S-1 (`function ...
is not unique`), the other 4 were bugs in the test file itself (a missing `asUser()` call before
an authorization-checked RPC call, an unhandled-rejection pattern in one assertion, and a
`pg_proc` query using a column alias inside `ORDER BY` in a way Postgres does not support). After
fixing `v192` (S-1) and the four test-authoring issues:

```
Test Files  1 passed (1)
     Tests  63 passed (63)
```

```
$ npx vitest run
```
Full existing suite, including the pre-existing `payDispatchConcurrency.pglite.test.js` and all
other PAY01/DB01/etc. regression tests, plus the new AO-OPS-003 suite:

```
Test Files  79 passed (79)
     Tests  2086 passed (2086)
  Duration  192.06s
```

```
$ npx oxlint
```
Exit code `0`. 20 pre-existing warnings (all `no-unused-vars`/`unicorn` style, in files this PR
did not touch — `supabase/functions/*`, a handful of pre-existing test files, `MockOralAssessment.jsx`).
**Zero findings in any file this PR added or touched.**

```
$ npx vite build
```
Succeeded (`✓ built in 283ms`), confirming the frontend build is unaffected (expected, since this
PR made no frontend changes).

No test was skipped, mocked around, or reported without being executed.

---

## 10. Confirmation: Production and Google Drive Not Modified

- **No migration in this PR (`v190`, `v191`, `v192`, `v193`) has been applied to the production
  Supabase project (`wqzfhcjsfzwrimvsudxy`) or any other Supabase project.** All testing in this
  task ran exclusively against an in-process PGlite instance created fresh per test.
- **No production database row was inserted, updated, or deleted.** All production reads this
  task performed (N3939K's row, the owner account's identity) were read-only `SELECT`s, confirmed
  again in Section 2.
- **No production account privilege was changed.** `company_owner_grants` has never had a row
  inserted in production or in any environment other than this task's isolated test database.
- **No Google Drive document was read, modified, or referenced for write.** This task did not
  call any Drive tool.
- **No controlled document was published or activated anywhere.** `controlled_documents` and
  `controlled_document_revisions` are empty in every environment where this PR's SQL has run
  (i.e., only the isolated test database).
- **No other Apex project** (APOS CLI, CrewCue, etc.) was read or modified.

---

## 11. Remaining Limitations, Deferred Work, and Recommended Decision

### Deferred (explicitly out of scope per Section 9, not forgotten)

- Full digital implementations of PSE-001, CHK-001, OPS-001, INS-001, SQK-001, SOL-001,
  DSP-001, PSK-001, PSK-002, ARA-001.
- The OPS-001 aircraft-acceptance workflow itself (PR3) — `v191`'s `aircraft_status_event` and
  `v193`'s single correction are foundation/remediation only, not the workflow.
- A policy-management UI for owners (Section 5.4 explicitly defers this).
- Wiring `Schedule.jsx`/`DispatchCenter.jsx` to actually pass `p_dispatch_release_id` (Section 5,
  "Application wiring — explicitly deferred").
- Any production storage bucket or real evidence upload path for `form_evidence`.

### Migration and recovery plan

- **AO-OPS-003-R1 update:** the AR-02–AR-07 remediation hardening (see
  `AO-OPS-003-R1_ACCEPTANCE_REMEDIATION_REPORT.md`) was implemented entirely inside the same four
  files (`v190`–`v193`) — no new migration file was added, and the ordering, additive/non-additive
  shape, and rollback approach described below are unchanged. The one exception is `v192`, which
  dropped the old blanket `"Staff can manage dispatch releases"` policy (AR-05) and the old
  unconditional `approve_policy_revision(p_revision_id, p_effective_at)` two-argument signature was
  replaced by a one-argument `approve_policy_revision(p_revision_id)` in `v191` (AR-06) — both are
  still part of the same unapplied file and roll back the same way (re-running the prior version of
  that file's policy/function definitions), not a separate migration step.
- **Backup coverage:** unchanged from the assessment below — no new backup mechanism is introduced
  by AR-02–AR-07, and the actual available backup/restore capability for this project remains
  exactly what the existing MOB03C Gate 1B/Gate 2 readiness work established (see those documents
  for the concrete procedure); this review does not claim any additional capability exists.
- **Ordering:** `v190` → `v191` → `v192`, in that order (each references objects created by the
  prior file: `v191`'s guard trigger references `audit_events`'/`is_owner()` from `v190`; `v192`'s
  link references `v191`'s audit function). `v193` is independently gated and must **not** be run
  in the same batch — it requires separate, explicit owner authorization and its own
  placeholder-UUID edit (Section 2, Decision A).
- **Compatibility:** `v190` and `v191` are purely additive (new tables, new functions — nothing
  pre-existing is altered). `v192` is additive to `dispatch_releases` (`alter table ... add
  column if not exists`) with one intentional non-additive step: the explicit `DROP FUNCTION` of
  the old 10-parameter `create_flight_dispatch` signature, immediately followed by its
  replacement in the same transaction/script (Finding S-1) — this is safe because nothing else in
  the schema references that specific 10-parameter signature by name+arglist, and every existing
  call style (positional or named, with or without the new argument) resolves to the single
  replacement function afterward.
- **Rollback:** `v190`/`v191` roll back by dropping the new tables/functions (no existing data to
  preserve, since they create net-new objects). `v192`'s rollback must restore the original
  10-parameter `create_flight_dispatch` (re-running the exact `v176` definition) and drop the new
  `dispatch_releases` columns/constraints/index — safe only while `dispatch_releases` has no rows
  depending on the new columns (true in production today, since the table currently has 0 rows,
  per the investigation in Section 5).
- **Backup coverage:** no new backup mechanism is required beyond what the existing MOB03C
  backup/recovery readiness work (Gate 1B/Gate 2, prior tasks) already established for this
  project; this PR introduces no new storage bucket and no destructive operation against existing
  data.
- **Production preflight checklist** (before any of `v190`–`v192` is applied): (1) confirm
  `dispatch_releases` still has 0 rows or, if not, re-verify the partial-unique-index assumptions
  against whatever rows exist; (2) confirm no other code path calls the 10-parameter
  `create_flight_dispatch` signature by a route this review did not find (a repo-wide grep found
  only `Schedule.jsx`/`DispatchCenter.jsx`); (3) take a fresh point-in-time backup per the
  existing MOB03C procedure.
- **Post-deployment verification checklist:** (1) `select count(*) from pg_proc where proname =
  'create_flight_dispatch'` returns exactly `1`; (2) an existing `DispatchCenter.jsx` dispatch
  still succeeds end-to-end in a staging/test pass; (3) `company_owner_grants` has 0 rows (no
  unintended ownership was granted by the migration itself — it never inserts a row); (4)
  `controlled_documents`/`controlled_document_revisions` are empty (no document was seeded
  active).

### Recommended owner acceptance decision

**READY FOR OWNER REVIEW WITH CONDITIONS:**

1. This review (and the draft PR diff itself) should be read in full before any migration is
   applied — do not treat "all local tests pass" as production-readiness on its own.
2. Before applying `v190` to production, perform one live smoke test against a real
   Supabase branch (not just PGlite) confirming `company_owner_grants` genuinely has no
   INSERT/UPDATE/DELETE path reachable via the `anon` or `authenticated` Postgres roles under
   real RLS enforcement — PGlite's superuser connection cannot exercise this directly (Section 8,
   testing-methodology limitation), even though the business-critical checks are independently
   enforced at the function/trigger layer regardless of RLS.
3. `v193` (N3939K) must be applied, if at all, as its own separate, explicitly authorized step —
   never bundled with `v190`–`v192` — per Decision A and Section 7.
4. The `Schedule.jsx`/`DispatchCenter.jsx` UI wiring to actually use
   `p_dispatch_release_id`/`void_dispatch_release()` is not part of this PR and needs its own,
   separately approved follow-up before the new link does anything operationally.

**This task stops here.** No merge, deployment, production migration, production data change, or
PR2 work will begin without explicit owner authorization.

---

## 12. Draft Pull Request

Branch `claude/apex-member-portal-w3yoej` pushed; draft PR opened against `main`:

**https://github.com/andrewserrazina/apexaviation/pull/413**

Confirmed `draft: true`, `merged: false`. **This PR has not been merged and will not be merged
without explicit owner authorization**, per Section 12/13 of the AO-OPS-003 ticket.
