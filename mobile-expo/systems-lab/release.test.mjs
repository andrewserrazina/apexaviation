import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { releasedLab } from './release.mjs'

const registry = JSON.parse(readFileSync('../premium/systems-lab/content/labs.json'))
const html = readFileSync('systems-lab/pitot.html', 'utf8')
const meta = JSON.parse(readFileSync('systems-lab/release.json'))

test('pin only released Pitot and its three reviewed modes', () => {
  assert.equal(releasedLab(registry).id, 'pitot-static')
  for (const key of ['explore', 'learn', 'check', 'lab']) {
    const changed = structuredClone(registry)
    const lab = changed.labs.find(item => item.id === 'pitot-static')
    const entry = key === 'lab' ? lab : lab.modes[key]
    entry.status = 'candidate'
    assert.throws(() => releasedLab(changed))
  }
})

test('no unreleased mode, review surface, session or remote loader in the artifact', () => {
  for (const id of ['t-aircraft', 't-lab', 't-guided', 't-check']) assert.ok(html.includes('id="' + id + '"'))
  assert.doesNotMatch(html, /t-diagnose|pitot-static-diagnose|o360-|lab_review|apexSupabase|access_token|refresh_token|<iframe|<script src/i)
  assert.ok(html.includes("default-src 'none'"))
  assert.equal(createHash('sha256').update(html).digest('hex'), meta.sha256)
  assert.equal(createHash('md5').update(html).digest('hex'), meta.md5)
})

test('only static lab routes under authenticated Library and no prototype deep link', () => {
  assert.deepEqual(readdirSync('app/(app)/library/systems-lab').sort(), ['_layout.tsx', 'index.tsx', 'pitot-static.tsx'])
  assert.equal(existsSync('app/(app)/dev/systems-lab-prototype.tsx'), false)
  assert.match(readFileSync('app/(app)/_layout.tsx', 'utf8'), /if \(!session\) return <Redirect/)
  const player = readFileSync('app/(app)/library/systems-lab/pitot-static.tsx', 'utf8')
  assert.doesNotMatch(player, /useLocalSearchParams|useGlobalSearchParams|access_token|refresh_token/)
  assert.match(player, /request.url === uri/)
})
