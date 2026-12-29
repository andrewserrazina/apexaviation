import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { buildSync } from 'esbuild'
import { productionAllowlist, productionRegistry } from '../../scripts/systems-lab/package-site.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const root = resolve(here, '../../site/systems-lab')
const read = path => readFileSync(resolve(root, path), 'utf8')
const hash = (data, encoding = 'hex') => createHash('sha256').update(data).digest(encoding)
// Text assets are pinned from the canonical LF package. Normalize checkout
// line endings before hashing so Windows and Unix produce the same release.
const textHash = (text, encoding = 'hex') => hash(text.replace(/\r\n/g, '\n'), encoding)
const check = (ok, label) => { if (!ok) throw new Error('Release rejected: ' + label) }
const pkg = 'packages/pitot-static/0.1.0/'
const lessonPath = 'content/pitot-static-lesson.json'
const pins = {
  [lessonPath]: '59bc85064eba52fa7e3f55da4e715e91e8bb961725eae3d35a1953cde9507f6e',
  [pkg + 'manifest.json']: 'e19c2d79a0e31b232547dd183f11bbe6b76901a1ce7a24c26f053bb2a63bf94b',
  [pkg + 'model/pa28-140.glb']: 'cb90fc032cf59fd3c0f4b1624e343869b854a6ec74d2497ec9f08ee25ec3912f',
  'lib/pitot-static-sim.js': '889f04a4f9e33ca2a91b09e3eaf8a2e8fc5048f78b39e26e3e2cbd41b461ee84',
}

export function releasedLab(registry) {
  const { keep } = productionAllowlist(registry)
  const matches = productionRegistry(registry).labs.filter(lab => lab.id === 'pitot-static')
  const lab = matches[0]
  check(matches.length === 1 && lab.status === 'released' && lab.package === 'pitot-static/0.1.0', 'package')
  for (const name of ['explore', 'learn', 'check']) check(lab.modes[name]?.status === 'released', name)
  check(lab.modes.learn.lesson === 'guided' && lab.modes.learn.steps === 8, 'lesson')
  for (const file of [...Object.keys(pins), 'app.js', 'pitot-static.html', 'systems-lab.css']) {
    check(keep.some(entry => entry === file || (entry.endsWith('/') && file.startsWith(entry))), file)
  }
  return lab
}

// Adapt web host boundaries only. Fail on source drift instead of shipping a partial shell.
function replace(source, pattern, value = '') {
  const result = source.replace(pattern, () => value)
  check(result !== source, String(pattern))
  return result
}

function generate() {
  const lab = releasedLab(JSON.parse(read('content/labs.json')))
  for (const [file, digest] of Object.entries(pins)) {
    const actual = file.endsWith('.glb')
      ? hash(readFileSync(resolve(root, file)))
      : textHash(read(file))
    check(actual === digest, file)
  }
  const lesson = JSON.parse(read(lessonPath))
  const manifest = JSON.parse(read(pkg + 'manifest.json'))
  check(lesson.status === 'instructor-reviewed' && lesson.package === lab.package &&
    lesson.version === '0.1.0' && manifest.version === lesson.version, 'versions')
  const model = readFileSync(resolve(root, pkg + 'model/pa28-140.glb')).toString('base64')
  let js = read('app.js')
  js = replace(js, /import \{ createDiagnose[\s\S]*?const LAB_ID =/, "import { animationLoop, revealTab } from './lib/shell.js';\nconst LAB_ID =")
  js = replace(js, /async function startGuide[\s\S]*?function setTimeScale/, 'function setTimeScale')
  js = replace(js, /const HASH_OF[\s\S]*?const lab = labEntry[^;]+;/, `
    async function boot() {
      lesson = ${JSON.stringify(lesson)};
      const manifest = ${JSON.stringify(manifest)};
      const lab = ${JSON.stringify({ modes: { learn: lab.modes.learn } })};
  `)
  js = replace(js, /recordLabView\(LAB_ID\);[\s\S]*?\$\('btn-find-pitot'\)/, "$('btn-find-pitot')")
  js = replace(js, /const wanted = TAB_OF_HASH[\s\S]*?ui.loop =/, "selectTab(resume ? 't-guided' : 't-aircraft'); ui.loop =")
  js = replace(js, /\/\/ Test and automation hooks[\s\S]*$/, readFileSync(resolve(here, 'host.js'), 'utf8'))
  js = replace(js, /`\$\{PKG\}\/model\/pa28-140.glb`/, JSON.stringify('data:model/gltf-binary;base64,' + model))
  js = replace(js, /, 't-diagnose'/g)
  js = replace(js, / \|\| id === 't-diagnose'/g)
  js = replace(js, /(?:^|\n)[^\n]*(?:labTracker\.|history.replaceState|const MODE_OF)[^\n]*(?:\n|$)/gm)
  const three = resolve(root, 'vendor/three')
  const build = buildSync({
    stdin: { contents: js, resolveDir: root }, bundle: true, write: false, minify: true,
    format: 'iife', target: 'safari16.4', legalComments: 'none', metafile: true,
    alias: { 'three/addons': resolve(three, 'addons'), three: resolve(three, 'three.module.min.js') },
  })
  for (const path of Object.keys(build.metafile.inputs)) {
    const resolved = resolve(path)
    const relative = resolved.startsWith(root) ? resolved.slice(root.length + 1).replaceAll('\\', '/') : path.replaceAll('\\', '/')
    check(path === '<stdin>' || (resolved.startsWith(root) && /^((vendor\/three\/)|lib\/(pitot-static-sim|diagram|instruments|lesson|viewer3d|dispose|shell|release|track)\.js$)/.test(relative)), path)
  }
  const script = build.outputFiles[0].text
  check(!/<\/script|o360-|t-diagnose|pitot-static-diagnose|apexSupabase|APEX_LAB/i.test(script), 'script scope')
  let html = read('pitot-static.html')
  html = replace(html, /<link rel="icon"[\s\S]*?<div id="lab-gate"/, `
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash(script, 'base64')}'; style-src 'unsafe-inline'; img-src data: blob:; connect-src data:; base-uri 'none'; form-action 'none'; frame-src 'none'">
    <!-- ${read('vendor/three/THREE_LICENSE.txt')} -->
    <style>${read('systems-lab.css')}
      body.lab-body { margin:0; background:#080f1e; color:white; font-family:system-ui,sans-serif }
      .lab-main { padding-top:12px } .lab-tabs { top:0 }
      button,select,.quiz__choice { min-height:44px }
      @media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
    </style></head><body class="lab-body"><div id="lab-gate"`)
  html = replace(html, /<button [^>]*id="t-diagnose".*?<\/button>/)
  html = replace(html, /<section id="p-diagnose"[\s\S]*?<\/section>/)
  html = replace(html, /<script src=[\s\S]*?<\/body>/, '<script>' + script + '</script></body>')
  check(!/o360-|pitot-static-diagnose|id="[tp]-diagnose"|<script src|<iframe|href=/i.test(html), 'document scope')
  const metadata = { id: lab.id, version: lesson.version, steps: lesson.guided.steps.length,
    questions: lesson.quiz.questions.map(q => q.id), pass: lesson.quiz.pass_score,
    sha256: hash(html), md5: createHash('md5').update(html).digest('hex') }
  for (const [name, data] of Object.entries({ 'pitot.html': html, 'release.json': JSON.stringify(metadata, null, 2) + '\n' })) {
    const path = resolve(here, name)
    if (process.argv.includes('--write')) writeFileSync(path, data)
    else check(readFileSync(path, 'utf8') === data, name)
  }
  console.log('Verified Pitot-Static', metadata.version, metadata.sha256)
}
if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) generate()
