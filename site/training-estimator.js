import { courses, estimate, rental, instruction } from './training-cost.mjs';

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const money = cents => usd.format(cents / 100);
const fields = {
  dual: 'Flight with instructor',
  rentalOnly: 'Aircraft only',
  ground: 'Ground instruction',
};

function mount(panel) {
  // Only static labels and course constants enter the template.
  panel.innerHTML = `
    <h2 id="estimate-heading">Estimate your flight training cost</h2>
    <p>Proposed Austin rates · $${rental}/hr wet aircraft rental + $${instruction}/hr instruction
      ($${rental + instruction}/hr together). Rates are pending final confirmation.</p>
    <label>Training program
      <select>${Object.entries(courses).map(([id, course]) =>
        `<option value="${id}">${course.name}</option>`).join('')}</select>
    </label>
    <p><strong>FAA minimums</strong> · <a class="tc-rule"></a><br>
      <span class="tc-minimum"></span> Other requirements apply. Review your logbook with an instructor.</p>
    <div class="tc-plan">
      <strong>Apex syllabus budget</strong>
      <p class="tc-budget"></p>
      <span class="tc-note"></span>
    </div>
    <h3>Plan your remaining hours</h3>
    <p id="tc-help">Start with the syllabus or enter just the hours you expect to pay for.
      Count each flight hour once. Enter 0–1,000 hours with up to two decimal places.</p>
    <div class="tc-fields">${Object.entries(fields).map(([key, label]) =>
      `<label>${label}<input type="number" min="0" max="1000" step="0.01" required
        inputmode="decimal" name="${key}" aria-describedby="tc-help"></label>`).join('')}
    </div>
    <button type="button">Reset to syllabus hours</button>
    <div class="tc-summary" role="status" aria-atomic="true"></div>
    <p>Planning estimate only. Progress, scheduling gaps and weather can change your hours.
      Excludes tests, examiner fees, medical certification, equipment and insurance.</p>
    <a class="btn btn--primary" href="/#waitlist">Join the waitlist</a>`;

  const find = selector => panel.querySelector(selector);
  const program = find('select');
  const inputs = [...panel.querySelectorAll('input')];
  const summary = find('.tc-summary');

  function update() {
    const hours = {};
    const errors = [];
    for (const input of inputs) {
      hours[input.name] = input.valueAsNumber;
      input.setAttribute('aria-invalid', String(!input.validity.valid));
      if (!input.validity.valid) errors.push(fields[input.name]);
    }
    const result = estimate(hours);
    if (!result || errors.length) {
      summary.textContent = 'Check ' + errors.join(', ') + '. Enter 0–1,000 hours with up to two decimal places.';
      return;
    }
    summary.replaceChildren();
    for (const [label, cents] of [
      ['Aircraft rental', result.aircraft],
      ['Flight instruction', result.flightInstruction],
      ['Ground instruction', result.groundInstruction],
      ['Your estimate', result.total],
    ]) {
      const row = document.createElement('div');
      const value = document.createElement('strong');
      value.textContent = money(cents);
      row.append(label, value);
      summary.append(row);
    }
  }

  function reset() {
    const course = courses[program.value];
    const { section, paragraph, dual, rentalOnly, ground } = course;
    find('.tc-rule').href = `https://www.ecfr.gov/current/title-14/section-${section}#p-${section}(${paragraph})`;
    find('.tc-rule').textContent = `14 CFR § ${section}(${paragraph})`;
    find('.tc-minimum').textContent = course.minimum;
    find('.tc-budget').textContent =
      `${dual + rentalOnly} flight hours + ${ground} ground hours · ${money(estimate(course).total)}`;
    find('.tc-note').textContent = course.assumption;
    for (const input of inputs) input.value = course[input.name];
    update();
  }

  program.value = panel.dataset.course;
  program.addEventListener('change', reset);
  find('button').addEventListener('click', reset);
  for (const input of inputs) input.addEventListener('input', update);
  reset();
}

mount(document.querySelector('#training-cost'));
