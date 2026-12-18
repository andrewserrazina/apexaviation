# Phase C — Lead Qualification Framework

**Date:** 2026-12-06
**Scope:** Phase 6 of the Marketing Activation directive. Maps the requested five-stage
qualification model onto **existing** CRM fields only. **No new database column, enum value, or
pipeline stage is introduced by this document.** Everything below is expressible today, in
`CRM.jsx`, using fields already live in production.

---

## 1. Existing fields this framework is built from (nothing new)

| Field | Live values | Source |
|---|---|---|
| `pipeline_stage` | `new`, `contacted`, `qualified`, `offer_sent`, `won`, `lost`, `nurture` | `portal/src/lib/leads.js` `PIPELINE_STAGE_OPTIONS` |
| `stage` (legacy, still live, forward-mapped) | `inquiry`, `discovery`, `enrolled`, `active`, `graduated`, `inactive` | Same file; the only field with an explicit `enrolled` value |
| `geographic_qualification` | `unclassified`, `local_training_interest`, `local`, `future_local`, `nonlocal` | `GEOGRAPHIC_QUALIFICATION_OPTIONS`, v171 |
| `location_segment` | `austin_in_person`, `virtual`, `both` | Pre-existing; records *which service* was selected, not residency — do not conflate with `geographic_qualification` |
| `notes` (free text) | — | Carries `targetStartMonth` and other form answers today; no structured field exists for these (per `CRM-02`'s documented limitation) |
| `next_follow_up_at` | timestamp | Already drives the existing Follow-Ups board |

## 2. The five-stage mapping

| Directive's stage | Composite condition on existing fields | Staff judgment required? |
|---|---|---|
| **1. Raw inquiry** | `pipeline_stage = 'new'` (or legacy `stage = 'inquiry'` with no pipeline action taken yet) | No — this is the default state every waitlist submission lands in automatically. |
| **2. Qualified local prospect** | `pipeline_stage = 'qualified'` **and** `geographic_qualification` in (`local`, `local_training_interest`, `future_local`) | **Yes, on both halves.** Moving to `qualified` is already a manual CRM action; `geographic_qualification` beyond the auto-set `local_training_interest` (Taylor-page submissions only) requires a staff conversation, per the existing v171 policy's explicit prohibition on inferring residency from zip code, social engagement, or page visit alone. |
| **3. High-intent prospect** | `pipeline_stage = 'qualified'` **and** a staff-read signal in `notes` indicating a specific, near-term start timeframe or an explicit statement of readiness (e.g., `targetStartMonth` answered with a concrete near-term month rather than "just exploring") | **Yes, entirely.** No structured "intent score" field exists (and this phase does not propose adding one, per `CRM-02`'s already-logged limitation). This stage is a staff reading of the free-text answers already captured, not a system-computed state — document this plainly to whoever uses this framework rather than implying automation that doesn't exist. |
| **4. Conditionally committed student** | `pipeline_stage = 'offer_sent'` | No new condition — this is the existing enum value, used exactly as its name implies: a specific next step (e.g., a proposed start date or next action) has been offered and the prospect has responded positively, short of an actual enrollment transaction (which doesn't exist as a flow yet — see `SCHED-01`/payment-infrastructure gap in `CURRENT_STATE_RECONCILIATION.md` §6). |
| **5. Enrolled student** | `pipeline_stage = 'won'` **and** legacy `stage = 'enrolled'` | No new condition. This exact combination already exists on one live record (Manish Chaurasia, confirmed in `CURRENT_STATE_RECONCILIATION.md` §4) — proof this mapping is not hypothetical, it is how the one real enrollment in the system today is already represented. |

**`lost` and `nurture`** (both already-existing `pipeline_stage` values) sit outside this five-stage
ladder by design — they represent exits/holds, not forward progress, and need no new mapping.

## 3. What this framework is not

- **Not an automated classifier.** Stages 2–5 above all require a staff member to set
  `pipeline_stage` (and, for stage 2, `geographic_qualification`) by hand, exactly as the CRM UI
  already requires today. Nothing in this document proposes software that moves a lead between
  stages on its own.
- **Not a reason to add a column.** The directive explicitly prohibits that this phase; every
  condition above is answerable from fields that already exist and are already queryable via
  `CRM.jsx`'s existing filters and `Broadcast.jsx`'s `admin_distinct_attribution_values` mechanism.
- **Not a guarantee that "qualified local prospect" and "high-intent prospect" are cleanly
  distinguishable in the UI today.** Both currently collapse to the same `pipeline_stage =
  'qualified'` value; the distinction between them is read from `notes` by a human, not filtered on
  by the system. This is disclosed as a real limitation, not glossed over — if staff need to filter
  specifically on "high intent," that is a `CRM-02`-class follow-on request for a later, approved
  pass, not something this framework pretends to solve today.

## 4. How staff should use this today

1. A new waitlist submission lands as **Raw inquiry** automatically.
2. After an initial outreach/conversation, staff sets `pipeline_stage = 'contacted'`, then, once
   genuine local relevance is confirmed in conversation, `geographic_qualification` (by hand, per
   the existing v171 policy) and `pipeline_stage = 'qualified'` — this is **Qualified local
   prospect**.
3. Staff reads the lead's own notes/answers to judge **High-intent prospect** status — no field
   changes, just a mental (or, informally, a `notes` annotation) flag when deciding who to prioritize
   for follow-up timing (see `CONSULTATION_PLAYBOOK.md` and `LEAD_FOLLOW_UP_TEMPLATES.md`).
4. Once a specific next step has been proposed and accepted, `pipeline_stage = 'offer_sent'` —
   **Conditionally committed student**.
5. On actual enrollment, `pipeline_stage = 'won'` and legacy `stage = 'enrolled'` — **Enrolled
   student**, exactly matching the one real precedent already in the system.

---

**Train Beyond the Checkride.**
