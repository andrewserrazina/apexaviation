// Instrument faces (SVG) for the Systems Lab: airspeed indicator, altimeter, vertical speed indicator.
// Needle angles come from the same dial maps as APOS (pitot-static-sim.js). No V-speed colour arcs are drawn: the
// lab's dials are educational faces, not a reproduction of a specific PA-28-140 panel.
import { asiNeedleDeg, altimeterNeedlesDeg, vsiNeedleDeg } from './pitot-static-sim.js';

const NS = 'http://www.w3.org/2000/svg';
const R = 90;                                   // dial radius in a 200 x 200 viewBox centred on 100,100

function el(tag, attrs = {}, parent) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
}
const polar = (deg, r) => {                     // clockwise degrees from 12 o'clock
  const a = (deg - 90) * Math.PI / 180;
  return [100 + r * Math.cos(a), 100 + r * Math.sin(a)];
};

function face(svg, label, unitY = 128) {
  el('circle', { cx: 100, cy: 100, r: 98, class: 'g-bezel' }, svg);
  el('circle', { cx: 100, cy: 100, r: R, class: 'g-face' }, svg);
  const t = el('text', { x: 100, y: unitY, class: 'g-unit' }, svg);
  t.textContent = label;
}
function tick(svg, deg, len, cls) {
  const [x1, y1] = polar(deg, R - 2), [x2, y2] = polar(deg, R - 2 - len);
  el('line', { x1, y1, x2, y2, class: cls }, svg);
}
function num(svg, deg, r, text, cls = 'g-num') {
  const [x, y] = polar(deg, r);
  const t = el('text', { x, y: y + 5, class: cls }, svg);
  t.textContent = text;
}
function needle(svg, length, width, cls) {
  const g = el('g', { class: cls }, svg);
  el('path', { d: `M ${100 - width} 106 L 100 ${100 - length} L ${100 + width} 106 Z` }, g);
  return g;
}
function hub(svg) { el('circle', { cx: 100, cy: 100, r: 6, class: 'g-hub' }, svg); }

function makeSvg(container, title) {
  const svg = el('svg', { viewBox: '0 0 200 200', role: 'img', class: 'gauge-svg' });
  const t = el('title', {}, svg);
  t.textContent = title;
  container.appendChild(svg);
  return { svg, title: t };
}

export function createAsi(container) {
  const { svg, title } = makeSvg(container, 'Airspeed indicator');
  face(svg, 'KNOTS');
  for (let kt = 0; kt <= 200; kt += 5) {
    if (kt > 0 && kt < 40) continue;
    const major = kt % 20 === 0;
    tick(svg, asiNeedleDeg(kt), major ? 12 : kt % 10 === 0 ? 8 : 5, major ? 'g-tick g-tick--major' : 'g-tick');
    if (major && kt >= 40) num(svg, asiNeedleDeg(kt), R - 26, String(kt));
  }
  el('circle', { cx: 100, cy: 100 - R + 8, r: 2.5, class: 'g-hub' }, svg);   // zero stop pin (0 kt sits at 12 o'clock)
  const n = needle(svg, 78, 4, 'g-needle');
  hub(svg);
  return {
    update(kt) {
      n.setAttribute('transform', `rotate(${asiNeedleDeg(kt).toFixed(2)} 100 100)`);
      title.textContent = `Airspeed indicator: ${Math.round(kt)} knots`;
    },
  };
}

export function createAltimeter(container) {
  const { svg, title } = makeSvg(container, 'Altimeter');
  face(svg, 'FEET');
  for (let i = 0; i < 50; i++) tick(svg, i * 7.2, i % 5 === 0 ? 12 : 6, i % 5 === 0 ? 'g-tick g-tick--major' : 'g-tick');
  for (let d = 0; d < 10; d++) num(svg, d * 36, R - 26, String(d));
  const win = el('g', { class: 'g-kollsman' }, svg);
  el('rect', { x: 128, y: 92, width: 46, height: 18, rx: 3 }, win);
  const ks = el('text', { x: 151, y: 105 }, win);
  const n10k = needle(svg, 70, 2, 'g-needle g-needle--10k');
  const n1k = needle(svg, 48, 6, 'g-needle g-needle--1k');
  const n100 = needle(svg, 80, 3.5, 'g-needle');
  hub(svg);
  return {
    update(ft, settingInhg) {
      const [h, th, tth] = altimeterNeedlesDeg(ft);
      n100.setAttribute('transform', `rotate(${h.toFixed(2)} 100 100)`);
      n1k.setAttribute('transform', `rotate(${th.toFixed(2)} 100 100)`);
      n10k.setAttribute('transform', `rotate(${tth.toFixed(2)} 100 100)`);
      ks.textContent = settingInhg.toFixed(2);
      title.textContent = `Altimeter: ${Math.round(ft)} feet, set to ${settingInhg.toFixed(2)}`;
    },
  };
}

export function createVsi(container) {
  const { svg, title } = makeSvg(container, 'Vertical speed indicator');
  face(svg, 'FPM ×100', 154);
  for (let f = -2000; f <= 2000; f += 100) {
    const deg = vsiNeedleDeg(f);                       // 0 fpm at 9 o'clock, climb clockwise over the top
    const major = f % 500 === 0;
    tick(svg, deg, major ? 12 : 6, major ? 'g-tick g-tick--major' : 'g-tick');
    if (major && f !== -2000) num(svg, deg, R - 26, String(Math.abs(f / 100)));   // +/-2000 share one label
  }
  const up = el('text', { x: 64, y: 84, class: 'g-small' }, svg); up.textContent = 'UP';
  const dn = el('text', { x: 70, y: 128, class: 'g-small' }, svg); dn.textContent = 'DOWN';
  const n = needle(svg, 78, 4, 'g-needle');
  hub(svg);
  return {
    update(fpm) {
      n.setAttribute('transform', `rotate(${vsiNeedleDeg(fpm).toFixed(2)} 100 100)`);
      const r = Math.round(fpm / 10) * 10;
      title.textContent = `Vertical speed indicator: ${r === 0 ? 'level' : `${Math.abs(r)} feet per minute ${r > 0 ? 'up' : 'down'}`}`;
    },
  };
}
