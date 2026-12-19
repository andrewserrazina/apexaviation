// Guards how the decode-uri-component override is declared (see
// dependencyCompat.queryString.test.ts for why the override exists).
//
// npm 10 resolved a relative `file:` override against the overridden
// package's folder, npm 11 against the project root, so the old
// "file:../../vendor/..." worked in CI (Node 22 / npm 10) but pointed outside
// the repo under npm 11, leaving query-string unable to load
// decode-uri-component. Declaring the vendored package as a direct
// dependency and overriding with a "$" reference resolves identically on
// both, because dependency paths are always relative to package.json.
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve(__dirname, '..')
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
const lock = JSON.parse(readFileSync(path.join(root, 'package-lock.json'), 'utf8'))

describe('decode-uri-component override declaration', () => {
  it('overrides by reference to a direct dependency, never by a relative file: path', () => {
    expect(pkg.overrides['decode-uri-component']).toBe('$decode-uri-component')
    expect(pkg.dependencies['decode-uri-component']).toBe('file:vendor/decode-uri-component-cjs')
  })

  it('points at the vendored package inside mobile-expo', () => {
    const target = path.join(root, 'vendor/decode-uri-component-cjs')
    expect(existsSync(path.join(target, 'package.json'))).toBe(true)
    expect(path.relative(root, target).startsWith('..')).toBe(false)
  })

  it('keeps the lockfile in step (npm ci refuses an out-of-sync lockfile)', () => {
    expect(lock.packages[''].dependencies['decode-uri-component']).toBe('file:vendor/decode-uri-component-cjs')
    expect(lock.packages['node_modules/decode-uri-component']).toEqual({ resolved: 'vendor/decode-uri-component-cjs', link: true })
  })
})
