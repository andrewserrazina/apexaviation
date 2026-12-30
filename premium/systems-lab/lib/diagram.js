// Pitot-static system schematic (SVG). Shows the PA-28-140 pitot mast (pitot tube with inlet and drain hole, static
// port on the mast), the pitot and static lines, the three instruments, ice where an opening is blocked, trapped lines
// and air venting through the drain. Driven only by the simulator snapshot (lines + openings).
const NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}, parent, text) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
}

export function createDiagram(container) {
  const svg = el('svg', { viewBox: '0 0 400 250', class: 'diagram-svg', role: 'img',
    'aria-labelledby': 'diagram-title diagram-desc' });
  container.appendChild(svg);
  el('title', { id: 'diagram-title' }, svg, 'Pitot-static system diagram');
  const desc = el('desc', { id: 'diagram-desc' }, svg, '');
  const defs = el('defs', {}, svg);
  const hatch = el('pattern', { id: 'trapped-hatch', width: 8, height: 8, patternUnits: 'userSpaceOnUse',
    patternTransform: 'rotate(45)' }, defs);
  el('rect', { width: 8, height: 8, class: 'd-hatch-bg' }, hatch);
  el('line', { x1: 0, y1: 0, x2: 0, y2: 8, class: 'd-hatch-line' }, hatch);
  const arrow = el('marker', { id: 'd-arrow', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6,
    orient: 'auto-start-reverse' }, defs);
  el('path', { d: 'M0 0 L10 5 L0 10 z', class: 'd-arrowhead' }, arrow);

  // relative wind
  el('line', { x1: 6, y1: 58, x2: 40, y2: 58, class: 'd-wind', 'marker-end': 'url(#d-arrow)' }, svg);
  el('line', { x1: 6, y1: 70, x2: 40, y2: 70, class: 'd-wind', 'marker-end': 'url(#d-arrow)' }, svg);
  el('text', { x: 6, y: 46, class: 'd-label d-label--muted' }, svg, 'Relative wind');

  // wing underside and mast
  el('path', { d: 'M 60 18 L 190 18', class: 'd-wing' }, svg);
  el('text', { x: 198, y: 22, class: 'd-label d-label--muted' }, svg, 'Left wing (underside)');
  el('rect', { x: 92, y: 18, width: 10, height: 92, rx: 3, class: 'd-mast' }, svg);
  el('rect', { x: 50, y: 56, width: 76, height: 16, rx: 7, class: 'd-tube' }, svg);

  // lines (drawn under the openings)
  const pitotLine = el('path', { d: 'M 126 64 L 300 64', class: 'd-line d-line--pitot' }, svg);
  const staticLine = el('path', { d: 'M 102 98 L 140 98 L 140 160 L 262 160 M 262 160 L 262 78 L 300 78 ' +
    'M 262 160 L 262 150 L 300 150 M 262 160 L 262 222 L 300 222', class: 'd-line d-line--static' }, svg);
  const pitotTag = el('text', { x: 134, y: 50, class: 'd-tag' }, svg, '');
  const staticTag = el('text', { x: 150, y: 178, class: 'd-tag' }, svg, '');

  // openings: inlet, drain, static port
  const inlet = el('g', { class: 'd-opening' }, svg);
  el('circle', { cx: 52, cy: 64, r: 5, class: 'd-hole' }, inlet);
  const inletIce = el('rect', { x: 42, y: 53, width: 16, height: 22, rx: 5, class: 'd-ice' }, inlet);
  el('text', { x: 30, y: 96, class: 'd-label' }, svg, 'Pitot inlet');

  const drain = el('g', { class: 'd-opening' }, svg);
  el('circle', { cx: 116, cy: 72, r: 3, class: 'd-hole' }, drain);
  const drainIce = el('rect', { x: 108, y: 68, width: 16, height: 12, rx: 4, class: 'd-ice' }, drain);
  const vent = el('g', { class: 'd-vent' }, svg);
  for (let i = 0; i < 3; i++) el('circle', { cx: 116, cy: 80 + i * 9, r: 2.2, class: 'd-vent-dot',
    style: `animation-delay:${i * 0.25}s` }, vent);
  el('text', { x: 124, y: 92, class: 'd-label' }, svg, 'Drain');

  const sport = el('g', { class: 'd-opening' }, svg);
  el('circle', { cx: 97, cy: 98, r: 3.5, class: 'd-hole' }, sport);
  const sportIce = el('rect', { x: 86, y: 90, width: 18, height: 16, rx: 4, class: 'd-ice' }, sport);
  el('text', { x: 40, y: 122, class: 'd-label' }, svg, 'Static port');

  // instruments
  const inst = (y, name, sub) => {
    const g = el('g', { class: 'd-inst' }, svg);
    el('rect', { x: 300, y: y - 22, width: 92, height: 44, rx: 8 }, g);
    el('text', { x: 346, y: y - 2, class: 'd-inst-name' }, g, name);
    el('text', { x: 346, y: y + 13, class: 'd-inst-sub' }, g, sub);
    return g;
  };
  const asiBox = inst(71, 'ASI', 'pitot − static');
  const altBox = inst(150, 'ALT', 'static');
  const vsiBox = inst(222, 'VSI', 'static rate');

  const show = (node, on) => node.setAttribute('visibility', on ? 'visible' : 'hidden');

  return {
    update(snap, focus = []) {
      const L = snap.lines;
      show(inletIce, L.pitot_inlet === 'blocked');
      show(drainIce, L.drain === 'blocked');
      show(sportIce, L.static_port === 'blocked');
      show(vent, L.pitot_line === 'venting');
      pitotLine.setAttribute('class', `d-line d-line--pitot d-line--${L.pitot_line}`);
      staticLine.setAttribute('class', `d-line d-line--static d-line--${L.static_line}`);
      pitotTag.textContent = L.pitot_line === 'trapped' ? 'PITOT PRESSURE TRAPPED'
        : L.pitot_line === 'venting' ? 'PITOT LINE VENTING' : 'pitot (ram) pressure';
      staticTag.textContent = L.static_line === 'trapped' ? 'STATIC PRESSURE TRAPPED' : 'static pressure';
      for (const [box, key] of [[asiBox, 'asi'], [altBox, 'altimeter'], [vsiBox, 'vsi']]) {
        box.classList.toggle('d-inst--focus', focus.includes(key));
      }
      desc.textContent = `Pitot inlet ${L.pitot_inlet}, drain ${L.drain}, static port ${L.static_port}. ` +
        `Pitot line ${L.pitot_line}, static line ${L.static_line}.`;
    },
  };
}

/** Pressure-difference bars: what each instrument actually "sees". Values in hPa (1 hPa = 100 Pa). */
export function createPressureBars(container) {
  const rows = [
    { key: 'ram', label: 'Ram pressure at the inlet (pitot − outside static)', max: 30 },
    { key: 'asi', label: 'What the ASI sees (pitot line − static line)', max: 30 },
    { key: 'static', label: 'Static line vs. outside air', max: 30, signed: true },
  ];
  const nodes = {};
  for (const r of rows) {
    const row = document.createElement('div');
    row.className = 'pbar';
    row.innerHTML = `<div class="pbar__label"><span>${r.label}</span><output class="pbar__value"></output></div>
      <div class="pbar__track${r.signed ? ' pbar__track--signed' : ''}"><div class="pbar__fill pbar__fill--${r.key}"></div></div>`;
    container.appendChild(row);
    nodes[r.key] = { fill: row.querySelector('.pbar__fill'), value: row.querySelector('.pbar__value'), ...r };
  }
  const set = (key, hpa, text) => {
    const n = nodes[key];
    const frac = Math.min(1, Math.abs(hpa) / n.max);
    if (n.signed) {
      n.fill.style.width = `${frac * 50}%`;
      n.fill.style.left = hpa >= 0 ? '50%' : `${50 - frac * 50}%`;
    } else n.fill.style.width = `${frac * 100}%`;
    n.value.textContent = text;
  };
  return {
    update(snap) {
      const p = snap.pressure_pa;
      const ram = (p.outside_total - p.outside_static) / 100;
      const asi = (p.pitot_line - p.static_line) / 100;
      const st = (p.static_line - p.outside_static) / 100;
      set('ram', ram, `${ram.toFixed(1)} hPa`);
      set('asi', asi, `${asi.toFixed(1)} hPa → ${Math.round(snap.indicated.asi_kt)} kt`);
      set('static', st, Math.abs(st) < 0.05 ? 'equal (port open)' : `${st > 0 ? '+' : '−'}${Math.abs(st).toFixed(1)} hPa`);
    },
  };
}
