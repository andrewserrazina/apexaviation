// Systems Lab 002: procedural, representative O-360 four-cylinder engine (three.js), R3 technical-illustration model.
// Built at runtime from the package manifest's dimensions. Not a Lycoming drawing: bore, stroke, crank radius, rod
// length (educational ratio), cylinder pitch/stagger and deck height come from the manifest; everything else
// (fins, head and rocker-box shape, valve, spring, rocker and pushrod layout, spark-plug placement, crankcase form)
// is REPRESENTATIVE illustration geometry, sized from the bore so proportions read correctly. See REPRESENTATIVE below
// and docs/systems-lab-v0.2/LAB002_R3_ENGINE_MODEL.md.
//
// Frame: +x forward (propeller end), +y up, +z = right side as seen from behind the engine. Odd cylinders on the
// right (+z), even on the left (-z), per manifest.geometry.layout. Mechanics (piston, rod and crank positions, valve
// lift, spark) come only from the cycle model (lib/o360-cycle.js); this file draws them.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { disposeScene, disposeRenderer } from './dispose.js';

const S = 0.1;                       // scene units per inch

/** Illustration-only proportions (multiples of the bore or scene units). None is a Lycoming dimension. */
export const REPRESENTATIVE = Object.freeze({
  valveOffset: 0.22,        // valve centres at +/- this x bore, fore and aft of the cylinder axis (schematic)
  valveHead: 0.17,          // valve head radius x bore
  valveLiftVisual: 0.10,    // scene units of travel at full normalised lift (exaggerated for visibility)
  headLength: 0.40,         // cylinder head length, scene units
  pushrodDrop: 0.43,        // pushrods run beneath the cylinder at this depth (scene units below the axis)
  caseHalfDepth: 0.63,      // crankcase half-width to the cylinder pads
  caseHalfHeight: 0.46,
});

const COLORS = {
  case: 0x9aa2ab, barrel: 0x8c949d, fins: 0x6a737d, head: 0xaab2bb, rockerBox: 0x7f8892, crank: 0xc8ced6, rod: 0xb9c0c9,
  piston: 0xd8dce1, pushrod: 0xb3b9c1, spring: 0x8e959d, ceramic: 0xefede7, plugMetal: 0x9ca2a8,
  intake: 0x3b82f6, exhaust: 0xef4444, focus: 0xf4b400, cut: 0xd4a73a, seam: 0x4b525a,
};
const GAS = { intake: 0x60a5fa, compression: 0x2563eb, power: 0xf97316, exhaust: 0x9ca3af };
const HIGHLIGHT = new THREE.Color(0xf4b400);

export function createEngineView(canvas, { manifest, cycle, onSelect, reducedMotion = false }) {
  const g = manifest.geometry;
  const m = manifest.model;
  const R7 = REPRESENTATIVE;
  const bore = m.bore_in * S, stroke = m.stroke_in * S, r = m.crank_radius_in * S, rodLen = m.rod_length_in * S;
  const R = bore / 2;
  const deck = g.deck_offset_in * S;                     // crank centre -> piston pin at TDC
  const clear = Math.max(g.clearance_depth_in * S, 0.05);
  const pistonH = bore * 0.62, pinBelowCrown = pistonH * 0.45;
  const barrelInner = deck - stroke + pinBelowCrown - pistonH - 0.05;   // just inside the piston skirt at BDC
  const barrelOuter = deck + pinBelowCrown + clear;                   // crown at TDC + clearance = head face
  const headEnd = barrelOuter + R7.headLength;
  const rotSense = -1;                                   // clockwise viewed from the rear (Operator's Manual 60297-12)
  const valveX = bore * R7.valveOffset;
  const stemLen = 0.56;
  const rockerD = barrelOuter + stemLen + 0.025;         // rocker pivot plane (axial distance)
  const caseZ = R7.caseHalfDepth, caseY = R7.caseHalfHeight;

  // ------------------------------------------------------------------ renderer, scene, lighting
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.localClippingEnabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1627);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 200);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !reducedMotion;
  controls.dampingFactor = 0.09;
  controls.enablePan = false;
  controls.maxPolarAngle = Math.PI * 0.86;

  // Three-light studio rig (no environment map: on low-end phone GPUs and software renderers the image-based
  // lighting cost about 2.4x the frame time for a barely visible difference; see LAB002_R3_ENGINE_MODEL.md).
  scene.add(new THREE.HemisphereLight(0xe3ecff, 0x1a2333, 1.05));
  const key = new THREE.DirectionalLight(0xffffff, 2.1); key.position.set(4, 7, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fb7ff, 0.9); rim.position.set(-5, 3, -5); scene.add(rim);

  // ------------------------------------------------------------------ materials
  // Every shell (crankcase, barrel, head, plug) has a solid material and a section material. The section material
  // clips away everything above the plane through the cylinder axes and shows the cut faces in matte gold, so the
  // cutaway reads as a clean technical section rather than a ghost.
  const sectionPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);     // keeps y <= 0
  const allMats = new Set();
  const mat = (color, metalness = 0.55, roughness = 0.42, extra = {}) => {
    const x = new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
    allMats.add(x); return x;
  };
  const sectionOf = (solid) => {
    const x = solid.clone();
    x.side = THREE.DoubleSide;
    x.clippingPlanes = [sectionPlane];
    x.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.70, 0.55, 0.24);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n if (!gl_FrontFacing) metalnessFactor = 0.0;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n if (!gl_FrontFacing) roughnessFactor = 0.85;');
    };
    x.customProgramCacheKey = () => 'apex-section';
    allMats.add(x); return x;
  };
  const ghostOf = (solid) => { const x = solid.clone(); x.transparent = true; x.opacity = 0.07; x.depthWrite = false; allMats.add(x); return x; };

  const pickables = [];
  const shells = [];              // { mesh, solid, cut } swapped by setView
  const ghosts = [];              // { mesh, solid, ghost } solid outside, faint in cutaway
  const tag = (mesh, kind, cylinder = null) => { mesh.userData = { kind, cylinder }; pickables.push(mesh); return mesh; };
  const shell = (geo, solid) => { const mesh = new THREE.Mesh(geo, solid); shells.push({ mesh, solid, cut: sectionOf(solid) }); return mesh; };

  // ------------------------------------------------------------------ geometry helpers
  /** Closed, counter-clockwise (r, d) profile -> solid of revolution about local +y. */
  const lathe = (pts, seg = 40) => {
    let a = 0;
    for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; a += x1 * y2 - x2 * y1; }
    const v = (a < 0 ? [...pts].reverse() : pts).map(([x, y]) => new THREE.Vector2(Math.max(x, 0), y));
    v.push(v[0].clone());
    return new THREE.LatheGeometry(v, seg);
  };
  const roundedRect = (w, h, rad) => {
    const s = new THREE.Shape(); const x = -w / 2, y = -h / 2;
    s.moveTo(x + rad, y); s.lineTo(x + w - rad, y); s.quadraticCurveTo(x + w, y, x + w, y + rad);
    s.lineTo(x + w, y + h - rad); s.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    s.lineTo(x + rad, y + h); s.quadraticCurveTo(x, y + h, x, y + h - rad);
    s.lineTo(x, y + rad); s.quadraticCurveTo(x, y, x + rad, y);
    return s;
  };
  /** Extrude a (z, y) section along x, centred on x = cx. */
  const extrudeX = (shape, len, cx = 0, bevel = 0.02) => {
    const geo = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 6 });
    geo.translate(0, 0, -len / 2);
    geo.rotateY(Math.PI / 2);           // shape x -> -z, extrude z -> +x
    geo.translate(cx, 0, 0);
    return geo;
  };
  const prep = (geo) => { geo.deleteAttribute('uv'); return geo.index ? geo.toNonIndexed() : geo; };   // mergeable

  // ------------------------------------------------------------------ crankcase (representative form)
  const caseLen = (2 * g.cylinder_pitch_in + g.cylinder_stagger_in + 4) * S;
  const caseSolid = mat(COLORS.case, 0.35, 0.5);
  const caseOuter = roundedRect(caseZ * 2, caseY * 2, 0.16);
  const caseShell = caseOuter.clone(); caseShell.holes.push(new THREE.Path(roundedRect(caseZ * 2 - 0.09, caseY * 2 - 0.09, 0.12).getPoints(10).reverse()));
  const caseGeo = mergeGeometries([
    prep(extrudeX(caseShell, caseLen - 0.09, 0, 0.02)),
    prep(extrudeX(roundedRect(caseZ * 2, caseY * 2, 0.16), 0.045, caseLen / 2 - 0.0225, 0.01)),        // front wall
    prep(extrudeX(roundedRect(caseZ * 2, caseY * 2, 0.16), 0.045, -caseLen / 2 + 0.0225, 0.01)),       // rear wall
  ]);
  const crankcase = tag(shell(caseGeo, caseSolid), 'crankcase'); scene.add(crankcase);
  const noseGeo = new THREE.CylinderGeometry(0.17, 0.3, 0.26, 40); noseGeo.rotateZ(-Math.PI / 2); noseGeo.translate(caseLen / 2 + 0.13, 0, 0);
  const nose = tag(shell(noseGeo, caseSolid), 'crankcase'); scene.add(nose);
  const accessory = tag(shell(extrudeX(roundedRect(0.9, 0.62, 0.12), 0.16, -caseLen / 2 - 0.1, 0.02), mat(COLORS.case, 0.35, 0.5)), 'crankcase');
  scene.add(accessory);
  const sump = tag(new THREE.Mesh(extrudeX(roundedRect(0.76, 0.2, 0.08), caseLen * 0.72, -0.08, 0.02), mat(COLORS.case, 0.35, 0.5)), 'crankcase');
  sump.position.y = -caseY - 0.09; scene.add(sump);
  // parting line along the top and bottom (vertically split case, as on horizontally opposed engines generally)
  const seamMat = mat(COLORS.seam, 0.2, 0.7);
  for (const y of [caseY + 0.022, -caseY - 0.022]) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(caseLen - 0.1, 0.006, 0.008), seamMat); s.position.y = y; scene.add(s);
    if (y > 0) shells.push({ mesh: s, solid: seamMat, cut: sectionOf(seamMat) });
  }

  // ------------------------------------------------------------------ crankshaft: journal, propeller flange
  const crankMat = mat(COLORS.crank, 0.75, 0.3);
  const journalGeo = new THREE.CylinderGeometry(0.1, 0.1, caseLen + 0.3, 28); journalGeo.rotateZ(Math.PI / 2);
  const journal = tag(new THREE.Mesh(journalGeo, crankMat), 'crank'); scene.add(journal);
  const flange = new THREE.Group(); flange.position.x = caseLen / 2 + 0.3; scene.add(flange);
  const flangeParts = [new THREE.CylinderGeometry(0.31, 0.31, 0.05, 48), new THREE.CylinderGeometry(0.12, 0.14, 0.12, 32)];
  flangeParts[1].translate(0, 0.07, 0);
  for (let i = 0; i < 6; i++) {                       // six bolt heads so the turning crankshaft is visible from outside
    const b = new THREE.CylinderGeometry(0.028, 0.028, 0.03, 6); const t = (i / 6) * Math.PI * 2;
    b.translate(Math.sin(t) * 0.235, 0.038, Math.cos(t) * 0.235); flangeParts.push(b);
  }
  const flangeGeo = mergeGeometries(flangeParts.map(prep)); flangeGeo.rotateZ(-Math.PI / 2);
  const flangeMesh = tag(new THREE.Mesh(flangeGeo, crankMat), 'crank'); flange.add(flangeMesh);

  // ------------------------------------------------------------------ shared per-cylinder geometry
  // Barrel: steel sleeve, mounting flange at the case pad, thin cooling fins (one lathe = one draw call).
  const Ro = R + 0.028, Rf = R + 0.115, Rfl = R + 0.10;
  const barrelPts = [[R, barrelInner], [Ro, barrelInner], [Ro, caseZ - 0.005], [Rfl, caseZ - 0.005], [Rfl, caseZ + 0.025], [Ro, caseZ + 0.025]];
  for (let f = caseZ + 0.065; f < barrelOuter - 0.03; f += 0.042) barrelPts.push([Ro, f], [Rf, f], [Rf, f + 0.011], [Ro, f + 0.011]);
  barrelPts.push([Ro, barrelOuter], [R, barrelOuter]);
  const barrelGeo = lathe(barrelPts, 26);
  // Head: aluminium, deeper fins, shallow combustion-chamber roof.
  const Rh = R + 0.05, Rhf = R + 0.14;
  const headPts = [[0, barrelOuter + 0.028], [R * 0.8, barrelOuter + 0.014], [R, barrelOuter + 0.002], [Rh, barrelOuter + 0.002]];
  for (let f = barrelOuter + 0.04; f < headEnd - 0.03; f += 0.046) headPts.push([Rh, f], [Rhf, f], [Rhf, f + 0.016], [Rh, f + 0.016]);
  headPts.push([Rh, headEnd - 0.01], [Rh - 0.03, headEnd + 0.015], [0, headEnd + 0.015]);
  const headGeo = lathe(headPts, 26);
  // Piston: crown, three ring grooves, hollow skirt.
  const Rp = R - 0.006, H2 = pistonH / 2;
  const pistonPts = [[Rp - 0.022, -H2], [Rp, -H2]];
  for (const t of [0.084, 0.062, 0.040]) { const y0 = H2 - t - 0.0045; pistonPts.push([Rp, y0], [Rp - 0.012, y0], [Rp - 0.012, y0 + 0.009], [Rp, y0 + 0.009]); }
  pistonPts.push([Rp, H2], [0, H2], [0, H2 - 0.05], [Rp - 0.022, H2 - 0.05]);
  const pistonGeo = lathe(pistonPts, 28);
  const wristGeo = new THREE.CylinderGeometry(0.04, 0.04, 2 * (Rp - 0.03), 16); wristGeo.rotateZ(Math.PI / 2);
  // Valve: tulip head, stem, spring-retainer collar (face at local y = 0, stem toward +y = outward).
  const vr = bore * R7.valveHead;
  const valveGeo = lathe([[0, 0], [vr, 0], [vr, 0.016], [vr * 0.55, 0.05], [0.026, 0.12], [0.026, stemLen - 0.07], [0.046, stemLen - 0.07], [0.046, stemLen - 0.05],
    [0.022, stemLen - 0.05], [0.022, stemLen], [0, stemLen]], 16);
  // Valve spring: unit-length helix, scaled to the gap between head and retainer.
  const helix = new THREE.Curve(); helix.getPoint = (t, o = new THREE.Vector3()) => o.set(Math.cos(t * Math.PI * 9) * 0.036, t, Math.sin(t * Math.PI * 9) * 0.036);
  const springGeo = new THREE.TubeGeometry(helix, 54, 0.0065, 4, false);
  // Rocker arm: spans from the valve tip (y = 0) to the pushrod (below), pivots at its middle.
  const rockerGeo = new THREE.BoxGeometry(0.045, 0.03, R7.pushrodDrop + 0.05);
  const pushrodLen = rockerD - 0.58;
  const pushrodGeo = new THREE.CylinderGeometry(0.012, 0.012, pushrodLen, 8); pushrodGeo.translate(0, pushrodLen / 2, 0);
  const tubeLen = headEnd - caseZ;
  const tubeGeo = new THREE.CylinderGeometry(0.026, 0.026, tubeLen, 12, 1, true); tubeGeo.translate(0, tubeLen / 2, 0);
  // Rocker box: rounded cover over both rockers at the outer end of the head.
  const rockerBoxGeo = new THREE.ExtrudeGeometry(roundedRect(0.34, R7.pushrodDrop + 0.13, 0.06),
    { depth: 0.2, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 6 });
  rockerBoxGeo.rotateX(-Math.PI / 2);          // shape x -> x, shape y -> -z, extrusion -> +y (outward)
  // Spark plug: electrode, thread, hex, ceramic insulator, terminal (tip at local y = 0, terminal toward +y).
  const plugMetalGeo = mergeGeometries([prep(lathe([[0, 0], [0.008, 0], [0.008, 0.03], [0.02, 0.03], [0.02, 0.10], [0, 0.10]], 16)),
    prep(new THREE.CylinderGeometry(0.042, 0.042, 0.05, 6).translate(0, 0.125, 0)),
    prep(lathe([[0, 0.30], [0.012, 0.30], [0.012, 0.36], [0, 0.36]], 12))]);
  const plugCeramicGeo = lathe([[0, 0.15], [0.026, 0.15], [0.022, 0.30], [0, 0.30]], 16);
  const gasGeo = new THREE.CylinderGeometry(R - 0.008, R - 0.008, 1, 32); gasGeo.translate(0, 0.5, 0);
  // Connecting rod: tapered profile, big end at the crankpin (local z = 0), small end at the piston pin (z = rodLen).
  const rodShape = new THREE.Shape();
  rodShape.absarc(0, 0, 0.1, Math.PI / 2, Math.PI * 1.5, false); rodShape.lineTo(rodLen, -0.055);
  rodShape.absarc(rodLen, 0, 0.055, -Math.PI / 2, Math.PI / 2, false); rodShape.lineTo(0, 0.1);
  rodShape.holes.push(new THREE.Path().absarc(0, 0, 0.068, 0, Math.PI * 2, true), new THREE.Path().absarc(rodLen, 0, 0.038, 0, Math.PI * 2, true));
  const rodGeo = new THREE.ExtrudeGeometry(rodShape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1, curveSegments: 12 });
  rodGeo.rotateY(-Math.PI / 2); rodGeo.translate(0.025, 0, 0);
  // Crank throw: two cheeks with fixed balance webs and the crankpin, along local +z at radius r. The webs stand for
  // the balancing mass forged into the crankshaft (Lycoming PC-306-A4M, Figure 6). They are NOT pendulum dampers:
  // TCDS E-286 Note 12 and Operator's Manual 60297-12 p.1-3 give pendulum counterweights only to "6" models, and
  // the O-360-A4M has none, so none are drawn. Shapes are representative.
  const throwParts = [];
  const pinG = new THREE.CylinderGeometry(0.068, 0.068, 0.17, 20); pinG.rotateZ(Math.PI / 2); pinG.translate(0, 0, r); throwParts.push(pinG);
  for (const sx of [-0.1, 0.1]) {
    const cheek = new THREE.BoxGeometry(0.035, 0.17, r + 0.17); cheek.translate(sx, 0, (r - 0.17) / 2 + 0.085 - 0.06); throwParts.push(cheek);
    const cw = new THREE.CylinderGeometry(0.2, 0.2, 0.035, 24, 1, false, Math.PI / 2, Math.PI); cw.rotateZ(Math.PI / 2); cw.translate(sx, 0, 0); throwParts.push(cw);
  }
  const throwGeo = mergeGeometries(throwParts.map(prep));

  // ------------------------------------------------------------------ cylinders
  const cyls = {};
  const xFor = (num) => {
    const L = g.layout[String(num)];
    const side = L.side === 'right' ? 1 : -1;
    const x = ((0.5 - L.rank) * g.cylinder_pitch_in + side * g.cylinder_stagger_in / 2) * S;
    return { x, side };
  };
  const barrelSolid = mat(COLORS.barrel, 0.55, 0.4), headSolidBase = mat(COLORS.head, 0.6, 0.34);
  const rockerBoxSolid = mat(COLORS.rockerBox, 0.4, 0.45);
  const ceramic = mat(COLORS.ceramic, 0.0, 0.32), plugMetal = mat(COLORS.plugMetal, 0.8, 0.3);
  for (const num of cycle.cylinders) {
    const { x, side } = xFor(num);
    const group = new THREE.Group(); group.position.x = x; scene.add(group);
    const axis = new THREE.Vector3(0, 0, side);
    const along = (d) => axis.clone().multiplyScalar(d);
    // Axial frame: local +y = outward along this cylinder's axis, local x = world x, local z = -side * world y.
    const ax = new THREE.Group(); ax.rotation.x = side * Math.PI / 2; group.add(ax);
    const wy = (y) => -side * y;

    const barrel = tag(shell(barrelGeo, barrelSolid), 'barrel', num); ax.add(barrel);
    const head = tag(shell(headGeo, headSolidBase), 'head', num); ax.add(head);
    // Rocker box and both pushrod tubes: static, one merged mesh (solid outside, faint in the cutaway).
    const placed = (geo, x, y, z) => prep(geo.clone()).translate(x, y, z);
    const rockerBox = tag(new THREE.Mesh(mergeGeometries([
      placed(rockerBoxGeo, 0, headEnd + 0.01, wy(-(R7.pushrodDrop / 2) + 0.02)),
      placed(tubeGeo, valveX, caseZ, wy(-R7.pushrodDrop)), placed(tubeGeo, -valveX, caseZ, wy(-R7.pushrodDrop))]), rockerBoxSolid), 'head', num);
    ax.add(rockerBox);
    ghosts.push({ mesh: rockerBox, solid: rockerBoxSolid, ghost: ghostOf(rockerBoxSolid) });

    // valve train (intake fore, exhaust aft; schematic)
    const train = (sx, color, kind) => {
      const vMat = mat(color, 0.5, 0.35, { emissive: color, emissiveIntensity: 0.22 });
      const valve = tag(new THREE.Mesh(valveGeo, vMat), kind, num); valve.position.set(sx, barrelOuter - 0.004, 0); ax.add(valve);
      const spring = new THREE.Mesh(springGeo, mat(COLORS.spring, 0.8, 0.35)); spring.position.set(sx, headEnd, 0); ax.add(spring);
      const rocker = new THREE.Mesh(rockerGeo, mat(COLORS.crank, 0.85, 0.3)); ax.add(rocker);
      const pivot = new THREE.Group(); pivot.position.set(sx, rockerD, wy(-R7.pushrodDrop / 2)); ax.add(pivot); pivot.add(rocker);
      const pushrod = new THREE.Mesh(pushrodGeo, mat(COLORS.pushrod, 0.85, 0.3)); pushrod.position.set(sx, 0.58, wy(-R7.pushrodDrop)); ax.add(pushrod);
      return { valve, vMat, spring, pivot, rocker, pushrod, sx, side };
    };
    const intakeT = train(valveX, COLORS.intake, 'intake_valve');
    const exhaustT = train(-valveX, COLORS.exhaust, 'exhaust_valve');

    // two spark plugs per head (dual ignition); placement schematic
    const plugPose = (up) => new THREE.Matrix4().compose(new THREE.Vector3(0, barrelOuter + 0.1, wy(up * 0.17)),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (up > 0 ? -side : side) * Math.PI / 2), new THREE.Vector3(1, 1, 1));
    const plugs = (geo) => mergeGeometries([1, -1].map((up) => prep(geo.clone()).applyMatrix4(plugPose(up))));
    ax.add(shell(plugs(plugMetalGeo), plugMetal), shell(plugs(plugCeramicGeo), ceramic));

    const gas = new THREE.Mesh(gasGeo, new THREE.MeshBasicMaterial({ color: GAS.intake, transparent: true, opacity: 0.35, depthWrite: false,
      side: THREE.DoubleSide, clippingPlanes: [sectionPlane] }));
    ax.add(gas);
    const pistonMat = mat(COLORS.piston, 0.5, 0.33);
    const piston = tag(new THREE.Mesh(pistonGeo, pistonMat), 'piston', num); ax.add(piston);
    const wrist = new THREE.Mesh(wristGeo, crankMat); wrist.position.y = H2 - pinBelowCrown; piston.add(wrist);
    const rodMat = mat(COLORS.rod, 0.85, 0.3);
    const rodGroup = new THREE.Group(); group.add(rodGroup);
    const rod = tag(new THREE.Mesh(rodGeo, rodMat), 'rod', num); rodGroup.add(rod);
    const throwMat = mat(COLORS.crank, 0.75, 0.3);
    const crankThrow = tag(new THREE.Mesh(throwGeo, throwMat), 'crank', num); group.add(crankThrow);
    const label = makeLabel(String(num)); label.position.copy(along(headEnd + 0.12)).add(new THREE.Vector3(0, 0.5, 0)); group.add(label);
    const tags = [makeTag('IN', '#3B82F6'), makeTag('EX', '#EF4444')];
    tags[0].position.set(valveX, barrelOuter - 0.17, wy(0.16)); tags[1].position.set(-valveX, barrelOuter - 0.17, wy(0.16));
    tags.forEach((t) => ax.add(t));

    cyls[num] = { group, side, axis, along, piston, pistonMat, rodGroup, rodMat, crankThrow, throwMat, gas, label, tags,
      intakeT, exhaustT };
  }

  // One combustion light, moved to whichever cylinder is in its spark window (only one is at a time, 180 degrees
  // apart): the same glow as a light per cylinder at a quarter of the per-pixel lighting cost.
  const spark = new THREE.PointLight(0xffb347, 0, 2.2); scene.add(spark);

  function canvasTexture(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function makeLabel(text) {
    const tex = canvasTexture(128, 128, (x) => {
      x.fillStyle = '#0B1F3A'; x.beginPath(); x.arc(64, 64, 54, 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#F4B400'; x.lineWidth = 7; x.stroke();
      x.fillStyle = '#ffffff'; x.font = 'bold 66px Montserrat, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 64, 68);
    });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
    s.scale.set(0.3, 0.3, 1); s.renderOrder = 10; s.userData.label = true;
    return s;
  }
  // Text tags on the followed cylinder's valves, so intake and exhaust are named, not only coloured.
  function makeTag(text, edge) {
    const tex = canvasTexture(128, 64, (x) => {
      x.fillStyle = '#0B1F3A'; x.strokeStyle = edge; x.lineWidth = 6;
      x.beginPath(); x.roundRect(4, 4, 120, 56, 26); x.fill(); x.stroke();
      x.fillStyle = '#ffffff'; x.font = 'bold 34px Montserrat, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 64, 34);
    });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
    s.scale.set(0.2, 0.1, 1); s.renderOrder = 11; s.visible = false; s.userData.label = true;
    return s;
  }

  // Soft contact shadow under the engine (one quad; grounds the model without real-time shadows).
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.6), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false,
    map: canvasTexture(128, 128, (x) => { const gr = x.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); }) }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = -caseY - 0.32; shadow.userData.label = true; scene.add(shadow);

  // ------------------------------------------------------------------ state + render-on-demand
  let view = 'exterior', focus = 'all', timing = 'simplified', lastState = null, selected = null;
  let needsRender = true, framesRendered = 0;
  const invalidate = () => { needsRender = true; };
  const tmpV = new THREE.Vector3();

  function setTrain(t, lift) {
    const d = R7.valveLiftVisual * lift;
    t.valve.position.y = barrelOuter - 0.004 - d;
    t.spring.scale.y = Math.max(0.02, (barrelOuter + stemLen - 0.07 - d) - headEnd);
    t.pivot.rotation.x = Math.asin(THREE.MathUtils.clamp((-t.side * d) / (R7.pushrodDrop / 2), -0.95, 0.95));
    t.pushrod.position.y = 0.58 + d;
  }

  function update(state) {
    lastState = state;
    spark.intensity = 0;
    for (const cs of state.cylinders) {
      const c = cyls[cs.cylinder];
      const a = (cs.local_deg * Math.PI) / 180;
      // crankpin: angle measured from the cylinder axis, rotating in the engine's sense
      const crankpin = c.along(r * Math.cos(a)).add(new THREE.Vector3(0, rotSense * r * Math.sin(a) * c.side, 0));
      const pinD = cs.pin_distance_in * S;
      const crown = pinD + pinBelowCrown;
      c.piston.position.y = crown - H2;
      c.crankThrow.rotation.x = Math.atan2(-crankpin.y, crankpin.z);
      c.rodGroup.position.copy(crankpin);
      c.rodGroup.lookAt(c.group.localToWorld(tmpV.copy(c.along(pinD))));
      const gasLen = Math.max(barrelOuter - crown, 0.01);
      c.gas.scale.y = gasLen; c.gas.position.y = crown;
      c.gas.material.color.setHex(cs.burning ? 0xffa040 : GAS[cs.phase]);
      c.gas.material.opacity = cs.burning ? 0.62 : 0.3;
      setTrain(c.intakeT, cs.intake_lift);
      setTrain(c.exhaustT, cs.exhaust_lift);
      const glow = reducedMotion ? 0 : (cs.burning ? 2.5 * (1 - Math.min(1, (cs.local_deg - cycle.sparkLocal) / 60)) : 0);
      if (glow > spark.intensity) { spark.intensity = glow; c.group.localToWorld(spark.position.copy(c.along(barrelOuter - 0.03))); }
    }
    flange.rotation.x = cyls[cycle.cylinders[0]].crankThrow.rotation.x;
    invalidate();
  }

  const DIMMABLE = (c) => [c.pistonMat, c.rodMat, c.throwMat, c.intakeT.vMat, c.exhaustT.vMat];
  function applyView() {
    const cut = view === 'cutaway';
    for (const s of shells) s.mesh.material = cut ? s.cut : s.solid;
    for (const gh of ghosts) gh.mesh.material = cut ? gh.ghost : gh.solid;
    for (const [num, c] of Object.entries(cyls)) {
      const dim = focus !== 'all' && Number(num) !== focus;
      for (const x of DIMMABLE(c)) { x.transparent = dim; x.opacity = dim ? 0.28 : 1; x.depthWrite = !dim; }
      c.gas.visible = cut;
      c.gas.material.visible = cut && !dim;
      c.label.material.color.setHex(Number(num) === focus ? 0xffe08a : 0xffffff);
      c.tags.forEach((t) => { t.visible = cut && Number(num) === focus; });
    }
    applyHighlight();
    invalidate();
  }

  // Selected part: a warm emissive tint on every matching mesh (all its materials), plus the text panel in the page.
  function applyHighlight() {
    for (const o of pickables) {
      const on = !!selected && o.userData.kind === selected.kind && (selected.cylinder == null || o.userData.cylinder == null || o.userData.cylinder === selected.cylinder);
      const variants = [o.material, ...shells.filter((s) => s.mesh === o).flatMap((s) => [s.solid, s.cut]), ...ghosts.filter((gh) => gh.mesh === o).flatMap((gh) => [gh.solid, gh.ghost])];
      for (const x of variants) {
        if (!x.userData.base) x.userData.base = { e: x.emissive.clone(), i: x.emissiveIntensity };
        if (on) { x.emissive.copy(HIGHLIGHT); x.emissiveIntensity = 0.45; } else { x.emissive.copy(x.userData.base.e); x.emissiveIntensity = x.userData.base.i; }
      }
    }
  }
  function highlight(part) { selected = part && part.kind ? { kind: part.kind, cylinder: part.cylinder ?? null } : null; applyHighlight(); invalidate(); }

  function setView(v) { view = v; applyView(); }
  function setFocus(f) { focus = f === 'all' ? 'all' : Number(f); applyView(); }
  function setTiming(t) { timing = t; }

  // ------------------------------------------------------------------ camera: fit to the model, eased presets
  const bounds = new THREE.Box3();
  scene.updateMatrixWorld(true);
  scene.traverse((o) => { if (o.isMesh && !o.userData.label) bounds.expandByObject(o); });
  const sphere = bounds.getBoundingSphere(new THREE.Sphere());
  controls.minDistance = sphere.radius * 1.1; controls.maxDistance = sphere.radius * 5;
  const VIEWS = { three_quarter: [6.2, 3.6, 6.0], rear: [-8.5, 3.4, 0.01], top: [0.01, 9, 0.6], right: [0.6, 1.2, 8.5] };
  let tween = null;
  function fitDistance() {
    const v = THREE.MathUtils.degToRad(camera.fov) / 2;
    const h = Math.atan(Math.tan(v) * camera.aspect);
    return (sphere.radius / Math.sin(Math.min(v, h))) * 0.64;
  }
  function frame(name, instant = false) {
    const dir = new THREE.Vector3(...(VIEWS[name] || VIEWS.three_quarter)).normalize();
    const to = sphere.center.clone().addScaledVector(dir, fitDistance());
    if (instant || reducedMotion) { camera.position.copy(to); controls.target.copy(sphere.center); controls.update(); tween = null; invalidate(); return; }
    tween = { from: camera.position.clone(), fromT: controls.target.clone(), to, toT: sphere.center.clone(), t0: performance.now(), dur: 650 };
  }

  // ------------------------------------------------------------------ picking
  const ray = new THREE.Raycaster(); const ptr = new THREE.Vector2(); const down = { x: 0, y: 0 };
  canvas.addEventListener('pointerdown', (e) => { down.x = e.clientX; down.y = e.clientY; });
  canvas.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;      // a drag, not a tap
    const rect = canvas.getBoundingClientRect();
    ptr.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(pickables.filter((o) => o.visible && o.material.visible !== false && !(o.material.transparent && o.material.opacity < 0.2)), false)
      .find((h) => !(view === 'cutaway' && (['barrel', 'head', 'crankcase'].includes(h.object.userData.kind) && h.point.y > 0.001)));
    if (hit) { highlight(hit.object.userData); onSelect?.(hit.object.userData); }
  });

  // ------------------------------------------------------------------ render loop (renders only when something changed)
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    invalidate();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  controls.addEventListener('change', invalidate);
  let running = true;
  renderer.setAnimationLoop((now) => {
    if (!running) return;
    if (tween) {
      const k = Math.min(1, (now - tween.t0) / tween.dur), e = 1 - (1 - k) ** 3;
      camera.position.lerpVectors(tween.from, tween.to, e); controls.target.lerpVectors(tween.fromT, tween.toT, e);
      if (k >= 1) tween = null;
      needsRender = true;
    }
    if (controls.update()) needsRender = true;
    if (!needsRender) return;
    needsRender = false; framesRendered++;
    renderer.render(scene, camera);
  });

  resize(); frame('three_quarter', true); applyView();
  return { update, setView, setFocus, setTiming, frame, highlight, get view() { return view; }, get focus() { return focus; },
    get timing() { return timing; }, get state() { return lastState; },
    get info() { return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures, frames: framesRendered }; },
    stop() { running = false; renderer.setAnimationLoop(null); },
    dispose() { running = false; ro.disconnect(); controls.dispose();
      for (const x of allMats) x.dispose(); disposeScene(scene); disposeRenderer(renderer); } };
}
