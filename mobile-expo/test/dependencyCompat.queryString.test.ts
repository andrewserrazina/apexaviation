// Permanent dependency-compatibility regression test, not a unit test of our
// own code. It guards a specific npm "overrides" entry in package.json:
// decode-uri-component is pinned to a vendored CommonJS repackaging
// (vendor/decode-uri-component-cjs) because the real upstream
// decode-uri-component@0.5.1 (the version that fixes GHSA-vcc3-ghjq-m6fr and
// GHSA-qr28-fpjm-wq7f) ships as `"type": "module"` with no `require` export
// condition, and query-string@7.1.3 -- expo-router's own dependency --
// loads it with a plain CommonJS `require()`. That combination resolves to
// an ES module namespace object instead of a callable function and crashes
// at runtime with "decodeComponent is not a function" -- a failure that
// does NOT show up if this file imports a mock instead of the real
// dependency chain, which is why this test requires the actual installed
// packages, unmocked, exactly as expo-router's deep-link handling does.
//
// If this test starts failing, do not mock around it or weaken an
// assertion: it means the override, the vendored package, or a
// dependency bump broke real query-string parsing.

import queryString from 'query-string'

describe('query-string / decode-uri-component dependency compatibility', () => {
  it('parses ordinary query parameters', () => {
    expect(queryString.parse('a=1&b=2')).toEqual({a: '1', b: '2'})
  })

  it('decodes percent-encoded Unicode', () => {
    expect(queryString.parse('name=%E2%9C%93%20caf%C3%A9')).toEqual({
      name: '✓ café',
    })
  })

  it('collects repeated parameters into an array', () => {
    expect(queryString.parse('x=1&x=2&x=3')).toEqual({x: ['1', '2', '3']})
  })

  it('does not throw on malformed percent-encoding, and leaves it literal', () => {
    expect(() => queryString.parse('bad=%E0%A4%A')).not.toThrow()
    expect(queryString.parse('bad=%E0%A4%A')).toEqual({bad: '%E0%A4%A'})
  })

  it('handles a long run of bare "%" characters without hanging or throwing (bounded, not exponential/quadratic)', () => {
    const input = 's=' + '%'.repeat(5000)
    const start = Date.now()
    let result: unknown
    expect(() => {
      result = queryString.parse(input)
    }).not.toThrow()
    expect(Date.now() - start).toBeLessThan(2000)
    expect(typeof (result as {s: string}).s).toBe('string')
  })

  it('resolves decode-uri-component through the real require chain as a callable function, not an ESM namespace object', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const decodeComponent = require('decode-uri-component')
    expect(typeof decodeComponent).toBe('function')
    expect(decodeComponent('caf%C3%A9')).toBe('café')
  })
})
