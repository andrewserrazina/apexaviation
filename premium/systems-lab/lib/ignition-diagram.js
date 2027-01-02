// LAB004 candidate: original SVG schematics (system, cutaway, exterior). Representative only: no manufacturer
// geometry, no FAA or vendor figures. State is always shown in words and line style, never by colour alone.
// Also the accessible fallback's companion: every fact drawn here is in stateRows() (lib/ignition-sim.js).

const NS = 'http://www.w3.org/2000/svg';

function s(tag, attrs = {}, ...children) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...children.flat().filter((c) => c != null));
  return e;
}
const text = (x, y, str, cls = 'ig-label', anchor = 'middle') => s('text', { x, y, class: cls, 'text-anchor': anchor }, str);
const rect = (x, y, width, height, cls, rx = 6) => s('rect', { x, y, width, height, rx, class: cls });
const path = (d, cls) => s('path', { d, class: cls });

export function createDiagram(root, components, onSelect) {
  const byId = Object.fromEntries(components.map((c) => [c.id, c]));
  let highlighted = [];
  let selected = null;

  // A selectable part: pointer, Enter or Space.
  const part = (id, ...kids) => {
    const g = s('g', { class: 'ig-part', 'data-part': id, tabindex: '0', role: 'button', 'aria-label': byId[id].name }, ...kids);
    g.addEventListener('click', () => onSelect(id));
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(id); } });
    return g;
  };
  const svg = (label, height, ...kids) => s('svg', { viewBox: `0 0 360 ${height}`, class: 'ig-svg', role: 'group', 'aria-label': label }, ...kids);

  function system(v) {
    const out = [];
    out.push(part('battery', rect(8, 8, 92, 42, 'ig-box ig-box--dim'), text(54, 26, 'Battery'), text(54, 42, 'not connected', 'ig-small')));
    out.push(part('switch', rect(122, 8, 116, 42, 'ig-box'), text(180, 26, 'Switch'), text(180, 43, v.switch, 'ig-strong')));

    for (const [src, x, mx] of [['L', 8, 40], ['R', 288, 320]]) {
      const st = v.sources[src];
      const grounded = st.reason === 'grounded-by-switch';
      const open = st.pLead === 'open';
      // P-lead from under the switch to the magneto, routed clear of the (unconnected) battery box.
      const from = src === 'L' ? 150 : 210;
      out.push(part(`plead${src}`,
        path(`M${from} 50 V64 H${mx} V84`, `ig-plead${grounded ? ' ig-plead--grounded' : ''}${open ? ' ig-plead--open' : ''}`),
        open ? path(`M${mx - 8} 68 l16 10 M${mx + 8} 68 l-16 10`, 'ig-break') : null,
        text(src === 'L' ? 54 : 306, 77, open ? 'OPEN' : grounded ? 'GROUNDED' : 'P-lead', 'ig-small', src === 'L' ? 'start' : 'end')));
      const status = st.reason === 'failed' ? 'FAILED' : grounded ? 'OFF' : st.reason === 'open-p-lead' ? 'LIVE!' : v.rotation ? 'firing' : 'ready';
      out.push(part(`mag${src}`,
        rect(x, 84, 64, 62, `ig-box ig-mag${st.live ? ' ig-mag--live' : ' ig-box--dim'}`, 14),
        text(x + 32, 104, src === 'L' ? 'Left' : 'Right'), text(x + 32, 119, 'magneto', 'ig-small'), text(x + 32, 137, status, 'ig-strong')));
    }

    const leads = [];
    const plugs = [];
    v.cylinders.forEach((c, i) => {
      const y = 166 + i * 68;
      out.push(rect(132, y, 96, 52, `ig-box${c.sparks === 0 && v.rotation ? ' ig-box--dead' : ''}`), text(180, y + 22, `Cylinder ${c.cyl}`), text(180, y + 40, `${c.sparks} of 2 sparks`, 'ig-small'));
      for (const [src, busX, plugX] of [['L', 40 + i * 9, 118], ['R', 320 - i * 9, 242]]) {
        const p = c[src];
        leads.push(path(`M${busX} 146 V${y + 26} H${plugX}`, `ig-lead ig-lead--${src}${p.spark ? ' ig-lead--on' : ''}${p.path === 'leadFault' ? ' ig-lead--fault' : ''}`));
        plugs.push(s('g', { class: `ig-plug${p.spark ? ' ig-plug--spark' : ''}` },
          s('circle', { cx: plugX, cy: y + 26, r: 11 }),
          text(plugX, y + 31, p.spark ? '★' : p.path === 'fouled' ? 'F' : p.path === 'leadFault' ? '✕' : '○', 'ig-glyph')));
      }
    });
    out.push(part('harness', ...leads), part('plugs', ...plugs));
    out.push(text(180, 446, 'Left plugs: left magneto. Right plugs: right magneto.', 'ig-small'));
    out.push(text(180, 461, 'Not upper/lower assignments. ★ spark ○ none F fouled ✕ lead', 'ig-small'));
    return svg(`Dual ignition schematic, switch ${v.switch}`, 470, ...out);
  }

  function cutaway(v, { source = 'L', cylinder = 1, event = null } = {}) {
    const st = v.sources[source];
    const live = st.live && v.rotation;
    // An event only lights parts up if it can happen in the current state.
    const on = (id) => (event && v.rotation && (event.lane === 'mechanical' || st.live) && event.parts.includes(id) ? ' ig-active' : '');
    const p = (id, ...kids) => { const g = part(id, ...kids); if (on(id)) g.classList.add('ig-active'); return g; };
    const outputs = [1, 2, 3, 4].map((c) => {
      const y = 262 + (c - 1) * 30;
      const traced = c === cylinder;
      return [path(`M232 307 L276 ${y} H292`, `ig-lead ig-lead--${source}${traced && live ? ' ig-lead--on' : ''}`),
        text(298, y + 4, `Cyl ${c}${traced ? (v.cylinders[c - 1][source].spark ? ' ★' : ' ○') : ''}`, traced ? 'ig-strong' : 'ig-small', 'start')];
    });
    return svg(`Schematic cutaway of the ${source === 'L' ? 'left' : 'right'} magneto`, 400,
      text(180, 16, `${source === 'L' ? 'Left' : 'Right'} magneto: schematic, not a manufacturer model`, 'ig-small'),
      rect(6, 28, 348, 362, 'ig-case', 22),
      p('shaft', rect(14, 98, 44, 14, 'ig-mech', 3), path('M20 132 a28 28 0 0 0 36 6 m-2 -8 l3 9 l-9 2', 'ig-arrow'), text(36, 90, 'Drive', 'ig-small')),
      p('rotor', s('circle', { cx: 94, cy: 105, r: 36, class: 'ig-mech' }), s('g', { class: v.rotation ? 'ig-spin' : '' },path('M94 74 V136', 'ig-pole'), text(94, 94, 'N', 'ig-strong'), text(94, 127, 'S', 'ig-strong')), text(94, 158, 'Magnet rotor', 'ig-small')),
      p('primary', rect(160, 58, 82, 92, 'ig-box'), path('M170 72 h62 M170 86 h62 M170 100 h62', 'ig-coil ig-coil--primary'), text(201, 122, 'Primary', 'ig-small'), text(201, 137, 'winding', 'ig-small')),
      p('secondary', rect(256, 58, 88, 92, 'ig-box'), path('M266 68 h68 M266 76 h68 M266 84 h68 M266 92 h68 M266 100 h68', 'ig-coil'), text(300, 122, 'Secondary', 'ig-small'), text(300, 137, 'winding', 'ig-small')),
      p('points', rect(112, 192, 82, 52, 'ig-box'), path(event?.id === 'interrupt' ? 'M122 220 h22 l14 -12 M166 220 h18' : 'M122 220 h62', 'ig-wire'), text(153, 237, 'Points', 'ig-small')),
      p('condenser', rect(24, 192, 76, 52, 'ig-box'), path('M54 204 v18 M70 204 v18', 'ig-wire'), text(62, 237, 'Condenser', 'ig-small')),
      path('M201 150 V180 H153 V192 M112 218 H100', 'ig-wire'),
      part(`plead${source}`, path('M201 180 H20 V330', `ig-plead${st.reason === 'grounded-by-switch' ? ' ig-plead--grounded' : ''}${st.pLead === 'open' ? ' ig-plead--open' : ''}`), st.pLead === 'open' ? path('M12 282 l16 10 M28 282 l-16 10', 'ig-break') : null),
      part('switch', rect(12, 330, 120, 50, 'ig-box'), text(72, 351, `Switch: ${v.switch}`, 'ig-strong'), text(72, 369, st.pLead === 'open' ? 'P-lead OPEN' : st.reason === 'grounded-by-switch' ? 'grounds P-lead' : 'P-lead not grounded', 'ig-small')),
      path('M300 150 V174 H208 V283', 'ig-wire ig-wire--hv'),
      p('distributor', s('circle', { cx: 208, cy: 307, r: 24, class: 'ig-mech' }), path('M208 307 L230 307', 'ig-pole'), text(208, 352, 'Distributor', 'ig-small')),
      p('harness', ...outputs.flat()));
  }

  function exterior(v) {
    return svg('Representative magneto exterior, schematic only', 300,
      ...[['L', 16], ['R', 196]].map(([src, x]) => part(`mag${src}`,
        rect(x + 22, 70, 104, 130, `ig-box ig-mag${v.sources[src].live ? ' ig-mag--live' : ' ig-box--dim'}`, 40),
        rect(x, 118, 22, 34, 'ig-mech', 3),
        ...[0, 1, 2, 3].map((i) => path(`M${x + 42 + i * 22} 70 v-34`, `ig-lead ig-lead--${src}`)),
        path(`M${x + 74} 200 v34`, 'ig-plead'),
        text(x + 74, 132, src === 'L' ? 'Left' : 'Right', 'ig-strong'), text(x + 74, 150, 'magneto', 'ig-small'))),
      text(180, 262, 'Four plug leads above, one P-lead below, drive at the side.', 'ig-small'),
      text(180, 280, 'Representative shapes, not a manufacturer model.', 'ig-small'));
  }

  function render(mode, v, options = {}) {
    const focused = root.contains(document.activeElement) ? document.activeElement.getAttribute('data-part') : null;
    root.replaceChildren(mode === 'cutaway' ? cutaway(v, options) : mode === 'exterior' ? exterior(v) : system(v));
    mark();
    if (focused) root.querySelector(`[data-part="${focused}"]`)?.focus();
  }
  function mark() {
    root.querySelectorAll('[data-part]').forEach((g) => {
      g.classList.toggle('ig-watch', highlighted.includes(g.dataset.part));
      g.classList.toggle('ig-selected', g.dataset.part === selected);
    });
  }
  return { render, highlight(ids) { highlighted = ids; mark(); }, select(id) { selected = id; mark(); } };
}
