// LAB004 candidate page wiring. Preview hosts only, sign-in and Systems Lab entitlement required.
// Deliberately not in content/labs.json: nothing here saves progress or writes analytics.
import { requireSession } from './lib/shell.js';
import { isPreviewHost } from './lib/release.js';
import { createGuide, createQuiz } from './lib/lesson.js';
import { createDiagnose } from './lib/diagnose.js';
import { initialState, reduce, view, stateRows, INDICATION_TEXT } from './lib/ignition-sim.js';
import { createDiagram } from './lib/ignition-diagram.js';

const $ = (sel) => document.querySelector(sel);
const el = (tag, textContent, cls) => { const e = document.createElement(tag); e.textContent = textContent; if (cls) e.className = cls; return e; };
const json = async (name) => {
  const r = await fetch(`/systems-lab/content/${name}`);
  if (!r.ok) throw new Error(`${name} ${r.status}`);
  return r.json();
};

const FAULTS = [
  ['Left magneto: no output', 'magneto', 'L', 'failed'], ['Right magneto: no output', 'magneto', 'R', 'failed'],
  ['Left P-lead open', 'pLead', 'L', 'open'], ['Right P-lead open', 'pLead', 'R', 'open'],
  ...[1, 2, 3, 4].flatMap((c) => ['L', 'R'].flatMap((s) => [
    [`Cylinder ${c}, ${s === 'L' ? 'left' : 'right'} path: fouled plug`, 'path', `${c}${s}`, 'fouled'],
    [`Cylinder ${c}, ${s === 'L' ? 'left' : 'right'} path: lead fault`, 'path', `${c}${s}`, 'leadFault'],
  ])),
];

async function main() {
  // Fail closed anywhere that is not a local or branch-preview host, before any content is fetched.
  if (!isPreviewHost(location.hostname)) { $('#lab-gate').textContent = 'This lab has not been released.'; return; }
  if (!(await requireSession('systems-lab', 'systems_lab'))) return;

  const [lesson, dxFile, claims] = await Promise.all([json('ignition-lesson.json'), json('ignition-diagnose.json'), json('ignition-claims.json')]);
  let state = initialState();
  let mode = 'system';
  let eventIndex = -1;

  const diagram = createDiagram($('#diagram'), lesson.components, selectPart);

  function render() {
    const v = view(state);
    diagram.render(mode, v, { source: $('#source-select').value, cylinder: Number($('#cyl-select').value), event: eventIndex < 0 ? null : lesson.events[eventIndex] });
    $('#indication').textContent = `Switch ${v.switch}. ${INDICATION_TEXT[v.indication]}.${v.roughOnBoth ? ' Rough even on BOTH.' : ''}`;
    $('#hazard').hidden = !v.hotMagneto;
    $('#state-rows').replaceChildren(...stateRows(v).map(([k, val]) => {
      const tr = document.createElement('tr');
      const th = el('th', k); th.scope = 'row';
      tr.append(th, el('td', val));
      return tr;
    }));
    document.querySelectorAll('[data-switch]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.switch === v.switch)));
    $('#btn-rotate').disabled = v.engine === 'running';
    $('#btn-start').disabled = v.engine === 'running';
  }
  const dispatch = (...actions) => { state = actions.reduce(reduce, state); render(); };

  function setView(next) {
    mode = next;
    document.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === mode)));
    render();
  }

  function selectPart(id) {
    const c = lesson.components.find((x) => x.id === id);
    $('#part-select').value = c ? id : '';
    diagram.select(c ? id : null);
    if (!c) { $('#part-info').replaceChildren(); return; }
    $('#part-info').replaceChildren(el('h3', c.name), el('p', c.function), el('p', `Limitation: ${c.limitation}`),
      el('p', `Basis: ${c.basis}. Claims: ${c.claims.join(', ')} (see the claim list below).`, 'ig-note'));
    // On Explore the details live in the side panel; other modes stay where they are.
  }

  function resetEvents() { eventIndex = -1; $('#event-text').textContent = ''; }

  // Explore
  document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
  document.querySelectorAll('[data-switch]').forEach((b) => b.addEventListener('click', () => dispatch({ type: 'switch', position: b.dataset.switch })));
  FAULTS.forEach(([label], i) => $('#fault-select').add(new Option(label, String(i))));
  $('#btn-fault').addEventListener('click', () => {
    const [, target, id, value] = FAULTS[Number($('#fault-select').value)];
    dispatch({ type: 'fault', target, id, value });
  });
  $('#btn-clear').addEventListener('click', () => dispatch({ type: 'clear' }));
  $('#btn-start').addEventListener('click', () => dispatch({ type: 'start' }));
  $('#btn-rotate').addEventListener('click', () => dispatch({ type: 'rotateProp' }));
  $('#btn-reset').addEventListener('click', () => { resetEvents(); selectPart(''); dispatch({ type: 'reset' }); });
  $('#source-select').addEventListener('change', render);
  $('#cyl-select').addEventListener('change', render);
  function showEvent(i) {
    eventIndex = i;
    const v = view(state);
    const source = $('#source-select').value;
    const e = lesson.events[i];
    // Rotation needs a turning engine; electrical events also need a magneto that is not grounded or failed.
    const happens = v.rotation && (e.lane === 'mechanical' || v.sources[source].live);
    $('#event-text').textContent = happens ? `${e.title} (${e.lane}): ${e.text}`
      : `${e.title}: does not happen now, because this magneto is not ${v.rotation ? 'producing' : 'turning'}.`;
    setView('cutaway');
  }
  $('#btn-event').addEventListener('click', () => showEvent((eventIndex + 1) % lesson.events.length));
  $('#btn-replay').addEventListener('click', () => showEvent(0));
  lesson.components.forEach((c) => $('#part-select').add(new Option(c.name, c.id)));
  $('#part-select').addEventListener('change', (e) => selectPart(e.target.value));

  // Learn: every step replays its actions from a reset, so Back and Replay are deterministic.
  const guide = createGuide($('#guide'), lesson.guided, {
    objectives: lesson.guided.objectives,
    runActions: (actions) => { resetEvents(); dispatch(...actions); },
    setFocus: (keys) => diagram.highlight(keys),
    onStep: (i) => setView(lesson.guided.steps[i].view),
  });
  $('#guide').addEventListener('guide-done', () => selectTab('check', true));

  $('#quiz-intro').textContent = lesson.quiz.intro;
  createQuiz($('#quiz'), lesson.quiz);

  createDiagnose($('#diagnose'), dxFile, {
    setup: (scenario) => { resetEvents(); setView('system'); dispatch(...scenario.setup); },
  });

  // Tabs
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  function selectTab(name, focus = false) {
    for (const t of tabs) {
      const on = t.id === `t-${name}`;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      $(`#p-${t.id.slice(2)}`).hidden = !on;
      if (on && focus) t.focus();
    }
    // The schematic is not shown during the knowledge check, so it cannot answer questions.
    $('#stage').hidden = name === 'check';
    diagram.highlight([]);
    resetEvents();
    if (name === 'learn') { setView('system'); guide.show(guide.index); }
    else if (name !== 'check') { dispatch({ type: 'reset' }); setView('system'); }
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => selectTab(t.id.slice(2)));
    t.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      const to = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : step ? (i + step + tabs.length) % tabs.length : null;
      if (to === null) return;
      e.preventDefault();
      selectTab(tabs[to].id.slice(2), true);
    });
  });

  $('#lab-disclaimer').textContent = lesson.disclaimer;
  $('#claim-list').replaceChildren(...claims.claims.map((c) => el('li', `${c.id} [${c.state}] ${c.text} (${claims.sources[c.source]}; ${c.locator})`)),
    ...claims.blocked.map((b) => el('li', `${b.id} [blocked] ${b.topic}: ${b.reason}`)));

  render();
  $('#lab-gate').hidden = true;
  $('#main').hidden = false;
  document.body.dataset.ready = 'true';
  window.APEX_IGNITION = Object.freeze({ view: () => view(state) });
}

main().catch((error) => {
  console.error(error);
  $('#lab-gate').hidden = false;
  $('#lab-gate').textContent = 'This lab could not be loaded.';
});
