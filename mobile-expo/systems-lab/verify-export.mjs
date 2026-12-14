import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const dir = process.argv[2] || 'dist'
const { sha256 } = JSON.parse(readFileSync('systems-lab/release.json'))
const { bundle, assets } = JSON.parse(readFileSync(join(dir, 'metadata.json'))).fileMetadata.ios
const binaries = [bundle, ...assets.map(asset => asset.path)]
let matches = 0
for (const path of binaries) {
  const data = readFileSync(join(dir, path))
  if (createHash('sha256').update(data).digest('hex') === sha256) matches++
  for (const token of ['systems-lab-prototype', 'o360-four-stroke', 'o360-engine', 'pitot-static-diagnose', 't-diagnose']) {
    assert(!data.includes(token), path + ' includes ' + token)
  }
}
assert.equal(matches, 1, 'Expected one exact Pitot-Static package')
assert(readFileSync(join(dir, bundle)).includes('library/systems-lab/pitot-static'))
console.log('iOS export verified:', binaries.length, 'files, one release package', sha256)
