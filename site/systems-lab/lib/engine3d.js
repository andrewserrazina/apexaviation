// Systems Lab 002: procedural, representative O-360 four-cylinder engine (three.js).
// Built at runtime from the package manifest's dimensions. Not a Lycoming drawing: proportions come from bore,
// stroke and an educational rod ratio; layout, fins and valve positions are schematic (see manifest.approximations).
//
// Frame: +x forward (propeller end), +y up, +z = right side as seen from behind the engine. Odd cylinders on the
// right (+z), even on the left (-z) -- numbering and rotation sense are PENDING verification (manifest.review).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { disposeScene, disposeRenderer } from './dispose.js';

const S = 0.1;                       // scene units per inch
const COLORS = {
  case: 0x8a9099, barrel: 0x9aa3ad, fins: 0x7c848e, head: 0x6f7780, crank: 0xb7bec7, rod: 0xc9ced6,
  piston: 0xd9dde2, intake: 0x3b82f6, exhaust: 0xef4444, focus: 0xf4b400,
};
const GAS = { intake: 0x60a5fa, compression: 0x2563eb, power: 0xf97316, exhaust: 0x9ca3af };

export function createEngineView(canvas, { manifest, cycle, onSelect, reducedMotion = false }) {
  const g = manifest.geometry;
  const m = manifest.model;
  const bore = m.bore_in * S, stroke = m.stroke_in * S, r = m.crank_radius_in * S;
  const deck = g.deck_offset_in * S;                     // crank centre -> piston pin at TDC
  const clear = Math.max(g.clearance_depth_in * S, 0.05);
  const pistonH = bore * 0.62, pinBelowCrown = pistonH * 0.45;
  const barrelInner = deck - stroke + pinBelowCrown - pistonH - 0.05;   // just inside the piston skirt at BDC
  const barrelOuter = deck + pinBelowCrown + clear;                   // crown at TDC + clearance = head face
  const rotSense = -1;                                   // clockwise viewed from the rear (pending verification)

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1627);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 200);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !reducedMotion;
  controls.minDistance = 2.5; controls.maxDistance = 14;
  scene.add(new THREE.HemisphereLight(0xdbe8ff, 0x1a2333, 1.3));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(4, 7, 5); scene.add(key);
  const fill = new THREE.DirectionalLight(0x9fb7ff, 0.7); fill.position.set(-5, 2, -4); scene.add(fill);

  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.45, ...extra });
  const ghost = (color) => mat(color, { transparent: true, opacity: 0.14, depthWrite: false });
  const pickables = [];
  const tag = (mesh, kind, cylinder = null) => { mesh.userData = { kind, cylinder }; pickables.push(mesh); return mesh; };

  // ---- crankcase + crankshaft (along x)
  const caseLen = (2 * g.cylinder_pitch_in + g.cylinder_stagger_in + 4) * S;
  const caseMatSolid = mat(COLORS.case), caseMatGhost = ghost(COLORS.case);
  const crankcase = tag(new THREE.Mesh(new THREE.BoxGeometry(caseLen, bore * 1.7, deck * 1.25), caseMatSolid), 'crankcase');
  scene.add(crankcase);
  const shaft = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, caseLen * 1.15, 24), mat(COLORS.crank)), 'crank');
  shaft.rotation.z = Math.PI / 2; scene.add(shaft);
  const prop = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.08, 40), mat(COLORS.crank));
  prop.rotation.z = Math.PI / 2; prop.position.x = caseLen * 0.62; scene.add(prop);

  // ---- cylinders
  const cyls = {};
  const xFor = (num) => {
    const L = g.layout[String(num)];
    const side = L.side === 'right' ? 1 : -1;
    const x = ((0.5 - L.rank) * g.cylinder_pitch_in + side * g.cylinder_stagger_in / 2) * S;
    return { x, side };
  };
  for (const num of cycle.cylinders) {
    const { x, side } = xFor(num);
    const group = new THREE.Group(); group.position.x = x; scene.add(group);
    const axis = new THREE.Vector3(0, 0, side);
    const along = (d) => axis.clone().multiplyScalar(d);
    const orient = (mesh) => { mesh.rotation.x = Math.PI / 2; return mesh; };   // cylinder geometry y -> z

    const barrelLen = barrelOuter - barrelInner;
    const barrelSolid = mat(COLORS.barrel), barrelGhost = ghost(COLORS.barrel);
    const barrel = tag(orient(new THREE.Mesh(new THREE.CylinderGeometry(bore / 2 + 0.06, bore / 2 + 0.06, barrelLen, 40, 1, true), barrelSolid)), 'barrel', num);
    barrel.material.side = THREE.DoubleSide;
    barrel.position.copy(along(barrelInner + barrelLen / 2)); group.add(barrel);
    const fins = new THREE.Group();
    for (let i = 0; i < 7; i++) {
      const fin = orient(new THREE.Mesh(new THREE.CylinderGeometry(bore / 2 + 0.2, bore / 2 + 0.2, 0.025, 36), mat(COLORS.fins)));
      fin.position.copy(along(barrelInner + barrelLen * (0.35 + i * 0.09))); fins.add(fin);
    }
    group.add(fins);
    const headSolid = mat(COLORS.head), headGhost = ghost(COLORS.head);
    const head = tag(new THREE.Mesh(new THREE.BoxGeometry(bore * 1.25, bore * 1.25, 0.55), headSolid), 'head', num);
    head.position.copy(along(barrelOuter + 0.275)); group.add(head);

    // valves (schematic positions): intake upper, exhaust lower
    const valve = (color, yOff, kind) => {
      const v = new THREE.Group();
      const stem = orient(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.45, 12), mat(color, { emissive: color, emissiveIntensity: 0.15 })));
      stem.position.copy(along(0.225));
      const disc = orient(new THREE.Mesh(new THREE.CylinderGeometry(bore * 0.17, bore * 0.17, 0.03, 24), mat(color, { emissive: color, emissiveIntensity: 0.2 })));
      tag(disc, kind, num); tag(stem, kind, num);
      v.add(stem, disc); v.position.set(0, yOff, 0); group.add(v);
      return v;
    };
    const intakeV = valve(COLORS.intake, bore * 0.22, 'intake_valve');
    const exhaustV = valve(COLORS.exhaust, -bore * 0.22, 'exhaust_valve');

    const gas = orient(new THREE.Mesh(new THREE.CylinderGeometry(bore / 2 - 0.02, bore / 2 - 0.02, 1, 32),
      new THREE.MeshBasicMaterial({ color: GAS.intake, transparent: true, opacity: 0.35, depthWrite: false })));
    group.add(gas);
    const piston = tag(orient(new THREE.Mesh(new THREE.CylinderGeometry(bore / 2 - 0.015, bore / 2 - 0.015, pistonH, 36), mat(COLORS.piston))), 'piston', num);
    group.add(piston);
    const rod = tag(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 1), mat(COLORS.rod)), 'rod', num);
    group.add(rod);
    const pin = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.34, 18), mat(COLORS.crank)), 'crank', num);
    pin.rotation.z = Math.PI / 2; group.add(pin);
    const spark = new THREE.PointLight(0xffb347, 0, 2.2); spark.position.copy(along(barrelOuter - 0.02)); group.add(spark);
    const label = makeLabel(String(num)); label.position.copy(along(barrelOuter + 0.75)).add(new THREE.Vector3(0, bore * 0.85, 0)); group.add(label);

    cyls[num] = { group, side, axis, along, barrel, barrelSolid, barrelGhost, fins, head, headSolid, headGhost,
      piston, rod, pin, gas, intakeV, exhaustV, spark, label };
  }

  function makeLabel(text) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = '#0B1F3A'; x.beginPath(); x.arc(64, 64, 56, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#F4B400'; x.lineWidth = 8; x.stroke();
    x.fillStyle = '#ffffff'; x.font = 'bold 72px Montserrat, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, 64, 68);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
    s.scale.set(0.42, 0.42, 1); s.renderOrder = 10;
    return s;
  }

  // ---- state
  let view = 'exterior', focus = 'all', timing = 'simplified', lastState = null;

  function update(state) {
    lastState = state;
    for (const cs of state.cylinders) {
      const c = cyls[cs.cylinder];
      const a = (cs.local_deg * Math.PI) / 180;
      // crankpin: angle measured from the cylinder axis, rotating in the engine's sense
      const crankpin = c.along(r * Math.cos(a)).add(new THREE.Vector3(0, rotSense * r * Math.sin(a) * c.side, 0));
      const pinD = cs.pin_distance_in * S;
      const pistonPin = c.along(pinD);
      const crown = pinD + pinBelowCrown;
      c.piston.position.copy(c.along(crown - pistonH / 2));
      c.pin.position.copy(crankpin);
      const mid = crankpin.clone().add(pistonPin).multiplyScalar(0.5);
      c.rod.position.copy(mid);
      c.rod.scale.z = crankpin.distanceTo(pistonPin);
      c.rod.lookAt(c.group.localToWorld(pistonPin.clone()));
      // gas column between crown and head face
      const gasLen = Math.max(barrelOuter - crown, 0.01);
      c.gas.scale.y = gasLen;
      c.gas.position.copy(c.along(crown + gasLen / 2));
      const col = cs.burning ? 0xffa040 : GAS[cs.phase];
      c.gas.material.color.setHex(col);
      c.gas.material.opacity = cs.burning ? 0.65 : 0.32;
      // valves move inward (toward the crank) when they open
      const lift = 0.18;
      c.intakeV.position.copy(c.along(barrelOuter - 0.02 - lift * cs.intake_lift)).setY(bore * 0.22);
      c.exhaustV.position.copy(c.along(barrelOuter - 0.02 - lift * cs.exhaust_lift)).setY(-bore * 0.22);
      c.spark.intensity = reducedMotion ? 0 : (cs.burning ? 2.5 * (1 - Math.min(1, (cs.local_deg - cycle.sparkLocal) / 60)) : 0);
    }
  }

  function applyView() {
    const cut = view === 'cutaway';
    crankcase.material = cut ? caseMatGhost : caseMatSolid;
    for (const [num, c] of Object.entries(cyls)) {
      const dim = focus !== 'all' && Number(num) !== focus;
      c.barrel.material = cut ? c.barrelGhost : c.barrelSolid;
      c.head.material = cut ? c.headGhost : c.headSolid;
      c.fins.visible = !cut;
      c.gas.visible = cut;
      c.group.traverse((o) => { if (o.isMesh && o !== c.gas) { o.material.transparent = o.material.transparent || dim; } });
      c.piston.material.opacity = dim ? 0.25 : 1; c.piston.material.transparent = dim;
      c.rod.material.opacity = dim ? 0.25 : 1; c.rod.material.transparent = dim;
      c.gas.material.visible = cut && !dim;
      c.label.material.color.setHex(Number(num) === focus ? 0xffe08a : 0xffffff);
    }
  }

  function setView(v) { view = v; applyView(); }
  function setFocus(f) { focus = f === 'all' ? 'all' : Number(f); applyView(); }
  function setTiming(t) { timing = t; }

  function frame(name) {
    const views = {
      three_quarter: [6.2, 3.4, 6.0], rear: [-8.5, 1.8, 0.01], top: [0.01, 9, 0.6], right: [0.6, 1.2, 8.5],
    };
    // Pull in closer on landscape canvases; portrait (phones) needs the distance for the narrower horizontal FOV.
    const k = camera.aspect >= 1 ? 0.7 : 0.85;
    const p = (views[name] || views.three_quarter).map((v) => v * k);
    camera.position.set(...p); controls.target.set(0, 0, 0); controls.update();
  }

  // ---- picking
  const ray = new THREE.Raycaster(); const ptr = new THREE.Vector2(); const down = { x: 0, y: 0 };
  canvas.addEventListener('pointerdown', (e) => { down.x = e.clientX; down.y = e.clientY; });
  canvas.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;      // a drag, not a tap
    const rect = canvas.getBoundingClientRect();
    ptr.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(pickables.filter((o) => o.visible && o.material.visible !== false), false)
      .find((h) => !(view === 'cutaway' && ['barrel', 'head', 'crankcase'].includes(h.object.userData.kind)));
    if (hit && onSelect) onSelect(hit.object.userData);
  });

  // ---- render loop + resize
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  let running = true;
  renderer.setAnimationLoop(() => { if (!running) return; controls.update(); renderer.render(scene, camera); });

  resize(); frame('three_quarter'); applyView();
  return { update, setView, setFocus, setTiming, frame, get view() { return view; }, get focus() { return focus; },
    get timing() { return timing; }, get state() { return lastState; }, stop() { running = false; renderer.setAnimationLoop(null); },
    dispose() { running = false; ro.disconnect(); controls.dispose(); disposeScene(scene); disposeRenderer(renderer); } };
}
