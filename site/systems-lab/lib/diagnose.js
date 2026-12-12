// Diagnose mode: scenario-based application exercises, rendered from content/<lab>-diagnose.json
// (schema apex.systems-lab-diagnose/1, docs/systems-lab-v0.2/LEARNING_FRAMEWORK.md). No scenario text lives here.
//
// Each scenario: setup actions that drive the lab's own simulator, observations the student reads, then one or
// more reasoning steps. Every choice carries a verdict:
//   best       - the most appropriate interpretation or action from the evidence given
//   plausible  - reasonable but less supported, or premature without more information
//   incorrect  - contradicted by the evidence
// A step is passed only with the "best" choice. Feedback explains every choice, so a student who picks a
// plausible answer learns what further evidence would separate the possibilities.
//
// Scores are computed in the browser: they are SELF-CHECKS, never ACS evidence, and never feed readiness.

export const VERDICTS = Object.freeze(['best', 'plausible', 'incorrect']);

/** Pure: grade a scenario. `answers` maps step id -> choice id. */
export function evaluateScenario(scenario, answers = {}) {
  const results = scenario.steps.map((step) => {
    const answered = Object.prototype.hasOwnProperty.call(answers, step.id);
    const choice = answered ? step.choices.find((c) => c.id === answers[step.id]) : null;
    const verdict = choice ? choice.verdict : null;
    return { id: step.id, answered: !!choice, correct: verdict === 'best', verdict };
  });
  const score = results.filter((r) => r.correct).length;
  return { score, total: results.length, passed: score === results.length, complete: results.every((r) => r.answered), results };
}

/** Pure: read a dotted path from an object ("indicated.asi_kt"). */
export function readPath(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

/** Pure: does a state satisfy an observation check? Used by tests to prove every observation the text claims
 *  is what the simulator actually shows. Check forms:
 *    { metric, op, value }            metric compared with a constant
 *    { metric, op, ref, margin = 0 }  metric compared with another metric (+ margin)
 *    { metric, eq }                   equality (strings, booleans)
 *  op: '>' | '<' | '~' (within margin, default 1). */
export function checkObservation(state, check) {
  const a = readPath(state, check.metric);
  if ('eq' in check) return a === check.eq;
  const b = 'ref' in check ? readPath(state, check.ref) : check.value;
  const m = check.margin ?? (check.op === '~' ? 1 : 0);
  if (typeof a !== 'number' || typeof b !== 'number') return false;
  if (check.op === '>') return a > b + m;
  if (check.op === '<') return a < b - m;
  if (check.op === '~') return Math.abs(a - b) <= m;
  throw new Error(`unknown op ${check.op}`);
}

/** Pure: structural validation of a diagnose file. Returns a list of problems (empty = valid). */
export function validateDiagnoseFile(file, { componentIds = [] } = {}) {
  const errs = [];
  const need = (cond, msg) => { if (!cond) errs.push(msg); };
  need(file.schema === 'apex.systems-lab-diagnose/1', 'schema must be apex.systems-lab-diagnose/1');
  need(typeof file.lab === 'string' && file.lab, 'lab id required');
  need(['draft', 'candidate', 'released'].includes(file.status), 'status must be draft|candidate|released');
  need(file.review && typeof file.review.status === 'string', 'review.status required');
  need(Array.isArray(file.scenarios) && file.scenarios.length > 0, 'scenarios required');
  const ids = new Set();
  for (const s of file.scenarios || []) {
    const at = `scenario ${s.id}`;
    need(s.id && !ids.has(s.id), `${at}: unique id required`); ids.add(s.id);
    for (const k of ['title', 'objective', 'configuration', 'initial_conditions']) need(typeof s[k] === 'string' && s[k].length > 10, `${at}: ${k} required`);
    need(typeof s.simulated === 'boolean', `${at}: simulated must be true or false`);
    need(Array.isArray(s.acs) && s.acs.length > 0, `${at}: acs mapping required`);
    need(Array.isArray(s.sources) && s.sources.length > 0, `${at}: sources required`);
    need(Array.isArray(s.limitations) && s.limitations.length > 0, `${at}: limitations required`);
    need(Array.isArray(s.observations) && s.observations.length > 0, `${at}: observations required`);
    if (s.simulated) need(s.observations.some((o) => o.check), `${at}: a simulated scenario needs at least one machine-checked observation`);
    need(s.debrief && ['distinguish', 'safety'].every((k) => typeof s.debrief[k] === 'string'), `${at}: debrief.distinguish and debrief.safety required`);
    need(Array.isArray(s.steps) && s.steps.length > 0, `${at}: steps required`);
    for (const st of s.steps || []) {
      need(st.id && st.prompt, `${at}: step id and prompt required`);
      need(Array.isArray(st.choices) && st.choices.length >= 3, `${at}/${st.id}: at least three choices`);
      need((st.choices || []).filter((c) => c.verdict === 'best').length === 1, `${at}/${st.id}: exactly one best choice`);
      for (const c of st.choices || []) {
        need(VERDICTS.includes(c.verdict), `${at}/${st.id}/${c.id}: verdict must be best|plausible|incorrect`);
        need(typeof c.feedback === 'string' && c.feedback.length > 20, `${at}/${st.id}/${c.id}: feedback must explain the choice`);
      }
    }
    for (const cid of s.highlight || []) need(!componentIds.length || componentIds.includes(cid), `${at}: unknown component ${cid}`);
  }
  return errs;
}

// ------------------------------------------------------------------------------------------- UI
function h(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null) e.append(c);
  return e;
}

// replaceChildren() turns null into the text "null": always drop empty slots first.
const fill = (el, ...kids) => el.replaceChildren(...kids.flat().filter((k) => k != null && k !== false));

const VERDICT_TEXT = { best: 'Best answer.', plausible: 'Reasonable, but not the best answer from this evidence.', incorrect: 'Not supported by the evidence.' };

/**
 * Scenario picker + runner.
 *   setup(scenario)   applies the scenario's actions to the lab simulator (and returns when it is ready)
 *   onStart(s)        called when a scenario opens
 *   onComplete(s, r)  called once per finished attempt with evaluateScenario()'s result
 *   status(id)        optional: 'passed' | 'attempted' | null, for the list badges (real saved progress only)
 */
export function createDiagnose(root, file, { setup, onStart, onComplete, status = () => null } = {}) {
  const list = h('ul', { class: 'dx-list', role: 'list' });
  const runner = h('div', { class: 'dx-run', hidden: true });
  root.append(
    h('p', { class: 'dx-intro' }, file.intro),
    h('p', { class: 'dx-review' }, h('span', { class: 'dx-chip' }, file.status === 'released' ? 'Reviewed' : 'Draft'), ' ', file.review.status),
    list, runner);

  function renderList() {
    list.replaceChildren(...file.scenarios.map((s, i) => {
      const st = status(s.id);
      return h('li', { class: 'dx-item' },
        h('button', { type: 'button', class: 'dx-open', onclick: () => open(s), 'aria-describedby': `dx-obj-${s.id}` },
          h('span', { class: 'dx-n' }, `${i + 1}`),
          h('span', { class: 'dx-item__text' }, h('strong', {}, s.title), h('small', { id: `dx-obj-${s.id}` }, s.objective)),
          st ? h('span', { class: `dx-badge dx-badge--${st}` }, st === 'passed' ? 'Interpreted' : 'Attempted') : null));
    }));
  }

  async function open(s) {
    list.hidden = true;
    runner.hidden = false;
    runner.replaceChildren(h('p', { class: 'dx-loading', role: 'status' }, 'Setting up the scenario…'));
    if (s.simulated) await setup?.(s);
    onStart?.(s);
    const answers = {};
    const back = h('button', { type: 'button', class: 'lab-btn lab-btn--ghost', onclick: close }, '← All scenarios');
    const title = h('h3', { class: 'dx-title', tabindex: '-1' }, s.title);
    const form = h('form', { class: 'dx-form', novalidate: true });
    s.steps.forEach((st, si) => {
      const fb = h('div', { class: 'dx-feedback', id: `${s.id}-${st.id}-fb`, hidden: true, 'aria-live': 'polite' });
      form.append(h('fieldset', { class: 'quiz__q', 'aria-describedby': `${s.id}-${st.id}-fb` },
        h('legend', {}, h('span', { class: 'quiz__n' }, `${si + 1}.`), ' ', st.prompt),
        ...st.choices.map((c) => h('label', { class: 'quiz__choice' },
          h('input', { type: 'radio', name: `${s.id}-${st.id}`, value: c.id, onchange: () => { answers[st.id] = c.id; } }),
          h('span', {}, c.text))),
        fb));
    });
    const result = h('div', { class: 'dx-result', role: 'status', 'aria-live': 'polite', tabindex: '-1' });
    const submit = h('button', { type: 'submit', class: 'lab-btn lab-btn--primary' }, 'Check my reasoning');
    const retry = h('button', { type: 'button', class: 'lab-btn lab-btn--ghost', hidden: true }, 'Try again');
    form.append(h('div', { class: 'quiz__actions' }, submit, retry), result);

    fill(runner, 
      h('div', { class: 'dx-head' }, back),
      title,
      h('p', { class: 'dx-objective' }, h('strong', {}, 'Objective: '), s.objective),
      h('dl', { class: 'dx-setup' },
        h('dt', {}, 'Configuration'), h('dd', {}, s.configuration),
        h('dt', {}, 'Initial conditions'), h('dd', {}, s.initial_conditions)),
      s.simulated ? null : h('p', { class: 'dx-note' }, 'Described scenario: the lab model shows normal operation for reference; this condition is not simulated.'),
      h('h4', { class: 'dx-h4' }, 'What you observe'),
      h('ul', { class: 'dx-obs' }, ...s.observations.map((o) => h('li', {}, o.text))),
      form);

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const r = evaluateScenario(s, answers);
      if (!r.complete) { result.textContent = 'Answer every question first.'; result.className = 'dx-result dx-result--retry'; return; }
      for (const st of s.steps) {
        const c = st.choices.find((x) => x.id === answers[st.id]);
        const best = st.choices.find((x) => x.verdict === 'best');
        const fb = form.querySelector(`#${CSS.escape(`${s.id}-${st.id}-fb`)}`);
        fb.hidden = false;
        fb.className = `dx-feedback dx-feedback--${c.verdict}`;
        fill(fb, 
          h('p', {}, h('strong', {}, VERDICT_TEXT[c.verdict]), ' ', c.feedback),
          c.verdict === 'best' ? null : h('p', {}, h('strong', {}, 'Best answer: '), `${best.text}. ${best.feedback}`));
        form.querySelectorAll(`input[name="${s.id}-${st.id}"]`).forEach((i) => { i.disabled = true; });
      }
      result.className = `dx-result ${r.passed ? 'dx-result--pass' : 'dx-result--retry'}`;
      fill(result, 
        h('p', {}, h('strong', {}, `${r.score} of ${r.total} best answers. `), r.passed ? 'You interpreted the evidence well.' : 'Read the feedback, then try again.'),
        h('h4', { class: 'dx-h4' }, 'Debrief'),
        h('p', {}, h('strong', {}, 'Telling the possibilities apart: '), s.debrief.distinguish),
        h('p', {}, h('strong', {}, 'Safety: '), s.debrief.safety),
        s.debrief.procedures ? h('p', {}, h('strong', {}, 'Procedures: '), s.debrief.procedures) : null,
        h('p', { class: 'dx-sources' }, h('strong', {}, 'Sources: '), s.sources.join('; ')),
        h('p', { class: 'dx-limits' }, h('strong', {}, 'Model limits: '), s.limitations.join(' ')));
      submit.hidden = true;
      retry.hidden = false;
      onComplete?.(s, r);
      result.focus();
    });
    retry.addEventListener('click', () => open(s));
    title.focus();
  }

  function close() {
    runner.hidden = true;
    runner.replaceChildren();
    list.hidden = false;
    renderList();
    list.querySelector('button')?.focus();
  }

  renderList();
  return { open: (id) => open(file.scenarios.find((s) => s.id === id)), close, refresh: renderList };
}
