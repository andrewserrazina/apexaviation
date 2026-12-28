import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { runInNewContext } from 'node:vm'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const asset = '/vendor/supabase-js-2.108.2.js'
const sdk = fs.readFileSync(path.join(ROOT, 'site', asset.slice(1)))
test('portal and login load a same-origin pinned SDK before client initialization', () => {
  for (const page of ['portal.html', 'portal-login.html']) {
    const html = fs.readFileSync(path.join(ROOT, 'site', page), 'utf8')
    const sdkTag = html.indexOf('src="' + asset + '"')
    const init = html.indexOf('src="portal-supabase.js')
    assert.ok(sdkTag !== -1 && init > sdkTag, page)
    assert.doesNotMatch(html, /cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js/, page)
  }
})
test('vendor bundle exactly matches lock-pinned official package and exposes createClient', () => {
  assert.equal(createHash('sha256').update(sdk).digest('hex'), 'c123f7e874934778b7d89fee7dce8de26c858a2c3a92fd7a3f870394a6a2f91f')
  const context = { console, URL, URLSearchParams, TextEncoder, TextDecoder, setTimeout, clearTimeout, fetch, Headers, Request, Response }
  runInNewContext(sdk.toString('utf8'), context)
  assert.equal(typeof context.supabase.createClient, 'function')
  assert.match(fs.readFileSync(path.join(ROOT, 'site/vendor/supabase-js-2.108.2.LICENSE'), 'utf8'), /MIT License/)
})
