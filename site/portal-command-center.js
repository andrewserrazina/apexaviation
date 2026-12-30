/* ══════════════════════════════════════════════════════════════
   PORTAL-COMMAND-CENTER — pure decision logic for the Student
   Training Command Center on the portal Home screen (APEX-ADV-DASH-002).

   Everything here is a pure function of data portal-stable.js has
   ALREADY loaded (training plan tasks, readiness snapshot, Systems Lab
   attempts, DPE progress, access flags). It never queries anything,
   never touches the DOM, and never calculates progress itself -- it only
   decides how existing numbers are labelled and which state they are in:
     Not started / Not enough data / Locked / Unavailable / Loading.
   Recommendations come from computeTrainingPlan() (unchanged); this file
   only picks which of its tasks is the hero action and explains locks.

   Access is never decided here. `unlocked`/`accessKnown` are passed in
   from portal-stable.js (server-verified via get-portal-access); real
   enforcement remains server-side.

   UMD-style export so the same file loads in a browser <script> and in
   vitest (same pattern as wb-calc-core.js).
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  // Display labels for the existing onboarding option values
  // (portal.html [data-onboarding-stage]). Labels only -- the stored
  // values and their meaning are unchanged.
  var STAGE_LABELS = {
    just_starting: 'Just starting',
    pre_solo: 'Pre-solo',
    cross_country: 'Cross-country',
    preparing_for_written: 'Preparing for written',
    written_passed: 'Written passed',
    checkride_preparation: 'Checkride preparation'
  };

  var EVIDENCE_LABELS = { low: 'Early evidence', moderate: 'Moderate evidence', high: 'Strong evidence' };

  function stageLabel(stage) {
    return (stage && STAGE_LABELS[stage]) || null;
  }

  function firstNameOf(name) {
    if (typeof name !== 'string') return null;
    var trimmed = name.trim();
    return trimmed ? trimmed.split(/\s+/)[0] : null;
  }

  function welcomeHeading(name) {
    var first = firstNameOf(name);
    return first ? 'Welcome back, ' + first + '.' : 'Welcome back.';
  }

  // not_started: no training stage yet. partial: stage answered, focus
  // area not. complete: both answered. Mirrors the two real onboarding
  // questions (profiles.training_stage, profiles.primary_focus_area).
  function onboardingState(member) {
    var hasStage = !!(member && member.trainingStage);
    var hasFocus = !!(member && member.primaryFocusArea);
    if (hasStage && hasFocus) return 'complete';
    return hasStage ? 'partial' : 'not_started';
  }

  // Locked tasks are upsell prompts (they only open the unlock modal),
  // so they never count toward "today's tasks".
  function actionableTasks(tasks) {
    return (tasks || []).filter(function (t) { return !t.locked; });
  }

  function summarizeTasks(tasks) {
    var list = actionableTasks(tasks);
    var done = list.filter(function (t) { return t.done; }).length;
    return { total: list.length, done: done, remaining: list.length - done };
  }

  // Picks the single hero action. Order of precedence:
  //   1. onboarding incomplete  -> finish setup
  //   2. first not-done, accessible task from computeTrainingPlan()
  //   3. only locked work left  -> free alternative + access explanation
  //   4. everything done        -> review prompt
  function selectFlightPlanAction(input) {
    var onboarding = input.onboarding;
    var tasks = input.tasks || [];
    var unlocked = !!input.unlocked;
    var firstTask = null;
    for (var i = 0; i < tasks.length; i++) {
      if (!tasks[i].locked && !tasks[i].done) { firstTask = { index: i, task: tasks[i] }; break; }
    }

    if (onboarding !== 'complete') {
      return {
        kind: 'onboarding',
        title: onboarding === 'partial' ? 'Finish setting up your training plan' : 'Set up your training plan',
        why: onboarding === 'partial'
          ? 'One more question lets Apex Advantage tailor your daily plan to what you need most help with.'
          : 'Two quick questions let Apex Advantage tailor your daily plan to where you are in training.',
        ctaLabel: 'Finish Setup →',
        action: 'onboarding',
        taskIndex: null,
        nextTaskLabel: firstTask ? firstTask.task.label : null
      };
    }

    if (firstTask) {
      return {
        kind: input.hasHistory ? 'task' : 'first_action',
        title: firstTask.task.label,
        why: input.hasHistory
          ? (input.whyText || null)
          : 'A quick first step: this starts building your training record, and your plan adapts as you go.',
        ctaLabel: 'Continue Today\'s Training →',
        action: 'task',
        taskIndex: firstTask.index,
        nextTaskLabel: null
      };
    }

    var hasLockedWork = tasks.some(function (t) { return t.locked && !t.done; });
    if (hasLockedWork && !unlocked) {
      return {
        kind: 'locked_alternative',
        title: 'You\'ve finished today\'s free training',
        why: 'Weak-area review, scenarios and the full question bank are part of Checkride Prep. Free resources are always available.',
        ctaLabel: 'Browse Free Resources →',
        action: 'free-resources',
        taskIndex: null,
        lockNote: 'Checkride Prep unlocks your personalized weak-area plan.',
        nextTaskLabel: null
      };
    }

    return {
      kind: 'complete',
      title: 'Today\'s flight plan is complete',
      why: input.whyText || 'Nice work. Come back tomorrow, or keep practicing in the question bank.',
      ctaLabel: unlocked ? 'Keep Practicing →' : 'Browse Free Resources →',
      action: unlocked ? 'dpe-library' : 'free-resources',
      taskIndex: null,
      nextTaskLabel: null
    };
  }

  function evidenceCounts(snapshot) {
    var assessable = snapshot && typeof snapshot.assessable_task_count === 'number' ? snapshot.assessable_task_count : null;
    var strong = snapshot && typeof snapshot.strong_task_count === 'number' ? snapshot.strong_task_count : null;
    var evidenced = snapshot && typeof snapshot.evidenced_task_count === 'number' ? snapshot.evidenced_task_count : null;
    return { assessable: assessable, strong: strong, evidenced: evidenced };
  }

  // Shared gate for anything derived from the readiness snapshot.
  // Returns a non-null state object when the snapshot can't be shown.
  function snapshotGate(input) {
    if (input.accessKnown === false && !input.unlocked) {
      return { state: 'unavailable', label: 'Unavailable', detail: 'We couldn\'t verify your access just now. Refresh to try again.' };
    }
    if (!input.unlocked) {
      return { state: 'locked', label: 'Locked', detail: 'Included with Checkride Prep.' };
    }
    if (input.snapshotStatus === 'unavailable') {
      return { state: 'unavailable', label: 'Unavailable', detail: 'Your evidence-based results couldn\'t be loaded. Refresh to try again.' };
    }
    if (input.snapshotStatus !== 'ready' || !input.snapshot) {
      return { state: 'loading', label: 'Loading…', detail: '' };
    }
    return null;
  }

  function acsMasteryState(input) {
    var gate = snapshotGate(input);
    if (gate) return gate;
    var c = evidenceCounts(input.snapshot);
    if (c.evidenced === 0 || (c.evidenced === null && c.strong === 0 && !(input.snapshot.total_attempts > 0))) {
      return { state: 'not_started', label: 'Not started', detail: 'Answer practice questions to start building ACS evidence.', strong: 0, assessable: c.assessable, pct: 0 };
    }
    if (!c.assessable || c.strong === null) {
      return { state: 'not_enough_data', label: 'Not enough data', detail: 'Keep practicing — ACS task evidence is still building.', strong: c.strong, assessable: c.assessable, pct: null };
    }
    var pct = Math.round((c.strong / c.assessable) * 100);
    return {
      state: 'in_progress',
      label: c.strong + ' of ' + c.assessable + ' ACS tasks',
      detail: 'Strong evidence from your answers' + (c.evidenced !== null ? ' · ' + c.evidenced + ' with some evidence' : ''),
      strong: c.strong, assessable: c.assessable, pct: pct
    };
  }

  // Deliberately never a "ready" verdict: low-evidence snapshots are
  // reported as "Not enough data" with the number demoted to an early
  // estimate, and every state carries its evidence level.
  function readinessState(input) {
    var gate = snapshotGate(input);
    if (gate) return gate;
    var snap = input.snapshot;
    var score = typeof snap.overall_score === 'number' ? Math.round(snap.overall_score) : null;
    var evidence = EVIDENCE_LABELS[snap.evidence_level] || null;
    if (score === null) {
      return { state: 'not_enough_data', label: 'Not enough data', detail: 'Readiness appears after you have practice evidence.', score: null, evidence: evidence };
    }
    if (snap.evidence_level === 'low' || !evidence) {
      return { state: 'not_enough_data', label: 'Not enough data', detail: 'Early estimate: ' + score + '%. More practice across ACS areas makes this meaningful.', score: score, evidence: evidence || EVIDENCE_LABELS.low };
    }
    return { state: 'estimate', label: score + '%', detail: evidence + ' · an estimate from your training evidence, not a checkride guarantee.', score: score, evidence: evidence };
  }

  function checkrideLabel(days) {
    if (days === null || days === undefined) return 'Checkride date not set';
    if (days < 0) return 'Checkride date has passed';
    if (days === 0) return 'Checkride is today';
    return 'Checkride in ' + days + ' day' + (days === 1 ? '' : 's');
  }

  function planProgressState(tasks) {
    var s = summarizeTasks(tasks);
    if (s.total === 0) return { state: 'not_started', label: 'No tasks yet', detail: 'Your plan appears once your training data loads.', done: 0, total: 0, pct: 0 };
    if (s.done === 0) return { state: 'not_started', label: '0 of ' + s.total + ' done', detail: 'Not started today.', done: 0, total: s.total, pct: 0 };
    return {
      state: s.done === s.total ? 'complete' : 'in_progress',
      label: s.done + ' of ' + s.total + ' done',
      detail: s.done === s.total ? 'Today\'s plan is complete.' : s.remaining + ' remaining today.',
      done: s.done, total: s.total, pct: Math.round((s.done / s.total) * 100)
    };
  }

  // Five flagship tools. Names, destinations and access come from what
  // the portal actually ships -- no tile advertises anything unreleased.
  function trainingTools(input) {
    var unlocked = !!input.unlocked;
    var accessKnown = input.accessKnown !== false;
    var gatedStatus = unlocked ? 'available' : (accessKnown ? 'locked' : 'unavailable');
    var gatedLabel = unlocked ? 'Available' : (accessKnown ? 'Locked · Checkride Prep' : 'Access check unavailable');
    var gatedTarget = function (section) { return unlocked ? { type: 'section', value: section } : (accessKnown ? { type: 'unlock' } : { type: 'none' }); };

    var acs = acsMasteryState(input);
    var acsMeta = acs.state === 'in_progress' ? acs.label + ' with strong evidence'
      : (acs.state === 'locked' || acs.state === 'unavailable') ? null
      : acs.label;

    var dpeMeta = null;
    if (unlocked) {
      if (!input.dpeTotal) dpeMeta = 'Question count unavailable';
      else if (!input.dpeStudied) dpeMeta = 'Not started · ' + input.dpeTotal + ' questions';
      else dpeMeta = input.dpeStudied + ' of ' + input.dpeTotal + ' marked studied';
    }

    var labs = (input.labRows || []).filter(function (r) { return r.listed; });
    var labMeta = 'Not started';
    if (labs.length) {
      var passed = labs.filter(function (r) { return r.everPassed; }).length;
      var tried = labs.filter(function (r) { return r.attempts > 0; }).length;
      labMeta = passed ? passed + ' of ' + labs.length + ' self-check' + (labs.length === 1 ? '' : 's') + ' passed'
        : tried ? 'Self-check attempted' : 'Not started';
    }

    var plan = input.planProgress || planProgressState(input.tasks);

    var askTile;
    if (input.isAdmin || input.isMember) {
      askTile = {
        id: 'ask-andrew', name: 'Ask Andrew',
        description: 'AI study chat. Still stuck? Send it to a real CFI for a reply within 24 hours.',
        status: 'available', statusLabel: 'Included · Available', meta: null, progress: null,
        target: { type: 'section', value: 'ask-andrew' }, ctaLabel: 'Open Ask Andrew'
      };
    } else {
      askTile = {
        id: 'ask-andrew', name: 'Ask Andrew',
        description: unlocked
          ? 'The chat is included with All-Access. You can still send Andrew a question from any DPE Question Bank item.'
          : 'AI study chat with real CFI follow-up, included with All-Access.',
        status: 'unavailable', statusLabel: 'All-Access', meta: null, progress: null,
        target: { type: 'none' }, ctaLabel: null
      };
    }

    return [
      {
        id: 'acs-mastery', name: 'ACS Mastery',
        description: 'Evidence from your practice answers, organized by FAA ACS task.',
        status: acs.state === 'locked' ? 'locked' : acs.state === 'unavailable' ? 'unavailable' : 'available',
        statusLabel: acs.state === 'locked' ? 'Locked · Checkride Prep' : acs.state === 'unavailable' ? 'Unavailable' : 'Available',
        meta: acsMeta,
        progress: acs.state === 'in_progress' ? { value: acs.strong, max: acs.assessable, label: 'ACS tasks with strong evidence' } : null,
        target: gatedTarget('progress'), ctaLabel: unlocked ? 'Open Readiness & Analytics' : 'See what\'s included'
      },
      {
        id: 'systems-lab', name: 'Interactive Systems Lab',
        description: 'Hands-on aircraft systems simulations with a self-check.',
        status: 'available', statusLabel: 'Free · Available', meta: labMeta, progress: null,
        target: { type: 'href', value: '/systems-lab/' }, ctaLabel: 'Open Systems Lab'
      },
      {
        id: 'dpe-question-bank', name: 'DPE Question Bank',
        description: 'Oral-exam questions with model answers and what the DPE is evaluating.',
        status: gatedStatus, statusLabel: gatedLabel, meta: dpeMeta,
        progress: unlocked && input.dpeTotal ? { value: input.dpeStudied || 0, max: input.dpeTotal, label: 'questions marked studied' } : null,
        target: gatedTarget('dpe-library'), ctaLabel: unlocked ? 'Open Question Bank' : 'See what\'s included'
      },
      askTile,
      {
        id: 'daily-plan', name: 'Daily Training Plan',
        description: 'Today\'s tasks, built from your training data.',
        status: 'available', statusLabel: 'Available',
        meta: plan.total ? plan.label + ' today' : 'Not started today',
        progress: plan.total ? { value: plan.done, max: plan.total, label: 'of today\'s tasks done' } : null,
        target: { type: 'anchor', value: 'flightPlanTasks' }, ctaLabel: 'View today\'s tasks'
      }
    ];
  }

  var ApexCommandCenter = {
    STAGE_LABELS: STAGE_LABELS,
    stageLabel: stageLabel,
    firstNameOf: firstNameOf,
    welcomeHeading: welcomeHeading,
    onboardingState: onboardingState,
    summarizeTasks: summarizeTasks,
    selectFlightPlanAction: selectFlightPlanAction,
    acsMasteryState: acsMasteryState,
    readinessState: readinessState,
    checkrideLabel: checkrideLabel,
    planProgressState: planProgressState,
    trainingTools: trainingTools
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ApexCommandCenter;
  } else {
    root.ApexCommandCenter = ApexCommandCenter;
  }
})(typeof window !== 'undefined' ? window : this);
