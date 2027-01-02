// Systems Lab 003: procedural 3-D model of the representative carburetor (exterior and sectioned).
// buildCarburetor(THREE) has no imports or DOM, so tests can build it headless with the vendored three.js.
// createCarbView() adds the renderer, orbit controls and part picking in the browser.
// Proportions are schematic. Nothing here describes a particular carburetor.

const COLOR = { metal: 0x9aa7b8, dark: 0x3a475c, brass: 0xc9a25a, plate: 0xe8edf4, air: 0x6fc3ff, heat: 0xff9b54,
  fuel: 0x3fd0b0, ice: 0xe8f6ff, gold: 0xf4b400 };

// Passage wall as [radius, height]: bore, then the narrowing at the venturi.
const INNER = [[0.62, -1.7], [0.62, -0.75], [0.5, -0.45], [0.36, -0.2], [0.5, 0.05], [0.62, 0.35], [0.62, 2.1]];
const OUTER_R = 0.82;
const THROTTLE_Y = 1.25;
const THROAT_Y = -0.2;
const BOWL_X = -1.65;
const HALF = { phiStart: Math.PI / 2, phiLength: Math.PI };        // rear half: the front is open to the camera

export function buildCarburetor(THREE) {
  const root = new THREE.Group();
  const byPart = new Map();
  const cutOnly = [];
  const exteriorOnly = [];
  const v2 = (r, y) => new THREE.Vector2(r, y);

  function add(partId, geometry, color, { set, at, parent = root, opacity = 1 } = {}) {
    const material = new THREE.MeshStandardMaterial({ color, metalness: 0.35, roughness: 0.5, side: THREE.DoubleSide,
      transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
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
  const cylinder = (r, h, open = false, half = false) => new THREE.CylinderGeometry(r, r, h, 32, 1, open,
    half ? HALF.phiStart : 0, half ? HALF.phiLength : Math.PI * 2);

  // Throttle body: closed shell outside; sectioned wall (inner surface, outer surface, two cut faces) inside.
  add(null, cylinder(OUTER_R, 3.8, true), COLOR.metal, { set: 'exterior', at: [0, 0.2, 0] });
  add('venturi', new THREE.LatheGeometry(INNER.map(([r, y]) => v2(r, y)), 32, HALF.phiStart, HALF.phiLength), COLOR.plate, { set: 'cut' });
  add(null, cylinder(OUTER_R, 3.8, true, true), COLOR.metal, { set: 'cut', at: [0, 0.2, 0] });
  for (const sign of [-1, 1]) {
    const shape = new THREE.Shape([...INNER.map(([r, y]) => v2(sign * r, y)), v2(sign * OUTER_R, 2.1), v2(sign * OUTER_R, -1.7)]);
    add('venturi', new THREE.ShapeGeometry(shape), COLOR.dark, { set: 'cut' });
  }
  add('outlet', new THREE.TorusGeometry(0.82, 0.12, 10, 40), COLOR.metal, { at: [0, 2.12, 0] }).rotation.x = Math.PI / 2;

  // Air box, filtered and heated inlets, and the heat valve flap.
  add(null, new THREE.BoxGeometry(2.1, 0.8, 1.5), COLOR.dark, { set: 'exterior', at: [0, -2.1, 0] });
  add(null, new THREE.BoxGeometry(2.1, 0.8, 0.08), COLOR.dark, { set: 'cut', at: [0, -2.1, -0.75] });
  const inlet = (id, x, color) => { add(id, cylinder(0.36, 0.8, true), color, { at: [x, -2.1, 0] }).rotation.z = Math.PI / 2; };
  inlet('air-inlet', -1.4, COLOR.metal);
  inlet('carb-heat', 1.4, COLOR.heat);
  const flapPivot = new THREE.Group(); flapPivot.position.set(0, -2.4, 0); root.add(flapPivot);
  add('carb-heat', new THREE.BoxGeometry(0.1, 0.9, 0.7), COLOR.gold, { parent: flapPivot, at: [0, 0.45, 0] });

  // Float chamber, fuel, float, needle, seat and inlet line.
  add('float-chamber', cylinder(0.75, 1.5), COLOR.metal, { set: 'exterior', at: [BOWL_X, -0.35, 0] });
  add('float-chamber', cylinder(0.75, 1.5, true, true), COLOR.metal, { set: 'cut', at: [BOWL_X, -0.35, 0] });
  add('float-chamber', cylinder(0.75, 0.08), COLOR.metal, { set: 'cut', at: [BOWL_X, -1.12, 0] });
  const fuel = add('float-chamber', cylinder(0.7, 1), COLOR.fuel, { set: 'cut', opacity: 0.45, at: [BOWL_X, -0.7, 0] });
  const float = add('float', new THREE.TorusGeometry(0.34, 0.16, 12, 28), COLOR.brass, { set: 'cut', at: [BOWL_X, -0.3, 0] });
  float.rotation.x = Math.PI / 2;
  const needle = add('needle-seat', new THREE.ConeGeometry(0.1, 0.34, 16), COLOR.plate, { set: 'cut', at: [BOWL_X, 0.22, 0] });
  add('needle-seat', new THREE.TorusGeometry(0.12, 0.04, 8, 20), COLOR.brass, { set: 'cut', at: [BOWL_X, 0.42, 0] }).rotation.x = Math.PI / 2;
  add('needle-seat', cylinder(0.09, 0.6), COLOR.brass, { at: [BOWL_X, 0.72, 0] });

  // Fuel passage from the chamber floor to the nozzle, with the mixture needle under it.
  const fuelCurve = new THREE.CatmullRomCurve3([[BOWL_X + 0.35, -1.0, 0], [-0.9, -1.0, 0], [-0.55, -0.7, 0], [-0.2, -0.32, 0], [-0.04, -0.18, 0]]
    .map((p) => new THREE.Vector3(...p)));
  add('discharge-nozzle', new THREE.TubeGeometry(fuelCurve, 40, 0.07, 10), COLOR.brass, { set: 'cut', opacity: 0.6 });
  add('discharge-nozzle', cylinder(0.09, 0.3, true), COLOR.brass, { set: 'cut', at: [0, -0.2, 0] });
  const mixNeedle = add('mixture', new THREE.ConeGeometry(0.11, 0.4, 16), COLOR.plate, { set: 'cut', at: [-0.9, -1.35, 0] });
  const mixLever = new THREE.Group(); mixLever.position.set(-1.0, -1.3, 0.8); root.add(mixLever);
  add('mixture', new THREE.BoxGeometry(0.14, 0.6, 0.1), COLOR.plate, { parent: mixLever, at: [0, -0.3, 0] });

  // Throttle disc on its shaft, and the lever outside the body.
  const plate = new THREE.Group(); plate.position.set(0, THROTTLE_Y, 0); root.add(plate);
  add('throttle', cylinder(0.6, 0.07), COLOR.plate, { parent: plate, set: 'cut' });
  add('throttle', cylinder(0.07, 1.9), COLOR.brass, { at: [0, THROTTLE_Y, 0] }).rotation.x = Math.PI / 2;
  const lever = new THREE.Group(); lever.position.set(0, THROTTLE_Y, 0.98); root.add(lever);
  add('throttle', new THREE.BoxGeometry(0.75, 0.14, 0.1), COLOR.plate, { parent: lever, at: [0.38, 0, 0] });

  // Ice rings at the venturi and around the throttle valve.
  const iceRing = (y, r) => {
    const m = add(null, new THREE.TorusGeometry(r, 0.14, 10, 32, Math.PI), COLOR.ice, { at: [0, y, 0] });
    m.rotation.x = -Math.PI / 2; m.visible = false; return m;
  };
  const ice = [iceRing(THROAT_Y, 0.36), iceRing(THROTTLE_Y, 0.6)];

  // Flow markers. Positions are advanced by tick(); the count shown follows the strength of the flow.
  const airPaths = {
    filtered: new THREE.CatmullRomCurve3([[-1.9, -2.1, 0], [-0.6, -2.1, 0], [0, -1.7, 0], [0, THROAT_Y, 0], [0, 2.4, 0]].map((p) => new THREE.Vector3(...p))),
    heated: new THREE.CatmullRomCurve3([[1.9, -2.1, 0], [0.6, -2.1, 0], [0, -1.7, 0], [0, THROAT_Y, 0], [0, 2.4, 0]].map((p) => new THREE.Vector3(...p))),
  };
  const dots = (count, radius, color) => Array.from({ length: count }, () => add(null, new THREE.SphereGeometry(radius, 8, 6), color, { set: 'cut' }));
  const airDots = dots(28, 0.055, COLOR.air);
  const fuelDots = dots(10, 0.05, COLOR.fuel);
  let phase = 0;
  let last = null;
  let mode = 'cutaway';
  let selected = null;

  function placeDots() {
    if (!last) return;
    const path = airPaths[last.words.airPath];
    const airShown = Math.round(airDots.length * (last.engine === 'stopped' ? 0.15 : last.airflow));
    airDots.forEach((d, i) => {
      d.visible = mode === 'cutaway' && i < airShown;
      d.position.copy(path.getPointAt(((i * 0.618) + phase) % 1));
      d.position.x += ((i % 3) - 1) * 0.08;
      d.material.color.setHex(last.inputs.carbHeat ? COLOR.heat : COLOR.air);
    });
    const fuelShown = Math.round(fuelDots.length * Math.min(1, last.fuelFlow));
    fuelDots.forEach((d, i) => {
      d.visible = mode === 'cutaway' && i < fuelShown;
      d.position.copy(fuelCurve.getPointAt((i / fuelDots.length + phase * 2) % 1));
    });
  }

  function apply(view) {
    last = view;
    const level = view.level;
    const surface = -0.25 - (1 - level) * 2.2;
    fuel.scale.y = Math.max(0.02, surface + 1.08);
    fuel.position.y = -1.08 + fuel.scale.y / 2;
    float.position.y = surface;
    needle.position.y = 0.22 - view.needle * 0.12;
    mixNeedle.position.y = -1.22 - view.inputs.mixture * 0.22;
    mixLever.rotation.z = -0.9 + view.inputs.mixture * 1.8;
    const open = ((10 + view.inputs.throttle * 72) * Math.PI) / 180;
    plate.rotation.z = open;
    lever.rotation.z = open;
    flapPivot.rotation.z = view.inputs.carbHeat ? 0.75 : -0.75;
    const iced = mode === 'cutaway' && view.ice > 0.02;
    for (const m of ice) { m.visible = iced; m.scale.z = 0.2 + view.ice; m.scale.x = m.scale.y = 1 - view.ice * 0.12; }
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
    selected = partId;
    for (const [id, meshes] of byPart) for (const m of meshes) m.material.emissive.setHex(id === selected ? 0x8a6200 : 0x000000);
  }

  setMode('cutaway');
  return { root, byPart, apply, setMode, highlight,
    tick(dt) { if (last) { phase = (phase + dt * (0.1 + last.airflow * 0.45)) % 1; placeDots(); } },
    get mode() { return mode; },
    refs: { float, fuel, needle, plate, flapPivot, ice, airDots, fuelDots } };
}

export async function createCarbView(canvas, { onSelect, reducedMotion = false } = {}) {
  const [THREE, { OrbitControls }, { disposeScene, disposeRenderer }] = await Promise.all([
    import('three'), import('three/addons/controls/OrbitControls.js'), import('./dispose.js')]);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x1c2a44, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.8); key.position.set(3, 4, 6); scene.add(key);
  const model = buildCarburetor(THREE);
  model.root.position.set(0.3, 0, 0);
  scene.add(model.root);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);
  camera.position.set(1.6, 1.2, 10);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false; controls.minDistance = 6; controls.maxDistance = 18;

  const draw = () => renderer.render(scene, camera);
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.zoom = Math.min(1, camera.aspect * 1.05);          // keep the whole model in a narrow phone viewport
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
    const box = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1);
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
    highlight(id) { model.highlight(id); draw(); },
    dispose() {
      observer.disconnect(); controls.dispose();
      canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointerup', onUp);
      disposeScene(scene); disposeRenderer(renderer);
    },
  };
}
