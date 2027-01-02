// Systems Lab 003: exterior and cutaway drawings of the representative carburetor, as an SVG string.
// Pure (no DOM), so the same function draws the in-page diagram, the no-WebGL fallback and the review artifacts.
// Presentation attributes are inline so a saved .svg renders on its own. Shapes are schematic, not any real model.
// Words come from content/carburetion.json; state comes from carb-sim.js derive().

const C = {
  navy: '#0B1F3A', deep: '#071427', gold: '#F4B400', white: '#FFFFFF', light: '#F5F7FA', dark: '#2D3748',
  metal: '#8d9bb0', metalLight: '#c9d3e0', air: '#6fc3ff', heat: '#ff9b54', fuel: '#3fd0b0', ice: '#e8f6ff',
};

/** Float linkage in drawing units: hinge, float centre and needle contact point along the arm. */
export const LINKAGE = Object.freeze({ pivotX: 188, restY: 232, floatX: 94, needleX: 167 });

/** Where each numbered pin sits. Exterior shows only parts with something visible from outside. */
export const CUTAWAY_PINS = Object.freeze({
  'air-inlet': [128, 418], 'carb-heat': [255, 466], venturi: [330, 268], 'discharge-nozzle': [236, 330],
  throttle: [330, 122], 'float-chamber': [24, 318], float: [76, 300], 'needle-seat': [112, 214],
  mixture: [185, 382], outlet: [338, 44],
});
/** Pins that sit clear of a small part point to it with a line ending here. */
const LEADERS = Object.freeze({ 'discharge-nozzle': [238, 272], float: [84, 258], 'needle-seat': [163, 213] });
export const EXTERIOR_PINS = Object.freeze({
  'air-inlet': [128, 418], 'carb-heat': [255, 466], throttle: [370, 122], 'float-chamber': [62, 262],
  mixture: [90, 372], outlet: [338, 44],
});

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const n = (v) => Math.round(v * 10) / 10;
export const throttleAngle = (throttle) => 10 + throttle * 72;          // drawing angle only: 0 = across the bore

const part = (id, selected, body) => `<g data-part="${id}"${selected === id ? ' data-selected="true"' : ''}>${body}</g>`;
const edge = (id, selected, normal = C.metalLight) => `stroke="${selected === id ? C.gold : normal}" stroke-width="${selected === id ? 4 : 2}"`;
const flow = (d, color, strength, kind) => (strength <= 0 ? '' : `<path class="carb-flow" data-flow="${kind}" d="${d}" fill="none" stroke="${color}" stroke-width="${n(2 + strength * 5)}" stroke-linecap="round" stroke-dasharray="10 14" opacity="${n(0.45 + strength * 0.5)}" pointer-events="none"/>`);
const label = (text, x, y, color, anchor = 'middle') => `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="13" font-weight="700" letter-spacing="0.5" fill="${color}" pointer-events="none">${esc(text)}</text>`;

const defs = `<defs>
<linearGradient id="cb-cyl" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#4b5a72"/><stop offset="0.35" stop-color="${C.metalLight}"/><stop offset="0.7" stop-color="${C.metal}"/><stop offset="1" stop-color="#3a475c"/></linearGradient>
<linearGradient id="cb-box" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${C.metal}"/><stop offset="1" stop-color="#384459"/></linearGradient>
<pattern id="cb-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0 V7" stroke="${C.dark}" stroke-width="2.5"/></pattern>
</defs>`;

function cutaway(v, content, selected) {
  const { inputs } = v;
  const names = content.ui.diagramLabels;
  const running = v.engine !== 'stopped';
  const air = inputs.carbHeat ? C.heat : C.air;
  const airStrength = running ? v.airflow : 0;
  const fuelStrength = Math.min(1, v.fuelFlow);
  const ang = throttleAngle(inputs.throttle);
  // Rigid linkage: the float rides the surface and the needle follows the arm near the hinge.
  const drop = Math.min(90, (1 - v.level) * 200);
  const surface = LINKAGE.restY + drop;
  const gap = drop * (LINKAGE.pivotX - LINKAGE.needleX) / (LINKAGE.pivotX - LINKAGE.floatX);
  const tip = 332 - (1 - inputs.mixture) * 20;
  const out = [];

  out.push(part('air-inlet', selected, `<path d="M150 390 H208 V450 H150 Z" fill="${C.deep}" ${edge('air-inlet', selected)}/>
<path d="M158 398 v44 M168 398 v44 M178 398 v44" stroke="${C.metal}" stroke-width="3"/>`));
  out.push(part('carb-heat', selected, `<path d="M208 380 H302 V450 H208 Z" fill="${C.deep}" ${edge('carb-heat', selected)}/>
<path d="M302 390 H360 V450 H302 Z" fill="${C.deep}" ${edge('carb-heat', selected, C.heat)}/>
<circle cx="376" cy="420" r="15" fill="${C.dark}" stroke="${C.heat}" stroke-width="4"/>
<path d="M366 398 q10 -8 20 0 M366 442 q10 8 20 0" fill="none" stroke="${C.heat}" stroke-width="3"/>
<path d="M255 446 L${inputs.carbHeat ? '208 396' : '302 396'}" stroke="${C.gold}" stroke-width="7" stroke-linecap="round"/>
<circle cx="255" cy="446" r="5" fill="${C.gold}"/>`));

  // Passage walls (hatched where cut), narrowed at the venturi.
  const wall = (id, d) => `<path d="${d}" fill="url(#cb-cyl)" ${edge(id, selected)}/><path d="${d}" fill="url(#cb-hatch)" opacity="0.6" pointer-events="none"/>`;
  out.push(`<path d="M210 52 H300 V380 H210 Z" fill="${C.deep}"/>`);
  out.push(wall('outlet', 'M196 52 H210 V380 H196 Z') + wall('outlet', 'M300 52 H314 V380 H300 Z'));
  out.push(part('outlet', selected, `<path d="M190 36 H320 V52 H190 Z" fill="url(#cb-cyl)" ${edge('outlet', selected)}/>
<circle cx="200" cy="44" r="4" fill="${C.dark}"/><circle cx="310" cy="44" r="4" fill="${C.dark}"/>`));
  out.push(part('venturi', selected, wall('venturi', 'M210 226 C210 248 232 250 232 270 C232 290 210 300 210 326 Z') + wall('venturi', 'M300 226 C300 248 278 250 278 270 C278 290 300 300 300 326 Z')));

  out.push(flow(inputs.carbHeat ? 'M356 420 H290 Q262 420 262 384 V340' : 'M152 420 H220 Q248 420 248 384 V340', air, airStrength, 'air'));
  out.push(flow('M255 340 V60', air, airStrength, 'air'));
  if (running) {
    // Static arrowheads show direction even when animation is off.
    out.push(`<path d="M246 206 l9 -11 l9 11 M246 92 l9 -11 l9 11 M246 356 l9 -11 l9 11 ${inputs.carbHeat ? 'M330 411 l-11 9 l11 9' : 'M178 411 l11 9 l-11 9'}" fill="none" stroke="${C.white}" stroke-width="3" stroke-linecap="round" pointer-events="none"/>`);
  }

  out.push(part('float-chamber', selected, `<path d="M40 200 H196 V344 H40 Z" fill="${C.deep}" ${edge('float-chamber', selected)}/>
<path d="M42 ${n(surface)} H194 V342 H42 Z" fill="${C.fuel}" opacity="0.55"/>`));
  const needleColor = selected === 'needle-seat' ? C.gold : C.white;
  out.push(part('needle-seat', selected, `<path d="M8 176 H167 V200" fill="none" stroke="${C.fuel}" stroke-width="9"/>
<path d="M155 200 H161 V208 H155 Z M173 200 H179 V208 H173 Z" fill="${selected === 'needle-seat' ? C.gold : C.metalLight}"/>
<path d="M167 ${n(202 + gap)} L175 ${n(218 + gap)} H159 Z" fill="${needleColor}"/>
<path d="M167 ${n(218 + gap)} V${n(232 + gap)}" stroke="${needleColor}" stroke-width="4"/>`));
  out.push(part('float', selected, `<path d="M${LINKAGE.floatX} ${n(surface)} L${LINKAGE.pivotX} ${LINKAGE.restY}" stroke="${C.metalLight}" stroke-width="4"/><circle cx="${LINKAGE.pivotX}" cy="${LINKAGE.restY}" r="5" fill="${C.metalLight}"/>
<rect x="58" y="${n(surface - 14)}" width="72" height="28" rx="12" fill="url(#cb-box)" ${edge('float', selected)}/>`));

  // Fuel passage from the bottom of the chamber up to the nozzle in the venturi.
  out.push(`<path d="M150 344 V318 H218 V284 L246 268" fill="none" stroke="${C.deep}" stroke-width="13"/>`);
  out.push(flow('M150 340 V318 H218 V284 L246 268', C.fuel, fuelStrength, 'fuel'));
  out.push(part('discharge-nozzle', selected, `<path d="M228 280 L250 260" stroke="${selected === 'discharge-nozzle' ? C.gold : C.metalLight}" stroke-width="6" stroke-linecap="round"/>
${flow('M252 256 Q262 220 254 180 M252 256 Q242 225 246 190', C.fuel, fuelStrength * 0.6, 'spray')}`));
  out.push(part('mixture', selected, `<path d="M185 ${n(tip)} L192 ${n(tip + 16)} V${n(tip + 22)} H178 V${n(tip + 16)} Z" fill="${selected === 'mixture' ? C.gold : C.white}"/>
<path d="M185 ${n(tip + 22)} V370" stroke="${C.metalLight}" stroke-width="4"/>`));

  out.push(part('throttle', selected, `<g transform="rotate(${n(-ang)} 255 122)"><rect x="211" y="117" width="88" height="10" rx="4" fill="${selected === 'throttle' ? C.gold : C.light}"/></g>
<circle cx="255" cy="122" r="6" fill="${C.dark}" stroke="${C.light}" stroke-width="2"/>`));

  if (v.ice > 0.02) {
    const w = n(2 + v.ice * 22);
    const blob = n(3 + v.ice * 18);
    out.push(`<g data-ice="true" fill="${C.ice}" opacity="0.92" pointer-events="none">
<path d="M232 246 q${w} 10 ${w} 24 q0 16 ${-w} 26 q-5 -24 0 -50 Z"/>
<path d="M278 246 q${-w} 10 ${-w} 24 q0 16 ${w} 26 q5 -24 0 -50 Z"/>
<circle cx="212" cy="130" r="${blob}"/><circle cx="298" cy="130" r="${blob}"/></g>`);
  }

  out.push(label(names.filtered, 168, 472, C.air));
  out.push(label(names.heated, 340, 472, C.heat));
  out.push(label(names.outlet, 255, 24, C.light));
  out.push(label(names.fuel, 8, 162, C.fuel, 'start'));
  return out.join('\n');
}

function exterior(v, content, selected) {
  const { inputs } = v;
  const names = content.ui.diagramLabels;
  const ang = throttleAngle(inputs.throttle);
  return [
    part('air-inlet', selected, `<path d="M150 390 H210 V450 H150 Z" fill="url(#cb-box)" ${edge('air-inlet', selected)}/><path d="M158 398 v44 M168 398 v44 M178 398 v44 M188 398 v44 M198 398 v44" stroke="${C.dark}" stroke-width="3"/>`),
    part('carb-heat', selected, `<path d="M208 374 H304 V456 H208 Z" fill="url(#cb-box)" ${edge('carb-heat', selected)}/><path d="M304 392 H362 V448 H304 Z" fill="url(#cb-cyl)" ${edge('carb-heat', selected, C.heat)}/>
<circle cx="376" cy="420" r="17" fill="url(#cb-cyl)" stroke="${C.heat}" stroke-width="3"/><path d="M366 406 v28 M376 403 v34 M386 406 v28" stroke="${C.heat}" stroke-width="2"/>
<path d="M255 426 L${inputs.carbHeat ? '226 392' : '284 392'}" stroke="${C.gold}" stroke-width="7" stroke-linecap="round"/><circle cx="255" cy="426" r="6" fill="${C.light}"/>`),
    part('outlet', selected, `<path d="M186 34 H324 V56 H186 Z" fill="url(#cb-cyl)" ${edge('outlet', selected)}/><circle cx="198" cy="45" r="5" fill="${C.dark}"/><circle cx="312" cy="45" r="5" fill="${C.dark}"/>`),
    `<path d="M200 56 H310 V180 Q322 210 318 240 V346 Q312 364 306 374 H204 Q198 364 192 346 V240 Q190 210 200 180 Z" fill="url(#cb-cyl)" stroke="${C.metalLight}" stroke-width="2"/>
<path d="M200 96 H310 M196 340 H314" stroke="${C.dark}" stroke-width="2"/>`,
    part('float-chamber', selected, `<path d="M52 196 H200 V330 Q194 350 176 352 H80 Q56 348 52 326 Z" fill="url(#cb-box)" ${edge('float-chamber', selected)}/>
<path d="M52 214 H200" stroke="${C.metalLight}" stroke-width="3"/><circle cx="64" cy="205" r="4" fill="${C.light}"/><circle cx="188" cy="205" r="4" fill="${C.light}"/>
<path d="M114 352 H138 V366 H114 Z" fill="${C.metal}" stroke="${C.dark}" stroke-width="2"/>
<path d="M10 178 H167 V196" fill="none" stroke="${C.fuel}" stroke-width="10"/><path d="M155 184 H179 V196 H155 Z" fill="${C.metalLight}"/>`),
    part('mixture', selected, `<g transform="rotate(${n(-50 + inputs.mixture * 100)} 100 340)"><path d="M100 340 V384" stroke="${selected === 'mixture' ? C.gold : C.light}" stroke-width="9" stroke-linecap="round"/></g><circle cx="100" cy="340" r="9" fill="${C.dark}" stroke="${C.light}" stroke-width="2"/>`),
    part('throttle', selected, `<g transform="rotate(${n(-ang)} 310 122)"><path d="M310 122 H352" stroke="${selected === 'throttle' ? C.gold : C.light}" stroke-width="9" stroke-linecap="round"/></g><circle cx="310" cy="122" r="9" fill="${C.dark}" stroke="${C.light}" stroke-width="2"/>`),
    label(names.filtered, 168, 472, C.air), label(names.heated, 340, 472, C.heat), label(names.outlet, 255, 24, C.light), label(names.fuel, 8, 162, C.fuel, 'start'),
  ].join('\n');
}

/**
 * @param view     derive() result from carb-sim.js
 * @param content  content/carburetion.json
 * @param opts     mode 'cutaway' | 'exterior', selected part id, legend (adds readings and part names under the
 *                 drawing, for saved artifacts)
 */
export function carbSvg(view, content, { mode = 'cutaway', selected = null, legend = false } = {}) {
  if (mode !== 'cutaway' && mode !== 'exterior') throw new Error(`unknown view ${mode}`);
  const pins = mode === 'cutaway' ? CUTAWAY_PINS : EXTERIOR_PINS;
  const body = (mode === 'cutaway' ? cutaway : exterior)(view, content, selected);
  const marks = Object.entries(pins).map(([id, [x, y]]) => {
    const on = selected === id;
    const to = mode === 'cutaway' && LEADERS[id];
    const leader = to ? `<path d="M${x} ${y} L${to[0]} ${to[1]}" stroke="${C.gold}" stroke-width="1.5" pointer-events="none"/><circle cx="${to[0]}" cy="${to[1]}" r="3" fill="${C.gold}" pointer-events="none"/>` : '';
    return part(id, selected, `${leader}<circle cx="${x}" cy="${y}" r="22" fill="transparent"/><circle cx="${x}" cy="${y}" r="${on ? 15 : 13}" fill="${on ? C.gold : C.navy}" stroke="${C.gold}" stroke-width="2"/>
<text x="${x}" y="${y + 5}" text-anchor="middle" font-size="14" font-weight="700" fill="${on ? C.navy : C.white}">${content.components[id].number}</text>`);
  }).join('\n');

  // The selected part's name, on the drawing itself, in the clear space at the upper left.
  const chosen = selected && content.components[selected];
  const caption = chosen ? `<g data-caption="true" pointer-events="none"><rect x="6" y="78" width="188" height="28" rx="8" fill="${C.gold}"/>
<text x="100" y="96" text-anchor="middle" font-size="12" font-weight="700" fill="${C.navy}">${esc(`${chosen.number}. ${chosen.name}`)}</text></g>` : '';
  // "ICE" beside the venturi whenever there is any to show.
  const iceNote = mode === 'cutaway' && view.ice > 0.02 ? label(content.readouts.ice.label.toUpperCase(), 356, 226, C.ice) : '';

  let height = 490;
  let extra = '';
  if (legend) {
    const read = ['airflow', 'fuelFlow', 'needle', 'mixtureBand', 'airPath', 'heatSupply', 'ice', 'rpmTrend', 'engine']
      .map((k) => `${content.readouts[k].label}: ${content.readouts[k].values[view.words[k]]}`);
    const parts = Object.keys(pins).sort((a, b) => content.components[a].number - content.components[b].number)
      .map((id) => `${content.components[id].number}. ${content.components[id].name}`);
    const column = (items, y) => items.map((t, i) => `<text x="14" y="${y + i * 18}" font-size="12" fill="${C.light}">${esc(t)}</text>`).join('');
    const readY = 512 + parts.length * 18 + 12;
    const foot = readY + read.length * 18 + 8;
    extra = `${column(parts, 512)}${column(read, readY)}
<text x="14" y="${foot}" font-size="11" fill="${C.gold}">${esc(content.ui.candidateBanner)}</text>
<text x="14" y="${foot + 16}" font-size="10" fill="${C.metalLight}">Representative teaching model. Not any particular carburetor or aircraft.</text>`;
    height = foot + 28;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 ${height}" role="img" aria-label="${esc(content.ui.diagramAlt)}" font-family="Inter, system-ui, sans-serif">
${defs}
<rect x="0" y="0" width="400" height="${height}" rx="14" fill="${C.navy}"/>
${body}
${marks}
${iceNote}
${caption}
${extra}
</svg>`;
}
