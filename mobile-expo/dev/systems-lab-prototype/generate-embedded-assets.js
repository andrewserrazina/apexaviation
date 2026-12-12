// One-time codegen, run manually (`node dev/systems-lab-prototype/generate-embedded-assets.js`)
// whenever the vendored copies under assets/systems-lab/ are refreshed from
// site/systems-lab/ (see verify-assets.sh in this same directory for the
// authoritative-source identity check that should accompany any refresh).
//
// Why this exists: Metro's asset pipeline only recognizes a fixed
// `resolver.assetExts` list, and by default that list includes `.html` but
// NOT `.js`, `.css`, or `.json` (those are `sourceExts` -- parsed as code,
// not copied as files) -- confirmed empirically (MOB03A-R1) via
// `expo export`: the bundled HTML entry showed up in Metro's own asset
// list, but every sibling .js/.css/.json/.glb file it references via a
// relative path did not exist anywhere in the output. A WebView loading
// the real bundled HTML from its real on-device location would 404 on
// every single script, style, and content file.
//
// The fix: read each affected TEXT file once, here, at commit time, and
// emit a single generated module the app embeds directly in its JS bundle
// (a real, Metro-native mechanism -- no custom resolver, no global
// assetExts change beyond the one-line `.glb` addition in
// metro.config.js). At runtime, the screen writes these strings (plus the
// GLB, which After that .glb addition IS a real Metro asset) out to the
// filesystem via expo-file-system, recreating the exact relative layout
// pitot-static-embed.html expects, and only then points the WebView at the
// written-out file:// location.
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, 'assets', 'systems-lab')

const TEXT_FILES = [
  'pitot-static-embed.html',
  'app.js',
  'systems-lab.css',
  'content/pitot-static-lesson.json',
  'lib/diagram.js',
  'lib/instruments.js',
  'lib/lesson.js',
  'lib/pitot-static-sim.js',
  'lib/progress.js',
  'lib/viewer3d.js',
  'vendor/three/three.module.min.js',
  'vendor/three/addons/controls/OrbitControls.js',
  'vendor/three/addons/loaders/GLTFLoader.js',
  'vendor/three/addons/utils/BufferGeometryUtils.js',
  'packages/pitot-static/0.1.0/manifest.json',
  'packages/pitot-static/0.1.0/scenarios.json',
]

const entries = TEXT_FILES.map((relPath) => {
  const content = fs.readFileSync(path.join(ROOT, relPath), 'utf8')
  return `  ${JSON.stringify(relPath)}: ${JSON.stringify(content)},`
}).join('\n')

const output = `// GENERATED FILE -- do not hand-edit.
// Produced by dev/systems-lab-prototype/generate-embedded-assets.js from the
// vendored copies under assets/systems-lab/. Regenerate after refreshing
// those copies from site/systems-lab/ (see verify-assets.sh).
export const EMBEDDED_TEXT_ASSETS: Record<string, string> = {
${entries}
}
`

fs.writeFileSync(path.join(__dirname, 'embedded-assets.generated.ts'), output)
console.log(`Wrote embedded-assets.generated.ts (${TEXT_FILES.length} files, ${output.length} bytes)`)
