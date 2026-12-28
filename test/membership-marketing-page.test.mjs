import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const page = () => fs.readFileSync(path.join(ROOT, 'site', 'membership.html'), 'utf8')

test('membership marketing page uses the approved recurring offer and portal handoff', () => {
  const html = page()
  assert.match(html, /<title>Apex Advantage All-Access Membership/) 
  assert.match(html, /\$19\.99\/month/)
  assert.match(html, /Monthly recurring billing/i)
  assert.match(html, /https:\/\/apexaviationtx\.com\/portal\?source=marketing_membership#account/)
  assert.match(html, /membership CTA/)
  assert.doesNotMatch(html, /"availability"\s*:\s*"https:\/\/schema\.org\/(?:OutOfStock|InStock)"/i)
  assert.doesNotMatch(html, /enrollment is currently paused/i)
  assert.match(html, /current enrollment availability/i)
  assert.match(html, /The portal handles checkout and membership access/i)
  assert.match(html, /View membership &amp; enrollment/i)
})

test('membership marketing page states scope and exclusions without promising unreleased products', () => {
  const html = page()
  assert.match(html, /released,?\s+member-eligible/i)
  assert.match(html, /instructor-led ground instruction/i)
  assert.match(html, /unreleased|not yet released/i)
  assert.match(html, /Mock oral examinations/i)
})

test('membership marketing page has accessible navigation and canonical metadata', () => {
  const html = page()
  assert.match(html, /rel="canonical" href="https:\/\/apexaviationtx\.com\/membership"/)
  assert.match(html, /Skip to content/)
  assert.match(html, /aria-label="Toggle menu"/)
  assert.match(html, /<main id="main-content">/)
})
