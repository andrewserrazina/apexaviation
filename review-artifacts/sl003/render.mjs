#!/usr/bin/env node
// Regenerates the LAB003 review drawings from the candidate's own model, renderer and content.
//
//   node review-artifacts/sl003/render.mjs
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DEFAULT_INPUTS, initialState, advance, derive } from '../../premium/systems-lab/lib/carb-sim.js';
import { carbSvg } from '../../premium/systems-lab/lib/carb-diagram.js';

const content = JSON.parse(fs.readFileSync(new URL('../../premium/systems-lab/content/carburetion.json', import.meta.url), 'utf8'));
const settle = (change, ms, from) => {
  const inputs = { ...DEFAULT_INPUTS, ...change };
  const state = advance(from || initialState(inputs), inputs, ms);
  return { state, view: derive(state, inputs) };
};
const iced = settle({ condition: 'serious' }, 12000);

const SCENES = {
  '01-cutaway-cruise': [settle({}, 0).view, 'cutaway'],
  '02-exterior': [settle({}, 0).view, 'exterior'],
  '03-icing-throat': [iced.view, 'cutaway'],
  '04-carb-heat-melting': [settle({ condition: 'serious', carbHeat: true }, 800, iced.state).view, 'cutaway'],
  '05-high-altitude-full-rich': [settle({ altitude: 'high' }, 0).view, 'cutaway'],
  '06-idle-cutoff': [settle({ mixture: 0 }, 20000).view, 'cutaway'],
  '07-severe-ice-stopped': [settle({ condition: 'serious' }, 40000).view, 'cutaway'],
};

for (const [name, [view, mode]] of Object.entries(SCENES)) {
  const file = new URL(`./${name}.svg`, import.meta.url);
  fs.writeFileSync(file, carbSvg(view, content, { mode, legend: true }) + '\n');
  console.log(`wrote ${fileURLToPath(file)}`);
}
