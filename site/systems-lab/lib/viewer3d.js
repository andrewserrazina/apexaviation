// AIR-001 PA-28-140 exterior viewer for the Systems Lab (Three.js r170, vendored, MIT). Adapted from the APOS AIR-001
// explorer (modules/aircraft/viewer). Loaded lazily by app.js, so the rest of the lab works without WebGL.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { disposeScene, disposeRenderer } from './dispose.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const HIGHLIGHT = new THREE.Color(0xf4b400);   // Apex gold

export function createAircraftViewer({ canvas, glbUrl, onSelect = () => {}, onReady = () => {}, onError = () => {} }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1f3a);
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x1a2436, 1.4));
  const key = new THREE.DirectionalLight(0xfff1dc, 3.0);
  key.position.set(7, 12, -5);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xf4c96a, 1.2);
  rim.position.set(-9, 4, 3);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xbcd2ff, 0.6);
  fill.position.set(-4, 2, -9);
  scene.add(fill);

  const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 200);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.minDistance = 1.0;
  controls.maxDistance = 40;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

  const state = { components: new Map(), selected: null, centre: new THREE.Vector3(), radius: 5, ready: false, anim: null };
  const VIEWS = {
    three_quarter: new THREE.Vector3(0.75, 0.42, -0.62),
    left: new THREE.Vector3(0, 0.05, -1),
    front: new THREE.Vector3(1, 0.08, 0),
    below_left: new THREE.Vector3(0.35, -0.55, -0.75),
  };

  function flyTo(target, position, ms = 700) {
    const from = { t: controls.target.clone(), p: camera.position.clone() };
    const t0 = performance.now();
    state.anim = () => {
      const u = Math.min(1, (performance.now() - t0) / ms);
      const e = u * u * (3 - 2 * u);
      controls.target.lerpVectors(from.t, target, e);
      camera.position.lerpVectors(from.p, position, e);
      if (u >= 1) state.anim = null;
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { state.anim(); state.anim = null;
      controls.target.copy(target); camera.position.copy(position); }
  }
  function setView(name) {
    const dir = VIEWS[name];
    if (!dir || !state.ready) return;
    flyTo(state.centre.clone(), state.centre.clone().addScaledVector(dir.clone().normalize(), state.radius * 2.5));
  }
  function setHighlight(obj, on) {
    if (!obj) return;
    if (on) {
      obj.userData._orig = obj.material;
      const m = obj.material.clone();
      m.emissive = HIGHLIGHT.clone();
      m.emissiveIntensity = 0.6;
      obj.material = m;
    } else if (obj.userData._orig) {
      obj.material.dispose();
      obj.material = obj.userData._orig;
      delete obj.userData._orig;
    }
  }
  function select(name) {
    if (state.selected) setHighlight(state.components.get(state.selected), false);
    const obj = name ? state.components.get(name) : null;
    state.selected = obj ? name : null;
    if (obj) setHighlight(obj, true);
    onSelect(obj ? { name, ...obj.userData } : null);
  }
  function focusComponent(name) {
    const obj = state.components.get(name);
    if (!obj) return false;
    select(name);
    const c = new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3());
    flyTo(c, c.clone().add(new THREE.Vector3(1.4, -0.9, -2.0)));
    return true;
  }

  const ray = new THREE.Raycaster();
  const down = { x: 0, y: 0, t: 0, id: null };
  canvas.addEventListener('pointerdown', e => Object.assign(down, { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId }));
  canvas.addEventListener('pointerup', e => {
    if (e.pointerId !== down.id || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6 || performance.now() - down.t > 600) return;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const hits = ray.intersectObjects([...state.components.values()], false);
    select(hits.length ? hits[0].object.name : null);
  });

  let running = true;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const pr = renderer.getPixelRatio();
    if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr)) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
  }
  function loop() {
    if (!running) return;
    resize();
    if (state.anim) state.anim();
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }

  new GLTFLoader().load(glbUrl, gltf => {
    scene.add(gltf.scene);
    gltf.scene.traverse(o => {
      if (o.isMesh && o.userData?.node_type === 'component') { state.components.set(o.name, o); o.material.side = THREE.FrontSide; }
    });
    const box = new THREE.Box3().setFromObject(gltf.scene);
    box.getCenter(state.centre);
    state.radius = box.getSize(new THREE.Vector3()).length() / 2;
    controls.target.copy(state.centre);
    camera.position.copy(state.centre).addScaledVector(VIEWS.three_quarter.clone().normalize(), state.radius * 2.5);
    state.ready = true;
    onReady({ components: state.components.size, disclaimer: gltf.scene.getObjectByName('PA28_140')?.userData?.disclaimer });
  }, undefined, err => onError(err));
  requestAnimationFrame(loop);

  return {
    select, focusComponent, setView,
    pause() { running = false; },
    dispose() { running = false; controls.dispose(); disposeScene(scene); disposeRenderer(renderer); },
    resume() { if (!running) { running = true; requestAnimationFrame(loop); } },
    get ready() { return state.ready; },
    components: () => [...state.components.keys()].sort(),
    selected: () => state.selected,
    screenPos(name) {
      const o = state.components.get(name);
      const p = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).project(camera);
      const r = canvas.getBoundingClientRect();
      return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height };
    },
  };
}
