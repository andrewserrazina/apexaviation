# MEM-037 / MEM-042 Portal Audit

**Status: DRAFT / UNPUBLISHED.** Audit only.

Scope: existing member portal surfaces only. No production deployment, marketing-page changes, email changes, Stripe changes, AO-OPS-004 changes, or ACS content changes.

## Findings

### MEM-037 — onboarding and first-use path

- **Ready / safe:** onboarding is an additive two-question flow backed by the existing `profiles.training_stage` and `profiles.primary_focus_area` fields. It reappears until both answers exist, resumes at the unanswered step, saves each answer before advancing, and has no purchase CTA. This preserves partial answers and does not alter entitlement state.
- **Ready / safe:** the dashboard hero and Daily Training Plan reuse `computeTrainingPlan()`; the Command Center only selects/labels existing tasks and keeps access decisions server-authoritative.
- **Open defect (not fixed on this branch):** rendered plan rows were visually separated into available and optional/locked groups, but click listeners used the rendered-row ordinal instead of each row's `data-plan-idx`. When a locked task occurred before a later available task, the later row could invoke the wrong task (including an unlock flow). The handler should resolve the explicit plan index; see the proposed patch below.
- **Recommendation:** keep onboarding, hero, and plan as one path. Do not add a second recommendation engine or force completion of onboarding before free training.

### MEM-042 — retention and engagement

- **Ready / safe:** question, scenario, and lesson progress use the existing per-profile progress tables and upserts. Existing progress is loaded before rendering and is not reset by membership state. Standalone entitlement remains separate from membership overview state.
- **Ready / safe:** engagement signals are grounded in existing activity/progress (`portal_study_activity`, `portal_question_progress`, `portal_scenario_progress`, review queue, and first-activity claims). The Command Center uses explicit `Not started`, `Not enough data`, `Locked`, `Unavailable`, and estimate states rather than overstating readiness.
- **Ready / safe:** scenario reveal tracking writes `last_viewed_at`/`viewed_count` to `portal_scenario_progress`; lesson progress is isolated from Systems Lab progress. Systems Lab progress does not write ACS evidence or readiness.
- **Blocker / follow-up:** the retention documentation identifies lifecycle and promotional email sends without a durable user-facing opt-out/unsubscribe preference. This is a trust/compliance risk and must be resolved before expanding automated retention messaging, but email work is explicitly out of this workstream and was not changed.
- **Blocker / follow-up:** scheduled lifecycle reconciliation, cron configuration, and live Supabase state are not verifiable from this checkout. Treat retention automation as unverified until the existing release checklist's live checks are completed.

## Release order

1. Apply the training-plan index fix in its own PR, with a focused regression test.
2. Verify portal access/entitlement responses in staging: active membership, canceling/grace/expired membership, standalone Checkride Prep purchase, and no-access states. Confirm standalone access remains after membership changes.
3. Verify onboarding resume/error paths and progress preservation with a disposable staging member: dismiss, partial answer, retry after failed save, question completion, scenario reveal, lesson completion, and reload.
4. Verify retention metrics from existing activity rows and confirm no duplicate lifecycle job is scheduled before any future retention-email release.
5. Resolve the consent/unsubscribe design and live scheduling blockers in their separately authorized workstreams; do not bundle them into MEM-037/MEM-042.

## Proposed patch (not applied)

Portal behavior is outside the MEM-036 acquisition change, so this belongs in its own PR with a regression test. In `site/portal-stable.js`, replace the `[data-plan-idx]` row listener:

```js
planEl.querySelectorAll('[data-plan-idx]').forEach(function (row) {
  row.addEventListener('click', function () {
    var taskIndex = Number(row.getAttribute('data-plan-idx'));
    var task = plan.tasks[taskIndex];
    if (!task) return;
    if (window.apexTrack) {
      apexTrack('training_plan_action_clicked', {
        profile_id: member ? member.id : null,
        task_type: task.type || 'training_plan_task',
        is_primary_action: taskIndex === 0
      });
    }
    task.go();
  });
});
```
