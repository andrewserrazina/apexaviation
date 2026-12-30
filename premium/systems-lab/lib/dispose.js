// Frees the GPU resources of a three.js scene: geometries, materials and their textures. Called when a lab page is
// left so moving between labs does not leak WebGL memory (Phase 6 / performance: docs/systems-lab-v0.2).
export function disposeScene(scene) {
  const seen = new Set();
  const free = (x) => { if (x && !seen.has(x) && typeof x.dispose === 'function') { seen.add(x); x.dispose(); } };
  scene.traverse((o) => {
    free(o.geometry);
    for (const m of [].concat(o.material || [])) {
      for (const v of Object.values(m)) if (v && v.isTexture) free(v);
      free(m);
    }
  });
  return seen.size;
}

/** Stops the renderer and releases the WebGL context. */
export function disposeRenderer(renderer) {
  renderer.setAnimationLoop?.(null);
  renderer.dispose();
  renderer.forceContextLoss?.();
}
