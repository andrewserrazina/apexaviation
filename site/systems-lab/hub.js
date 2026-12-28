// Systems Lab hub (v0.2): the destination behind the portal's "Systems Lab" menu entry.
// Everything shown comes from content/labs.json and the member's saved progress. Nothing is estimated: no
// percentages, completion counts or achievements that the data does not support.
import { requireSession, loadRegistry } from './lib/shell.js';
import { currentContext, labIsLinked, modeIsVisible, visibleModes } from './lib/release.js';
import { loadAllProgress, learningLevels } from './lib/progress.js';
import { labTracker } from './lib/track.js';

const $ = (id) => document.getElementById(id);
function h(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null) e.append(c);
  return e;
}

const MODE_HASH = { explore: 'explore', learn: 'learn', check: 'check', diagnose: 'diagnose' };

/** Pure: everything the hub renders, from the registry, saved progress and the scenario ids per lab. */
export function buildHubModel(registry, progress, ctx, scenarioIds = {}) {
  const labs = registry.labs.map((lab) => {
    const linked = labIsLinked(lab, ctx);
    const modes = visibleModes(lab, ctx);
    const ids = modes.includes('diagnose') ? scenarioIds[lab.id] || [] : [];
    const levels = learningLevels({ labId: lab.id, lessonId: lab.modes.learn?.lesson || 'guided', scenarioIds: ids }, progress);
    return { lab, linked, modes, levels, steps: lab.modes.learn?.steps || null };
  });
  const shown = labs.filter((l) => l.linked);
  // Continue learning: the most recent lab with an unfinished guided lesson, else one with an untaken check.
  const byRecent = [...shown].filter((l) => l.levels.lastActivity).sort((a, b) => b.levels.lastActivity.localeCompare(a.levels.lastActivity));
  let next = null;
  for (const l of byRecent) {
    if (l.levels.lessonStep != null && !l.levels.completion) { next = { lab: l, mode: 'learn', text: `Resume the guided lesson at step ${l.levels.lessonStep + 1} of ${l.steps}` }; break; }
    if (l.levels.completion && !l.levels.knowledge.passed && l.modes.includes('check')) { next = { lab: l, mode: 'check', text: 'Take the knowledge check' }; break; }
  }
  const challenges = shown.flatMap((l) => (l.modes.includes('diagnose') ? [l] : []));
  return { labs: shown, unlisted: labs.filter((l) => !l.linked), next, challenges, planned: registry.planned || [] };
}

export function lessonStatus(l) {
  if (l.levels.completion) return 'Complete';
  if (l.levels.lessonStep != null) return `In progress: step ${l.levels.lessonStep + 1} of ${l.steps}`;
  return 'Not started';
}
export function checkStatus(k) {
  if (k.passed) return 'Passed';
  if (k.attempts) return `Attempted (${k.attempts} ${k.attempts === 1 ? 'try' : 'tries'})`;
  return 'Not taken';
}

function labCard(l) {
  const { lab } = l;
  return h('li', { class: 'hub-lab' },
    h('div', { class: 'hub-lab__head' },
      h('span', { class: 'hub-lab__num' }, `Lab ${lab.number}`),
      lab.status === 'released' ? null : h('span', { class: 'lab-tab__chip' }, 'Prototype')),
    h('h3', { class: 'hub-lab__title' }, h('a', { href: lab.href }, lab.title)),
    h('p', { class: 'hub-lab__summary' }, lab.summary),
    h('p', { class: 'hub-lab__config' }, lab.configuration),
    h('ul', { class: 'hub-modes', role: 'list', 'aria-label': `${lab.title} learning modes` },
      ...l.modes.map((m) => h('li', {}, h('a', { class: 'hub-mode', href: `${lab.href}#${MODE_HASH[m]}` },
        h('strong', {}, lab.modes[m].label), lab.modes[m].status === 'draft' ? ' (draft)' : '', h('small', {}, lab.modes[m].detail))))),
    h('p', { class: 'hub-lab__status' }, h('span', {}, `Guided lesson: ${lessonStatus(l)}`), h('span', {}, `Knowledge check: ${checkStatus(l.levels.knowledge)}`)),
    h('p', { class: 'hub-lab__acs' }, `ACS: ${lab.acs.map((a) => `${a.code} ${a.title}`).join(' · ')}`));
}

function progressTable(model, signedIn) {
  if (!signedIn) return h('p', { class: 'hub-note' }, 'Sign in on the live site to save and see your progress. (Local preview: nothing is saved.)');
  const anyDiagnose = model.labs.some((l) => l.modes.includes('diagnose'));
  return h('table', { class: 'hub-progress' },
    h('caption', { class: 'sr-only' }, 'Your Systems Lab progress by lab'),
    h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Lab'), h('th', { scope: 'col' }, 'Explored'), h('th', { scope: 'col' }, 'Guided lesson'),
      h('th', { scope: 'col' }, 'Knowledge check'), anyDiagnose ? h('th', { scope: 'col' }, 'Scenarios interpreted') : null)),
    h('tbody', {}, ...model.labs.map((l) => h('tr', {},
      h('th', { scope: 'row' }, l.lab.title),
      h('td', {}, l.levels.exposure ? 'Yes' : 'Not yet'),
      h('td', {}, lessonStatus(l)),
      h('td', {}, checkStatus(l.levels.knowledge)),
      anyDiagnose ? h('td', {}, l.modes.includes('diagnose') ? `${l.levels.application.interpreted} of ${l.levels.application.available}` : '—') : null))));
}

async function boot() {
  if (!(await requireSession('systems-lab', 'systems_lab'))) return;
  const ctx = currentContext();
  const registry = await loadRegistry();
  const scenarioIds = {};
  await Promise.all(registry.labs.filter((lab) => labIsLinked(lab, ctx) && modeIsVisible(lab.modes.diagnose, ctx)).map((lab) =>
    fetch(lab.modes.diagnose.content).then((r) => r.json()).then((f) => { scenarioIds[lab.id] = f.scenarios.map((s) => s.id); }).catch(() => {})));
  const progress = await loadAllProgress();
  const model = buildHubModel(registry, progress, ctx, scenarioIds);

  $('labs').replaceChildren(...model.labs.map(labCard));
  $('progress-body').replaceChildren(progressTable(model, progress.signedIn));
  if (model.next) {
    $('continue').hidden = false;
    const { lab } = model.next.lab;
    $('continue-body').replaceChildren(h('a', { class: 'hub-continue', href: `${lab.href}#${MODE_HASH[model.next.mode]}` },
      h('strong', {}, lab.title), h('span', {}, model.next.text), h('span', { 'aria-hidden': 'true' }, '→')));
  }
  if (model.challenges.length) {
    $('challenges').hidden = false;
    $('challenges-list').replaceChildren(...model.challenges.map((l) => h('li', {},
      h('a', { class: 'hub-mode', href: `${l.lab.href}#diagnose` }, h('strong', {}, l.lab.title),
        h('small', {}, `${l.levels.application.available} scenarios · ${l.levels.application.interpreted} interpreted`)))));
  }
  // Unlisted candidate labs and planned labs: named, never linked.
  $('planned').replaceChildren(
    ...model.unlisted.map((l) => h('li', { class: 'hub-planned__item' }, h('strong', {}, `Lab ${l.lab.number}: ${l.lab.title}`), h('span', {}, 'In technical review'))),
    ...model.planned.map((p) => h('li', { class: 'hub-planned__item' }, h('strong', {}, `Lab ${p.number}: ${p.title}`), h('span', {}, `${p.stage}. ${p.summary}`))));

  $('lab-gate').remove();
  $('main').hidden = false;
  labTracker.once('systems_lab_hub_viewed', {});
  document.body.dataset.ready = 'true';
  window.APEX_HUB = { model };
}

if (typeof document !== 'undefined' && document.getElementById('labs')) {
  boot().catch((e) => { console.error(e); const g = $('lab-gate'); if (g) g.textContent = 'The Systems Lab could not load. Please refresh, or go back to the portal.'; });
}
