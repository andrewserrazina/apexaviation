# LAB004 Blender candidate assets

Candidate-only Blender-authored source and exports for Ignition and Magnetos.

## Rebuild

```text
"C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --factory-startup --python build_lab004.py
"C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background lab004_ignition_candidate.blend --python render_lab004.py
```

The build is deterministic: it clears the scene, creates original schematic geometry/materials, saves an editable `.blend`, renders PNG evidence, and exports a GLB. The GLB is a browser-bindable candidate artifact and is not included in production packaging or registry files.
