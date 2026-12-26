import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const REDIRECTS = path.join(ROOT, 'site', '_redirects')

function rules() {
  return fs.readFileSync(REDIRECTS, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

test('the static site does not use an unsupported external proxy for membership', () => {
  const lines = rules()
  assert.ok(!lines.some((line) => /^\/membership\s+https?:\/\//.test(line)))
})

test('the legacy portal and marketing redirect rules remain unchanged by membership routing work', () => {
  const lines = rules()
  assert.ok(lines.includes('/operations/*  /portal#operations 302'))
  assert.ok(lines.includes('/*  /404.html  404'))
})
