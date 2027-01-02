// Systems Lab 003: procedural 3-D model of the representative carburetor (exterior and sectioned).
// buildCarburetor(THREE) and carbLabels() have no imports or DOM, so tests can run them headless.
// createCarbView() adds the renderer, orbit controls, on-model labels and part picking in the browser.
// Proportions and fittings are schematic. Nothing here describes a particular carburetor.

const NAVY = 0x0b1f3a;

// One finish per kind of material, so parts can be told apart without relying on colour alone.
const FINISH = {
  casting: { color: 0x8e99a8, metalness: 0.3, roughness: 0.82 },
  bore: { color: 0xc9d2de, metalness: 0.5, roughness: 0.38 },
  cut: { color: 0xe3e8ef, metalness: 0, roughness: 0.95 },
  steel: { color: 0xeef2f8, metalness: 0.85, roughness: 0.22 },
  brass: { color: 0xc9a04e, metalness: 0.8, roughness: 0.32 },
  fastener: { color: 0x3b465a, metalness: 0.85, roughness: 0.35 },
  airbox: { color: 0x44546e, metalness: 0.4, roughness: 0.6 },
  paper: { color: 0xd8c79c, metalness: 0, roughness: 1 },
  heat: { color: 0xd9733a, metalness: 0.5, roughness: 0.45 },
  float: { color: 0xe0b75a, metalness: 0.6, roughness: 0.4 },
  fuel: { color: 0x2fd3b0, metalness: 0, roughness: 0.15 },
  ice: { color: 0xeaf7ff, metalness: 0.1, roughness: 0.15, emissive: 0x2b5878 },
  air: { color: 0x6fc3ff, metalness: 0, roughness: 0.6, emissive: 0x123a5a },
};
const GOLD = 0xf4b400;
const AIR_COLOR = 0x6fc3ff;
const HEAT_COLOR = 0xff9b54;

// Passage wall as [radius, height]: bore, then the narrowing at the venturi.
const INNER = [[0.62, -1.7], [0.62, -0.75], [0.5, -0.45], [0.36, -0.2], [0.5, 0.05], [0.62, 0.35], [0.62, 2.1]];
const OUTER_R = 0.82;
const THROTTLE_Y = 1.25;
const THROAT_Y = -0.2;
const BOWL_X = -1.65;
const HALF = { phiStart: Math.PI / 2, phiLength: Math.PI };        // rear half: the front is open to the camera

// Float linkage: hinge at the right of the bowl, float at the end of the arm, needle close to the hinge.
const PIVOT = { x: BOWL_X + 0.6, y: -0.25 };
const ARM = 0.8;
const NEEDLE_ARM = 0.2;

/** Where on-model text sits, in model units: flow ends, then one spot beside each part. */
export const ANCHORS = Object.freeze({
  air: { filtered: [-1.9, -2.85, 0.4], heated: [2.0, -2.85, 0.4] },
  outlet: [0, 2.65, 0],
  fuel: [-2.3, 1.4, 0],
  ice: [1.55, 0.6, 0],
  parts: {
    'air-inlet': [-1.6, -1.6, 0], 'carb-heat': [1.75, -1.55, 0], venturi: [1.55, -0.2, 0], 'discharge-nozzle': [1.25, -0.8, 0],
    throttle: [1.75, 1.1, 0], 'float-chamber': [-2.25, 0.85, 0], float: [-2.6, -0.55, 0], 'needle-seat': [-0.95, 0.85, 0],
    mixture: [-1.55, -1.6, 0.4], outlet: [1.6, 2.35, 0],
  },
});

/**
 * Pure: the labels to show for a view.
 * @param text { filtered, heated, outlet, fuel, ice, part(id) } words from the content file
 * @param opts mode 'cutaway' | 'exterior', selected part id, wide (room for the optional labels)
 */
export function carbLabels(view, text, { mode = 'cutaway', selected = null, wide = true } = {}) {
  const air = view.words.airPath;
  const list = [
    { key: 'air', text: text[air], at: ANCHORS.air[air] },
    { key: 'out', text: text.outlet, at: ANCHORS.outlet },
    { key: 'fuel', text: text.fuel, at: ANCHORS.fuel },
  ];
  const parts = mode === 'cutaway' ? ['venturi', 'float', ...(wide ? ['throttle'] : [])] : [];
  if (selected && !parts.includes(selected)) parts.push(selected);
  for (const id of parts) list.push({ key: id, text: text.part(id), at: ANCHORS.parts[id], selected: id === selected });
  if (mode === 'cutaway' && view.ice > 0.02) list.push({ key: 'ice', text: text.ice, at: ANCHORS.ice });
  return list;
}

export function buildCarburetor(THREE) {
  const root = new THREE.Group();
  const byPart = new Map();
  const cutOnly = [];
  const exteriorOnly = [];
  const v2 = (r, y) => new THREE.Vector2(r, y);
  const v3 = (p) => new THREE.Vector3(...p);

  function add(partId, geometry, finish, { set, at, parent = root, opacity = 1 } = {}) {
    const material = new THREE.MeshStandardMaterial({ ...FINISH[finish], side: THREE.DoubleSide,
      transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
    material.userData.glow = material.emissive.getHex();
    const mesh = new THREE.Mesh(geometry, material);
    if (at) mesh.position.set(...at);
    if (partId) {
      mesh.userData.part = partId;
      if (!byPart.has(partId)) byPart.set(partId, []);
      byPart.get(partId).push(mesh);
    }
    if (set === 'cut') cutOnly.push(mesh);
    if (set === 'exterior') exteriorOnly.push(mesh);
    parent.add(mesh);
    return mesh;
  }
  const group = (x, y, z, parent = root) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const cylinder = (r, h, open = false, half = false) => new THREE.CylinderGeometry(r, r, h, 32, 1, open,
    half ? HALF.phiStart : 0, half ? HALF.phiLength : Math.PI * 2);
  const hex = (r, h) => new THREE.CylinderGeometry(r, r, h, 6);
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const ring = (r, tube) => new THREE.TorusGeometry(r, tube, 10, 40);
  const flat = (mesh) => { mesh.rotation.x = Math.PI / 2; return mesh; };       // axis up -> axis toward the camera
  const sideways = (mesh) => { mesh.rotation.z = Math.PI / 2; return mesh; };   // axis up -> axis left to right
  const turnX = (mesh) => { mesh.rotation.y = Math.PI / 2; return mesh; };      // a ring around a left-to-right duct
  const outline = (mesh) => {                                                   // gold edge marks a cut face
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), new THREE.LineBasicMaterial({ color: GOLD })));
    return mesh;
  };
  /** Flange plate with rounded corners and a bore through it, lying flat. */
  const flange = (partId, y, width, depth, options) => {
    const [w, d, r] = [width / 2, depth / 2, 0.24];
    const shape = new THREE.Shape();
    shape.moveTo(-w + r, -d); shape.lineTo(w - r, -d); shape.quadraticCurveTo(w, -d, w, -d + r); shape.lineTo(w, d - r);
    shape.quadraticCurveTo(w, d, w - r, d); shape.lineTo(-w + r, d); shape.quadraticCurveTo(-w, d, -w, d - r);
    shape.lineTo(-w, -d + r); shape.quadraticCurveTo(-w, -d, -w + r, -d);
    const hole = new THREE.Path();
    hole.absarc(0, 0, 0.63, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    flat(add(partId, new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: false, curveSegments: 24 }), 'casting', { at: [0, y + 0.07, 0], ...options }));
  };
  const stud = (partId, x, y, z, options) => {                                  // washer, hex nut and stud end
    add(partId, cylinder(0.13, 0.04), 'steel', { at: [x, y, z], ...options });
    add(partId, hex(0.11, 0.12), 'fastener', { at: [x, y + 0.08, z], ...options });
    add(partId, cylinder(0.05, 0.1), 'steel', { at: [x, y + 0.18, z], ...options });
  };

  // Throttle body: cast shell outside; sectioned wall (bore, outer surface, two cut faces) inside.
  add(null, cylinder(OUTER_R, 3.8, true), 'casting', { set: 'exterior', at: [0, 0.2, 0] });
  for (const y of [-0.75, 0.4, 1.75]) flat(add(null, ring(OUTER_R, 0.05), 'casting', { set: 'exterior', at: [0, y, 0] }));
  add('venturi', new THREE.LatheGeometry(INNER.map(([r, y]) => v2(r, y)), 32, HALF.phiStart, HALF.phiLength), 'bore', { set: 'cut' });
  add(null, cylinder(OUTER_R, 3.8, true, true), 'casting', { set: 'cut', at: [0, 0.2, 0] });
  for (const sign of [-1, 1]) {
    const shape = new THREE.Shape([...INNER.map(([r, y]) => v2(sign * r, y)), v2(sign * OUTER_R, 2.1), v2(sign * OUTER_R, -1.7)]);
    outline(add('venturi', new THREE.ShapeGeometry(shape), 'cut', { set: 'cut' }));
  }
  for (const z of [-0.86, 0.86]) {                                              // throttle shaft bosses
    flat(add(null, cylinder(0.18, 0.16), 'casting', { set: z > 0 ? 'exterior' : undefined, at: [0, THROTTLE_Y, z] }));
  }
  add(null, box(0.3, 0.5, 0.5), 'casting', { set: 'exterior', at: [-0.9, -0.5, 0] });     // cast web to the float chamber

  // Mounting flange with studs at the outlet, and the lower joint to the air box.
  flange('outlet', 2.12, 2.5, 1.45);
  for (const x of [-1.03, 1.03]) for (const z of [-0.45, 0.45]) stud('outlet', x, 2.21, z);
  flange(null, -1.7, 2.0, 1.4);
  for (const x of [-0.85, 0.85]) stud(null, x, -1.61, 0.5);

  // Air box: closed outside, opened up inside so the heat valve can be seen.
  add(null, box(2.1, 0.8, 1.5), 'airbox', { set: 'exterior', at: [0, -2.15, 0] });
  for (const x of [-0.8, 0.8]) for (const y of [-2.4, -1.9]) flat(add(null, hex(0.07, 0.06), 'steel', { set: 'exterior', at: [x, y, 0.78] }));
  add(null, box(2.1, 0.8, 0.08), 'airbox', { set: 'cut', at: [0, -2.15, -0.75] });
  add(null, box(2.1, 0.08, 1.5), 'airbox', { set: 'cut', at: [0, -2.55, 0] });
  for (const x of [-0.84, 0.84]) add(null, box(0.42, 0.07, 1.5), 'airbox', { set: 'cut', at: [x, -1.76, 0] });

  // Filtered inlet: duct, clamp and pleated filter element.
  sideways(add('air-inlet', cylinder(0.36, 0.8, true), 'airbox', { at: [-1.4, -2.15, 0] }));
  turnX(add('air-inlet', ring(0.37, 0.035), 'steel', { at: [-1.12, -2.15, 0] }));
  turnX(add('air-inlet', ring(0.4, 0.06), 'casting', { at: [-1.82, -2.15, 0] }));
  for (let i = -3; i <= 3; i++) add('air-inlet', box(0.06, 0.7 - Math.abs(i) * 0.08, 0.05), 'paper', { at: [-1.82, -2.15, i * 0.1] });

  // Heated inlet: duct from a muff around an exhaust pipe, and the valve that selects between the two.
  sideways(add('carb-heat', cylinder(0.36, 0.8, true), 'heat', { at: [1.4, -2.15, 0] }));
  turnX(add('carb-heat', ring(0.37, 0.035), 'steel', { at: [1.12, -2.15, 0] }));
  flat(add('carb-heat', cylinder(0.2, 1.5), 'fastener', { at: [2.0, -2.15, 0] }));
  for (const z of [-0.45, -0.15, 0.15, 0.45]) add('carb-heat', ring(0.28, 0.05), 'heat', { at: [2.0, -2.15, z] });
  const flapPivot = group(0, -2.48, 0);
  add('carb-heat', box(0.08, 0.8, 0.9), 'brass', { parent: flapPivot, at: [0, 0.4, 0] });
  flat(add('carb-heat', cylinder(0.05, 1.7), 'steel', { at: [0, -2.48, 0.05] }));
  add('carb-heat', box(0.09, 0.46, 0.06), 'steel', { parent: flapPivot, at: [0, 0.2, 0.86] });   // control arm outside
  add('carb-heat', new THREE.SphereGeometry(0.08, 12, 8), 'brass', { parent: flapPivot, at: [0, 0.44, 0.9] });

  // Float chamber: bowl, lid with screws, drain plug, and the fuel in it.
  add('float-chamber', cylinder(0.75, 1.5), 'casting', { set: 'exterior', at: [BOWL_X, -0.35, 0] });
  add('float-chamber', cylinder(0.82, 0.12), 'casting', { set: 'exterior', at: [BOWL_X, 0.44, 0] });
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    add('float-chamber', hex(0.07, 0.08), 'fastener', { set: 'exterior', at: [BOWL_X + Math.cos(a) * 0.66, 0.54, Math.sin(a) * 0.66] });
  }
  add('float-chamber', cylinder(0.75, 1.5, true, true), 'casting', { set: 'cut', at: [BOWL_X, -0.35, 0] });
  add('float-chamber', cylinder(0.82, 0.12, false, true), 'casting', { set: 'cut', at: [BOWL_X, 0.44, 0] });
  add('float-chamber', cylinder(0.75, 0.08), 'casting', { set: 'cut', at: [BOWL_X, -1.12, 0] });
  for (const x of [-0.75, 0.75]) outline(add('float-chamber', box(0.07, 1.5, 0.02), 'cut', { set: 'cut', at: [BOWL_X + x, -0.35, 0] }));
  add('float-chamber', hex(0.16, 0.14), 'brass', { at: [BOWL_X - 0.2, -1.22, 0] });
  const fuel = add('float-chamber', cylinder(0.7, 1), 'fuel', { set: 'cut', opacity: 0.42, at: [BOWL_X, -0.7, 0] });

  // Float on its hinged arm.
  const floatArm = group(PIVOT.x, PIVOT.y, 0);
  add('float', box(ARM, 0.05, 0.07), 'steel', { set: 'cut', parent: floatArm, at: [-ARM / 2, 0, 0] });
  sideways(add('float', new THREE.CapsuleGeometry(0.17, 0.46, 8, 20), 'float', { set: 'cut', parent: floatArm, at: [-ARM, 0, 0] }));
  turnX(add('float', ring(0.172, 0.018), 'brass', { set: 'cut', parent: floatArm, at: [-ARM, 0, 0] }));
  flat(add('float', cylinder(0.055, 0.34), 'fastener', { set: 'cut', at: [PIVOT.x, PIVOT.y, 0] }));

  // Needle, rigid stem resting on the arm, seat, then the inlet fitting and fuel line.
  const needleX = PIVOT.x - NEEDLE_ARM;
  const needle = group(needleX, 0.22, 0);
  add('needle-seat', new THREE.ConeGeometry(0.1, 0.34, 20), 'steel', { set: 'cut', parent: needle });
  add('needle-seat', cylinder(0.035, 0.3), 'steel', { set: 'cut', parent: needle, at: [0, -0.32, 0] });
  flat(add('needle-seat', ring(0.12, 0.045), 'brass', { set: 'cut', at: [needleX, 0.42, 0] }));
  add('float-chamber', cylinder(0.09, 0.6), 'brass', { at: [needleX, 0.72, 0] });
  add('float-chamber', hex(0.17, 0.16), 'brass', { at: [needleX, 0.56, 0] });
  add('float-chamber', hex(0.16, 0.2), 'brass', { at: [needleX, 1.02, 0] });
  sideways(add('float-chamber', cylinder(0.08, 1.4), 'brass', { at: [needleX - 0.7, 1.02, 0] }));
  sideways(add('float-chamber', hex(0.15, 0.18), 'fastener', { at: [needleX - 1.45, 1.02, 0] }));

  // Fuel passage from the chamber floor to the nozzle, with the jet and the mixture needle under it.
  const fuelCurve = new THREE.CatmullRomCurve3([[BOWL_X + 0.35, -1.0, 0], [-0.9, -1.0, 0], [-0.55, -0.7, 0], [-0.2, -0.32, 0], [-0.04, -0.18, 0]].map(v3));
  add('discharge-nozzle', new THREE.TubeGeometry(fuelCurve, 40, 0.07, 12), 'brass', { set: 'cut', opacity: 0.55 });
  add('discharge-nozzle', cylinder(0.09, 0.3, true), 'brass', { set: 'cut', at: [0, -0.2, 0] });
  sideways(add('discharge-nozzle', hex(0.13, 0.16), 'brass', { set: 'cut', at: [BOWL_X + 0.42, -1.0, 0] }));
  const mixNeedle = group(-0.9, -1.34, 0);
  add('mixture', new THREE.ConeGeometry(0.075, 0.22, 16), 'steel', { set: 'cut', parent: mixNeedle });
  add('mixture', cylinder(0.04, 0.34), 'steel', { set: 'cut', parent: mixNeedle, at: [0, -0.28, 0] });
  add('mixture', hex(0.13, 0.14), 'fastener', { at: [-0.9, -1.55, 0] });
  const mixLever = group(-0.9, -1.55, 0.8);
  add('mixture', box(0.1, 0.52, 0.07), 'steel', { parent: mixLever, at: [0, -0.24, 0] });
  add('mixture', new THREE.SphereGeometry(0.1, 12, 8), 'brass', { parent: mixLever, at: [0, -0.52, 0] });
  flat(add('mixture', hex(0.08, 0.14), 'fastener', { at: [-0.9, -1.55, 0.86] }));

  // Throttle disc on its shaft; lever, linkage knob and stop screw outside the body.
  const plate = group(0, THROTTLE_Y, 0);
  add('throttle', cylinder(0.6, 0.06), 'brass', { parent: plate, set: 'cut' });
  for (const x of [-0.2, 0.2]) add('throttle', hex(0.05, 0.06), 'fastener', { parent: plate, set: 'cut', at: [x, 0.05, 0] });
  flat(add('throttle', cylinder(0.065, 2.0), 'steel', { at: [0, THROTTLE_Y, 0] }));
  const lever = group(0, THROTTLE_Y, 1.02);
  add('throttle', box(0.78, 0.13, 0.07), 'steel', { parent: lever, at: [0.37, 0, 0] });
  add('throttle', new THREE.SphereGeometry(0.1, 12, 8), 'brass', { parent: lever, at: [0.74, 0, 0.04] });
  flat(add('throttle', hex(0.11, 0.1), 'fastener', { parent: lever, at: [0, 0, 0.06] }));
  sideways(add('throttle', cylinder(0.04, 0.3), 'steel', { at: [0.88, THROTTLE_Y - 0.42, 0.35] }));
  sideways(add('throttle', hex(0.09, 0.09), 'fastener', { at: [1.03, THROTTLE_Y - 0.42, 0.35] }));

  // Control linkages: a rod from each lever to a clamped cable end. The rods follow the levers.
  const cable = (partId, from, side) => {
    add(partId, box(0.14, 0.2, 0.14), 'fastener', { at: from });
    sideways(add(partId, cylinder(0.055, 0.42), 'airbox', { at: [from[0] + side * 0.27, from[1], from[2]] }));
    return { end: v3(from), mesh: add(partId, cylinder(0.028, 1), 'steel') };
  };
  const links = {
    throttle: cable('throttle', [1.75, 1.75, 1.08], 1),
    mixture: cable('mixture', [-2.25, -1.72, 0.8], -1),
    heat: cable('carb-heat', [1.5, -1.72, 0.92], 1),
  };
  const tip = new THREE.Vector3();
  const span = (link, [x, y, z], lever) => {
    tip.set(x, y, z).applyEuler(lever.rotation).add(lever.position);
    link.mesh.position.copy(tip).add(link.end).multiplyScalar(0.5);
    const along = link.end.clone().sub(tip);
    link.mesh.scale.y = along.length();
    link.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize());
  };

  // Ice rings with a few crystals at the venturi and around the throttle valve.
  const iceRing = (y, r) => {
    const m = add(null, new THREE.TorusGeometry(r, 0.11, 6, 18, Math.PI), 'ice', { at: [0, y, 0] });
    m.rotation.x = -Math.PI / 2;
    for (let i = 0; i <= 6; i++) {
      const a = (i * Math.PI) / 6;
      const crystal = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1 + (i % 3) * 0.025), m.material);
      crystal.position.set(Math.cos(a) * r * 0.94, Math.sin(a) * r * 0.94, 0);
      m.add(crystal);
    }
    m.visible = false;
    return m;
  };
  const ice = [iceRing(THROAT_Y, 0.36), iceRing(THROTTLE_Y, 0.6)];

  // Flow markers: arrow heads for air (direction reads even when still), beads for fuel.
  const airPaths = {
    filtered: new THREE.CatmullRomCurve3([[-1.9, -2.15, 0], [-0.6, -2.15, 0], [0, -1.7, 0], [0, THROAT_Y, 0], [0, 2.4, 0]].map(v3)),
    heated: new THREE.CatmullRomCurve3([[1.9, -2.15, 0], [0.6, -2.15, 0], [0, -1.7, 0], [0, THROAT_Y, 0], [0, 2.4, 0]].map(v3)),
  };
  const dots = (count, geometry, finish) => Array.from({ length: count }, () => add(null, geometry(), finish, { set: 'cut' }));
  const airDots = dots(28, () => new THREE.ConeGeometry(0.06, 0.17, 10), 'air');
  const fuelDots = dots(10, () => new THREE.SphereGeometry(0.05, 10, 8), 'fuel');
  const up = new THREE.Vector3(0, 1, 0);
  let phase = 0;
  let last = null;
  let mode = 'cutaway';

  function placeDots() {
    if (!last) return;
    const path = airPaths[last.words.airPath];
    const airShown = last.engine === 'stopped' ? 0 : Math.round(airDots.length * last.airflow);
    airDots.forEach((d, i) => {
      const t = ((i * 0.618) + phase) % 1;
      d.visible = mode === 'cutaway' && i < airShown;
      d.position.copy(path.getPointAt(t));
      d.quaternion.setFromUnitVectors(up, path.getTangentAt(t));
      d.position.x += ((i % 3) - 1) * 0.1;
      d.material.color.setHex(last.inputs.carbHeat ? HEAT_COLOR : AIR_COLOR);
    });
    const fuelShown = Math.round(fuelDots.length * Math.min(1, last.fuelFlow));
    fuelDots.forEach((d, i) => {
      d.visible = mode === 'cutaway' && i < fuelShown;
      d.position.copy(fuelCurve.getPointAt((i / fuelDots.length + phase * 2) % 1));
    });
  }

  function apply(view) {
    last = view;
    const drop = Math.min(ARM * 0.9, (1 - view.level) * 2.2);
    floatArm.rotation.z = Math.asin(drop / ARM);                          // float end swings down as fuel is used
    const surface = PIVOT.y - drop;
    fuel.scale.y = Math.max(0.02, surface + 1.08);
    fuel.position.y = -1.08 + fuel.scale.y / 2;
    needle.position.y = 0.22 - drop * (NEEDLE_ARM / ARM);                 // rigid linkage
    mixNeedle.position.y = -1.14 - view.inputs.mixture * 0.2;             // pulled clear of the passage when rich
    mixLever.rotation.z = -0.9 + view.inputs.mixture * 1.8;
    const open = ((10 + view.inputs.throttle * 72) * Math.PI) / 180;
    plate.rotation.z = open;
    lever.rotation.z = open;
    flapPivot.rotation.z = view.inputs.carbHeat ? 0.75 : -0.75;
    span(links.throttle, [0.74, 0, 0.04], lever);
    span(links.mixture, [0, -0.52, 0], mixLever);
    span(links.heat, [0, 0.44, 0.9], flapPivot);
    const iced = mode === 'cutaway' && view.ice > 0.02;
    for (const m of ice) { m.visible = iced; m.scale.set(1 - view.ice * 0.25, 1 - view.ice * 0.25, 0.4 + view.ice * 1.5); }
    placeDots();
  }

  function setMode(next) {
    if (next !== 'cutaway' && next !== 'exterior') throw new Error(`unknown view ${next}`);
    mode = next;
    for (const m of cutOnly) m.visible = mode === 'cutaway';
    for (const m of exteriorOnly) m.visible = mode === 'exterior';
    if (last) apply(last);
  }

  function highlight(partId) {
    for (const [id, meshes] of byPart) for (const m of meshes) m.material.emissive.setHex(id === partId ? 0x8a6200 : m.material.userData.glow);
  }

  setMode('cutaway');
  return { root, byPart, apply, setMode, highlight,
    tick(dt) { if (last) { phase = (phase + dt * (0.1 + last.airflow * 0.45)) % 1; placeDots(); } },
    get mode() { return mode; },
    get view() { return last; },
    refs: { floatArm, needle, fuel, mixNeedle, plate, flapPivot, ice, airDots, fuelDots, links } };
}

/** @param layer an element over the canvas for labels; @param text the words for carbLabels() */
export async function createCarbView(canvas, { onSelect, reducedMotion = false, layer = null, text = null } = {}) {
  const [THREE, { OrbitControls }, { disposeScene, disposeRenderer }] = await Promise.all([
    import('three'), import('three/addons/controls/OrbitControls.js'), import('./dispose.js')]);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(NAVY);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x1c2a44, 1.5));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(3, 4, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffd98a, 1.1); rim.position.set(-5, 2, -3); scene.add(rim);
  const fill = new THREE.DirectionalLight(0xbfd6ff, 0.7); fill.position.set(-3, 0.5, 5); scene.add(fill);
  const model = buildCarburetor(THREE);
  model.root.position.set(0.1, 0, 0);
  scene.add(model.root);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);
  camera.position.set(1.6, 1.2, 10.5);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false; controls.minDistance = 6; controls.maxDistance = 18;
  controls.target.set(0, -0.1, 0);
  controls.update();
  controls.saveState();

  const spans = new Map();
  const point = new THREE.Vector3();
  let selected = null;

  // Labels follow the model as it turns; one that would cover another moves down.
  function drawLabels() {
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (!layer || !text || !model.view || !W || !H) return;
    const list = carbLabels(model.view, text, { mode: model.mode, selected, wide: W >= 520 });
    const wanted = new Set(list.map((l) => l.key));
    for (const [k, el] of spans) el.hidden = !wanted.has(k);
    const items = list.map((l) => {
      point.set(...l.at).applyMatrix4(model.root.matrixWorld).project(camera);
      return { ...l, x: ((point.x + 1) / 2) * W, y: ((1 - point.y) / 2) * H };
    }).sort((a, b) => a.y - b.y);
    const placed = [];
    for (const item of items) {
      let el = spans.get(item.key);
      if (!el) { el = layer.appendChild(document.createElement('span')); spans.set(item.key, el); }
      if (el.textContent !== item.text) el.textContent = item.text;
      el.dataset.selected = String(!!item.selected);
      el.hidden = false;
      const w = el.offsetWidth, h = el.offsetHeight;
      const x = Math.min(Math.max(item.x - w / 2, 4), W - w - 4);
      let y = Math.min(Math.max(item.y - h / 2, 4), H - h - 4);
      const covered = (at) => placed.find((o) => x < o.x + o.w && o.x < x + w && at < o.y + o.h && o.y < at + h);
      for (let o = covered(y); o && o.y + o.h + 2 <= H - h - 4; o = covered(y)) y = o.y + o.h + 2;   // never out of view
      for (let o = covered(y); o && o.y - h - 2 >= 4; o = covered(y)) y = o.y - h - 2;               // no room below: above
      placed.push({ x, y, w, h });
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    }
  }

  const draw = () => { renderer.render(scene, camera); drawLabels(); };
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.zoom = Math.min(1, camera.aspect);                 // keep the whole model in a narrow phone viewport
    camera.updateProjectionMatrix();
    draw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  controls.addEventListener('change', draw);

  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let down = null;
  const onDown = (e) => { down = { x: e.clientX, y: e.clientY }; };
  const onUp = (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) return;     // a drag, not a tap
    const bounds = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - bounds.left) / bounds.width) * 2 - 1, -((e.clientY - bounds.top) / bounds.height) * 2 + 1);
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObject(model.root, true).find((h) => h.object.visible && h.object.userData.part);
    if (hit) onSelect?.(hit.object.userData.part);
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);
  resize();

  return {
    update(view, dt = 0) { model.apply(view); if (!reducedMotion) model.tick(dt); draw(); },
    setMode(mode) { model.setMode(mode); draw(); },
    highlight(id) { selected = id; model.highlight(id); draw(); },
    resetView() { controls.reset(); resize(); },
    dispose() {
      observer.disconnect(); controls.dispose();
      canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointerup', onUp);
      disposeScene(scene); disposeRenderer(renderer);
    },
  };
}
