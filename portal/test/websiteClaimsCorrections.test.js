import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

// APEX-MKT-003-R1: public claims must stay within what is verified.
const SITE = resolve(dirname(fileURLToPath(import.meta.url)), '../../site')
const read = (f) => readFileSync(resolve(SITE, f), 'utf-8')

describe('Apex Advantage page claims', () => {
  const html = read('apex-advantage.html')
  it('advertises only the released Pitot-Static lab', () => {
    expect(html).toMatch(/starting with the Pitot-Static lab on the web/)
    expect(html).not.toMatch(/O-360 Engine labs/)
  })
  it('does not claim verified checkride pass results', () => {
    expect(html).not.toMatch(/real checkride pass results/i)
    expect(html).not.toMatch(/real students, real/i)
  })
})

describe('portal Success Wall header', () => {
  it('does not assert that real students passed', () => {
    const html = read('portal.html')
    expect(html).not.toMatch(/Recent students who passed/)
    expect(html).not.toMatch(/Real Apex Advantage students, real checkrides/)
  })
})
