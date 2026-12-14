import {
  courses, requirements, illustrations, allowances, preset, budget, rental, instruction,
} from './training-cost.mjs';

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const money = cents => usd.format((cents === 0 ? 0 : cents) / 100);
const hours = value => Number(value.toFixed(2));
const panel = document.querySelector('#training-cost');
const find = selector => panel.querySelector(selector);
const ranges = { private: [80, 30, 60], instrument: [65, 50, 45], commercial: [80, 200, 50] };
const services = { private: 'Private Pilot Training', instrument: 'Instrument Rating', commercial: 'Commercial Pilot' };
const expenseLimits = [500, 2000, 500, 2000, 1000, 1500, 6000];

// Templates contain only internal labels, presets and numeric values.
panel.innerHTML = `
  <h2 id="estimate-heading">Estimate your flight training cost</h2>
  <p>Choose your program and adjust your hours to estimate your training investment.</p>
  <div class="tc-fields">
    <label>Training program<select id="tc-program">${Object.entries(courses).map(([id, course]) =>
      `<option value="${id}">${course.name}</option>`).join('')}</select></label>
  </div>
  <div class="tc-live" role="status" aria-atomic="true"></div>
  <div class="tc-controls"></div>
  <div class="tc-summary"></div>
  <div class="tc-actions">
    <a class="btn btn--primary" href="/#waitlist">Request My Personalized Training Plan</a>
  </div>
  <details class="tc-advanced" id="tc-advanced">
    <summary>Advanced planning options</summary>
    <label>Starting point<select id="tc-scenario">
      <option value="apex">Apex syllabus</option>
      <option value="faa">FAA minimum illustration</option>
      <option value="personal">Personalized remaining training</option>
    </select></label>
    <p>Changing program or starting point resets the estimate.</p>
    <div class="tc-extra-controls"></div>
    <details class="tc-requirements"><summary>Training requirements and assumptions</summary><div class="tc-plan"></div></details>
    <div class="tc-secondary-actions">
      <button type="button" id="tc-copy">Copy estimate</button>
      <button type="button" id="tc-print">Print estimate</button>
    </div>
    <p>The waitlist receives your selected program only. Copy your estimate to share it during follow-up.</p>
  </details>
  <button type="button" id="tc-reset">Reset estimate</button>
  <div id="tc-feedback" role="status"></div>
  <textarea aria-label="Estimate to copy" readonly hidden></textarea>`;

const program = find('#tc-program');
const scenario = find('#tc-scenario');
const live = find('.tc-live');
const summary = find('.tc-summary');
const controls = find('.tc-controls');
const extraControls = find('.tc-extra-controls');
const advanced = find('#tc-advanced');
const feedback = find('#tc-feedback');
const copy = find('#tc-copy');
const print = find('#tc-print');
let plan;
let interaction;

function track(action) {
  window.apexTrack?.('training_estimator_' + action, { program: program.value, scenario: scenario.value });
}

function field(key, label, value, limit, max = 1000) {
  const id = 'tc-' + key;
  return `<div class="tc-pair">
    <label id="${id}-label" for="${id}">${label}</label>
    <input type="number" id="${id}" name="${key}" min="0" max="${max}" step="0.01"
      aria-describedby="tc-help" inputmode="decimal" required value="${value}">
    <input type="range" aria-labelledby="${id}-label" min="0" max="${limit}"
      data-limit="${limit}" step="0.01" value="${value}">
  </div>`;
}

function render() {
  clearTimeout(interaction);
  const id = program.value;
  const course = courses[id];
  const [dual, solo, ground] = ranges[id];
  const personal = scenario.value === 'personal';
  const { section, paragraph } = course;
  const subpart = { private: 'E', instrument: 'B', commercial: 'F' }[id];
  plan = preset(id, scenario.value);
  find('.tc-plan').innerHTML = `
    <strong>Selected FAA minimums</strong> ·
    <a class="tc-rule" href="https://www.ecfr.gov/current/title-14/chapter-I/subchapter-D/part-61/subpart-${subpart}/section-${section}">14 CFR § ${section}(${paragraph})</a>
    <p>${course.minimum}</p>
    <strong>Apex syllabus budget</strong>
    <p class="tc-budget">${course.dual + course.rentalOnly} flight + ${course.ground} ground hours</p>
    ${course.assumption}
    <p>We budget all scheduled ground time, including briefings, at the instruction rate. Confirm separate billing with Apex.</p>
    ${id === 'commercial' ? '§ 61.129(a)(3)(ii) requires 10 hours of qualifying complex, turbine-powered or technically advanced airplane (TAA) training. Apex aircraft qualification is unconfirmed.' : ''}
    <p class="tc-example">${scenario.value === 'faa' ? illustrations[id].note +
      ' This flight-only illustration omits ground costs. It is not a minimum price.' : ''}</p>`;

  controls.innerHTML = `
    <p id="tc-help">Slide or type your hours (up to two decimal places).</p>
    <div class="tc-fields tc-main-hours">
      <div>${field('dual', 'Dual aircraft', plan.dual, dual)}<small>${rental + instruction}/hr · Aircraft + instructor</small></div>
      <div>${field('rentalOnly', 'Aircraft only', plan.rentalOnly, solo)}<small>${rental}/hr · Fuel included</small></div>
      <div>${field('ground', 'Ground instruction', plan.ground, ground)}<small>${instruction}/hr · Includes planned briefings</small></div>
    </div>`;
  extraControls.innerHTML = `
    <p>Count each flight once. Enter remaining hours separately from logged experience.</p>
    ${id === 'commercial' ? `<p>Within dual, set aside specialty hours for an outside provider. Enter their full flight charge under expenses.</p>
      ${field('specialHours', 'Specialty hours within dual', plan.specialHours, 20)}` : ''}
    ${id === 'instrument' ? `<p>Of the flights above, how many hours will qualify? These can overlap. Zero leaves credit unassigned.</p>
      <div class="tc-fields">
        ${field('plannedInstrument', 'Planned instrument', plan.plannedInstrument, 50)}
        ${field('plannedXC', 'Planned cross-country PIC', plan.plannedXC, 50)}
      </div>` : ''}
    <div class="tc-fields">
      ${field('reserve', 'Contingency (% of Apex)', 0, 30, 100)}
      ${field('weekly', 'Flight hours/week (0 skips)', 0, 15, 100)}
    </div>
    <div class="tc-experience" ${personal ? '' : 'hidden'}>
      <h3>Experience already logged · hours</h3>
      <p>Use qualifying time confirmed by your instructor. Enter your remaining plan separately above.</p>
      <div class="tc-fields">${Object.entries(requirements[id]).map(([key, [label, target]]) =>
        field(key, label, plan.prior[key], target, 50000)).join('')}</div>
    </div>
    <details class="tc-expenses">
      <summary>Additional expenses · USD</summary>
      <p>Unverified planning allowances. Leave costs already included at zero. Exclude any briefing fees already counted under ground.</p>
      <div class="tc-fields">${Object.entries(allowances).map(([key, label], i) =>
        field(key, label, 0, expenseLimits[i], 100000)).join('')}</div>
    </details>`;
  update();
}

function row(label, value) {
  return `<div><span>${label}</span><strong>${value}</strong></div>`;
}

function review(id, result) {
  const { gaps, hours: flight } = result;
  const notes = [];
  if (scenario.value !== 'apex') {
    const deficits = Object.entries(gaps).map(([key, gap]) =>
      requirements[id][key][0] + ' ' + gap + ' h');
    notes.push('Logbook gaps before planned flights · ' + deficits.join(' · ') +
      '. Categories can overlap. No hours are added automatically.');
    const missing = (target, planned, label) => {
      if (target > planned) notes.push(`${hours(target - planned)} h ${label} beyond this plan.`);
    };
    if (id === 'instrument') {
      missing(gaps.instrument, plan.plannedInstrument, 'instrument');
      missing(gaps.xc, plan.plannedXC, 'cross-country PIC');
      missing(gaps.cfii, Math.min(plan.plannedInstrument, plan.dual), 'minimum CFII shortfall');
      notes.push('Confirm CFII time and airplane cross-country credit separately.');
    } else {
      missing(gaps.total, flight, 'total flight');
      if (id === 'private') {
        missing(gaps.priorDual, plan.dual, 'dual');
        missing(gaps.solo, plan.rentalOnly, 'solo if all aircraft-only time is solo');
      } else {
        missing(gaps.specialty, plan.specialHours, 'specialty training');
        missing(gaps.pic, flight, 'minimum PIC shortfall');
        missing(gaps.xc, flight, 'minimum cross-country PIC shortfall');
        missing(gaps.instrument, plan.dual, 'minimum instrument training shortfall');
        notes.push('Confirm PIC, cross-country and instrument credit within planned flights.');
      }
    }
  } else {
    notes.push('Core syllabus only. Select personalized training to check prior experience. Extra time building and any unmet requirements are unpriced.');
  }
  if (plan.specialHours && !plan.expenses.specialFee) notes.push(`${plan.specialHours} specialty hours await a separate quote.`);
  if (!plan.ground) notes.push('Ground training is unpriced.');
  const omitted = Object.keys(allowances).filter(key => !plan.expenses[key]);
  if (omitted.length) notes.push('No allowance if needed · ' + omitted.map(key => allowances[key]).join(', ') + '.');
  return notes.map(note => `<li>${note}</li>`).join('');
}

function update() {
  feedback.textContent = '';
  find('textarea').hidden = true;
  const result = budget(program.value, plan);
  const invalid = [...panel.querySelectorAll('input[type=number]')].filter(input => !input.validity.valid);
  copy.disabled = print.disabled = !result || invalid.length > 0;
  if (copy.disabled) {
    if (invalid.some(input => extraControls.contains(input)) || !result && !invalid.length) advanced.open = true;
    summary.textContent = invalid.length ? invalid.map(input =>
      `${input.labels[0].textContent} requires 0–${input.max} with up to two decimal places.`).join(' ') :
      'Check overlapping hours. Logged subsets must fit their totals, specialty hours must fit dual, and planned credits must fit flight hours.';
    live.textContent = invalid.length > 1 ? 'Check the highlighted inputs.' : summary.textContent;
    return;
  }
  const { apex, external, contingency, total, weeks, average } = result;
  const timeline = weeks > 104
    ? `At ${plan.weekly} flight hours/week, this plan spans more than two years of flying. Increase weekly flight hours for a more practical planning timeline. The estimated investment is unchanged; no completion date is promised.`
    : weeks ? `At ${plan.weekly} flight hours/week, allow about ${weeks} flying week(s), averaging ${money(average)}/week across priced items. Weather, maintenance, proficiency and examiner availability can extend training. No completion date is promised.` : '';
  const reviewOpen = find('.tc-review')?.open || false;
  summary.innerHTML = `
    <p class="tc-total-label">Estimated training investment · priced items</p>
    <strong class="tc-total">${money(total)}</strong>
    <p>${result.hours} aircraft hours · ${plan.ground} ground hours</p>
    ${plan.specialHours && !plan.expenses.specialFee ? `<p class="tc-essential">${plan.specialHours} specialty flight hours require a separate quote and are excluded from this total.</p>` : ''}
    ${plan.specialHours && plan.expenses.specialFee ? `<p>${plan.specialHours} specialty flight hours include your outside expense allowance.</p>` : ''}
    ${scenario.value === 'faa' ? '<p class="tc-essential">Flight-only FAA illustration, not a minimum price. Ground training is excluded.</p>' : !plan.ground ? '<p class="tc-essential">Ground instruction is not included.</p>' : ''}
    <p class="tc-disclosure">Proposed rates; actual costs vary with training progress. Unentered third-party costs, extra training and applicable taxes are not included. Confirm rates and briefing charges with Apex.</p>
    ${row('Apex wet rental', money(apex.aircraft))}
    ${row('Flight instruction', money(apex.flightInstruction))}
    ${row('Ground instruction', money(apex.groundInstruction))}
    ${contingency ? row(`Contingency (${plan.reserve}%)`, money(contingency)) : ''}
    ${Object.entries(plan.expenses).filter(([, value]) => value).map(([key, value]) =>
      row(allowances[key], money(Math.round(value * 100)))).join('')}
    <p>${timeline}</p>
    <details class="tc-review" ${reviewOpen ? 'open' : ''}>
      <summary>Estimate details and eligibility notes</summary>
      <p>${courses[program.value].name} · ${scenario.selectedOptions[0].textContent} · ${plan.dual} dual + ${plan.rentalOnly} aircraft only</p>
      ${row('Apex training subtotal', money(apex.total))}
      ${row('Third-party allowances', money(external))}
      ${program.value === 'instrument' ? `<p>Planned credit · ${plan.plannedInstrument} instrument + ${plan.plannedXC} cross-country PIC (may overlap)</p>` : ''}
      ${scenario.value === 'faa' ? `<p>${illustrations[program.value].note} Flight only. Ground costs excluded.</p>` : ''}
    ${scenario.value === 'personal' ? `<p>Prior experience · ${Object.entries(plan.prior).map(([key, value]) =>
      requirements[program.value][key][0] + ' ' + value + ' h').join(' · ')}</p>` : ''}
    <h3>Unpriced items and experience review</h3>
    <ul>${review(program.value, result)}</ul>
    <p>This estimate cannot establish checkride eligibility. Review your logbook and plan with an instructor.</p>
    </details>`;
  live.textContent = 'Estimated investment for priced items ' + money(total);
}

panel.addEventListener('input', event => {
  const pair = event.target.closest('.tc-pair');
  if (!pair) return;
  const [number, slider] = pair.querySelectorAll('input');
  if (event.target === slider) number.value = slider.value;
  const value = number.valueAsNumber;
  number.setAttribute('aria-invalid', String(!number.validity.valid));
  if (number.validity.valid) {
    if (event.target === number) slider.max = Math.max(Number(slider.dataset.limit), value);
    slider.value = value;
  }
  const key = number.name;
  if (Object.hasOwn(plan.expenses, key)) plan.expenses[key] = value;
  else if (Object.hasOwn(plan.prior, key)) plan.prior[key] = value;
  else {
    plan[key] = value;
    if (!['weekly', 'reserve'].includes(key) && scenario.value !== 'personal') {
      scenario.value = 'personal';
      find('.tc-experience').hidden = false;
      find('.tc-example').textContent = '';
    }
  }
  update();
  clearTimeout(interaction);
  if (!copy.disabled) interaction = setTimeout(() => track('interaction'), 500);
});

program.value = panel.dataset.course;
program.onchange = () => {
  scenario.value = 'apex';
  render();
  track('program_selected');
};
scenario.onchange = () => {
  render();
  track('preset_selected');
};
find('#tc-reset').onclick = () => {
  scenario.value = 'apex';
  advanced.open = false;
  render();
};
copy.onclick = async () => {
  const details = find('.tc-review');
  const wasOpen = details?.open;
  if (details) details.open = true;
  const text = 'Apex Aviation · Proposed rates $185 wet / $70 instruction\n' + summary.innerText;
  if (details) details.open = wasOpen;
  try {
    await navigator.clipboard.writeText(text);
    feedback.textContent = 'Estimate copied.';
    track('copied');
  } catch {
    const area = find('textarea');
    area.value = text;
    area.hidden = false;
    area.select();
    feedback.textContent = 'Copy the selected estimate manually.';
  }
};
let printReviewOpen;
window.addEventListener('beforeprint', () => {
  const details = find('.tc-review');
  if (details) { printReviewOpen = details.open; details.open = true; }
});
window.addEventListener('afterprint', () => {
  const details = find('.tc-review');
  if (details && printReviewOpen !== undefined) details.open = printReviewOpen;
});
print.onclick = () => {
  track('printed');
  window.print();
};
find('.tc-actions a').onclick = () => {
  track('plan_clicked');
  try { sessionStorage.setItem('apex_training_interest', services[program.value]); } catch {}
};
render();
const observer = new IntersectionObserver(entries => {
  if (entries.some(entry => entry.isIntersecting)) {
    observer.disconnect();
    track('viewed');
  }
});
observer.observe(panel);
