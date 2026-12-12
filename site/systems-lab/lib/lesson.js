// Guided scenario and knowledge check, rendered from the lesson JSON (content/pitot-static-lesson.json).
// No lesson text lives in this file.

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

/** Guided lesson (Learn mode), shared by every lab. `runActions(actions)` applies a step's actions to the
 *  simulator; `setFocus(keys)` highlights instruments or parts. Optional:
 *    objectives  string[] shown above the steps (from content/labs.json)
 *    onStep(i)   called after each step is shown (progress saving; i is 0-based)
 *    finishLabel text of the last step's button
 *  Returns { show(index), index, count }. The student controls pacing: nothing advances on a timer. */
export function createGuide(root, guided, { runActions, setFocus = () => {}, objectives = [], onStep, finishLabel = 'Take the knowledge check' }) {
  let index = 0;
  if (objectives.length) {
    root.append(h('details', { class: 'guide__objectives', open: true },
      h('summary', {}, 'Learning objectives'),
      h('ul', {}, ...objectives.map((o) => h('li', {}, o)))));
  }
  const title = h('h3', { class: 'guide__title', tabindex: '-1' });
  const body = h('p', { class: 'guide__body' });
  const explainBtn = h('button', { type: 'button', class: 'lab-btn lab-btn--ghost', 'aria-expanded': 'false',
    'aria-controls': 'guide-explain' }, 'What happened?');
  const explain = h('p', { class: 'guide__explain', id: 'guide-explain', hidden: true });
  const replay = h('button', { type: 'button', class: 'lab-btn lab-btn--ghost' }, 'Replay step');
  const back = h('button', { type: 'button', class: 'lab-btn lab-btn--ghost' }, 'Back');
  const next = h('button', { type: 'button', class: 'lab-btn lab-btn--primary' }, 'Next');
  const progress = h('div', { class: 'guide__progress', role: 'progressbar', 'aria-valuemin': '1',
    'aria-valuemax': String(guided.steps.length) }, h('span'));
  root.append(
    h('p', { class: 'guide__intro' }, guided.intro),
    progress,
    h('div', { class: 'guide__card', 'aria-live': 'polite' }, title, body, h('div', { class: 'guide__row' }, explainBtn, replay), explain),
    h('div', { class: 'guide__nav' }, back, next),
  );
  explainBtn.addEventListener('click', () => {
    const open = explain.hidden;
    explain.hidden = !open;
    explainBtn.setAttribute('aria-expanded', String(open));
  });
  replay.addEventListener('click', () => runActions(guided.steps[index].actions));
  back.addEventListener('click', () => show(index - 1, true));
  next.addEventListener('click', () => (index < guided.steps.length - 1 ? show(index + 1, true) : root.dispatchEvent(new CustomEvent('guide-done'))));

  function show(i, moveFocus = false) {
    index = Math.max(0, Math.min(guided.steps.length - 1, i));
    const s = guided.steps[index];
    title.textContent = s.title;
    body.textContent = s.body;
    explain.textContent = s.explain;
    explain.hidden = true;
    explainBtn.setAttribute('aria-expanded', 'false');
    back.disabled = index === 0;
    next.textContent = index === guided.steps.length - 1 ? finishLabel : 'Next';
    progress.setAttribute('aria-valuenow', String(index + 1));
    progress.setAttribute('aria-label', `Step ${index + 1} of ${guided.steps.length}`);
    progress.firstChild.style.width = `${((index + 1) / guided.steps.length) * 100}%`;
    runActions(s.actions);
    setFocus(s.watch || []);
    if (moveFocus) title.focus();
    onStep?.(index);
  }
  return { show, get index() { return index; }, count: guided.steps.length };
}

/** Pure scoring, shared by the UI and the tests. */
export function scoreQuiz(quiz, answers) {
  const results = quiz.questions.map(q => ({ id: q.id, correct: answers[q.id] === q.answer, answered: q.id in answers }));
  const score = results.filter(r => r.correct).length;
  return { score, total: quiz.questions.length, passed: score >= quiz.pass_score, results };
}

export function createQuiz(root, quiz, { onResult } = {}) {
  const answers = {};
  const form = h('form', { class: 'quiz', novalidate: true });
  quiz.questions.forEach((q, qi) => {
    const fb = h('p', { class: 'quiz__feedback', id: `${q.id}-fb`, hidden: true, 'aria-live': 'polite' });
    const fs = h('fieldset', { class: 'quiz__q', 'aria-describedby': `${q.id}-fb` },
      h('legend', {}, h('span', { class: 'quiz__n' }, `${qi + 1}.`), ' ', q.prompt),
      ...q.choices.map(c => h('label', { class: 'quiz__choice' },
        h('input', { type: 'radio', name: q.id, value: c.id, onchange: () => { answers[q.id] = c.id; } }),
        h('span', {}, c.text))),
      fb);
    form.append(fs);
  });
  const result = h('div', { class: 'quiz__result', role: 'status', 'aria-live': 'polite' });
  const submit = h('button', { type: 'submit', class: 'lab-btn lab-btn--primary' }, 'Check my answers');
  const retry = h('button', { type: 'button', class: 'lab-btn lab-btn--ghost', hidden: true }, 'Try again');
  form.append(h('div', { class: 'quiz__actions' }, submit, retry), result);
  root.append(form);

  form.addEventListener('submit', e => {
    e.preventDefault();
    const r = scoreQuiz(quiz, answers);
    for (const q of quiz.questions) {
      const ok = answers[q.id] === q.answer;
      const fb = form.querySelector(`#${q.id}-fb`);
      fb.hidden = false;
      fb.className = `quiz__feedback ${ok ? 'quiz__feedback--ok' : 'quiz__feedback--no'}`;
      const right = q.choices.find(c => c.id === q.answer).text;
      fb.textContent = `${ok ? 'Correct.' : `Not quite. The answer is "${right}".`} ${q.feedback} (${q.source})`;
      form.querySelectorAll(`input[name="${q.id}"]`).forEach(i => { i.disabled = true; });
    }
    const passMsg = quiz.pass_message || 'Nice work. You can read a pitot-static failure from the instruments.';
    const retryMsg = quiz.retry_message || 'Review the guided scenario and try again.';
    result.textContent = `You scored ${r.score} of ${r.total}. ${r.passed ? passMsg : retryMsg}`;
    if (typeof onResult === 'function') onResult(r);
    result.className = `quiz__result ${r.passed ? 'quiz__result--pass' : 'quiz__result--retry'}`;
    submit.hidden = true;
    retry.hidden = false;
    result.focus?.();
  });
  retry.addEventListener('click', () => {
    form.querySelectorAll('input').forEach(i => { i.disabled = false; i.checked = false; });
    form.querySelectorAll('.quiz__feedback').forEach(f => { f.hidden = true; });
    for (const k of Object.keys(answers)) delete answers[k];
    result.textContent = '';
    submit.hidden = false;
    retry.hidden = true;
    form.querySelector('input')?.focus();
  });
}
