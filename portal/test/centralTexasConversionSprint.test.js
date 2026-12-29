import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SITE = path.join(ROOT, '..', 'site')
const read = (name) => readFileSync(path.join(SITE, name), 'utf8')
const V194 = readFileSync(path.join(ROOT, 'supabase-portal-schema-v194-central-texas-conversion-sprint.sql'), 'utf8').replace(/\r\n/g, '\n')
const CAPTURE = readFileSync(path.join(ROOT, 'supabase/functions/capture-waitlist-lead/index.ts'), 'utf8')

function extractBlock(src, marker) {
  const start = src.indexOf(marker)
  expect(start, `${marker} not found`).toBeGreaterThan(-1)
  const open = src.indexOf('{', start)
  let depth = 0
  for (let i = open; i < src.length; i += 1) {
    if (src[i] === '{') depth += 1
    if (src[i] === '}') {
      depth -= 1
      if (depth === 0) return src.slice(start, i + 1)
    }
  }
  throw new Error(`Unclosed block: ${marker}`)
}

describe('Central Texas conversion sprint', () => {
  it('ships a dedicated, three-field Central Texas interest-list page', () => {
    expect(existsSync(path.join(SITE, 'flight-training-central-texas.html'))).toBe(true)
    const html = read('flight-training-central-texas.html')
    expect(html).toContain('Central Texas flight training')
    expect(html).toContain('waitlist')
    expect(html).toContain('id="centralTexasForm"')
    expect(html).toContain('name="fullName"')
    expect(html).toContain('name="email"')
    expect(html).toContain('name="preferredArea"')
    expect(html).toContain('submitWaitlistForm(centralTexasForm')
    expect(html).toContain('March 2027')
    expect(html.toLowerCase()).toContain('no deposit')
    expect(html).not.toMatch(/\$185|aircraft rental|rental pricing/i)
  })

  it('keeps the local pages free of unconfirmed aircraft rental pricing', () => {
    const files = [
      'flight-training-austin.html', 'flight-training-taylor.html',
      'flight-training-elgin.html', 'flight-training-georgetown.html',
      'flight-training-hutto.html', 'flight-training-pflugerville.html',
      'flight-training-round-rock.html', 'flight-time-building-austin.html',
    ]
    for (const file of files) {
      const html = read(file)
      expect(html, file).not.toContain('$185')
      expect(html, file).not.toMatch(/aircraft[^<]{0,100}\$\d+/i)
    }
    expect(read('flight-training-taylor.html')).toContain('$75/hour for instruction')
    expect(read('flight-training-taylor.html')).toContain('proposed rates')
  })

  it('uses the verified local reporting path and does not replace Apex Advantage routes', () => {
    const app = readFileSync(path.join(ROOT, 'src/pages/MarketingFunnel.jsx'), 'utf8')
    expect(app).toContain("get_flight_training_funnel_stats")
    expect(readFileSync(path.join(ROOT, 'src/App.jsx'), 'utf8')).toContain('marketing-funnel')
    expect(read('flight-training-central-texas.html')).toContain('apex-advantage-private-instruction')
  })

  it('adds deterministic event identity only after the CRM response is persisted', () => {
    const script = readFileSync(path.join(SITE, 'script.js'), 'utf8')
    const capture = extractBlock(script, 'function captureWaitlistLead(')
    const submit = extractBlock(script, 'function submitWaitlistForm(')
    expect(capture).toContain('first_touch_attribution')
    expect(capture).toContain('conversion_touch_attribution')
    expect(submit).toContain('client_event_id: `flight-training-lead:${result.lead_id}`')
    expect(submit).not.toContain('randomUUID')
    expect(submit.indexOf('captureWaitlistLead(form)')).toBeLessThan(submit.indexOf("'flight_training_lead_created'"))
    const eventProps = submit.slice(submit.indexOf('const eventProps'), submit.indexOf("'flight_training_lead_created'"))
    expect(eventProps).not.toMatch(/email|full_name|firstName|lastName/i)
  })

  it('preserves the v194 analytics unique index definition for the conversion identity', () => {
    expect(V194).toMatch(/create unique index if not exists analytics_events_flight_training_lead_created_unique\s+on public\.analytics_events \(\(properties->>'client_event_id'\)\)\s+where event_name = 'flight_training_lead_created'\s+and properties->>'client_event_id' like 'flight-training-lead:%';/)
  })

  it('uses lower(trim(email)) consistently without rewriting existing records', () => {
    expect(V194).toContain('on public.leads ((lower(trim(email))))')
    expect(V194).not.toContain('on public.leads ((lower(email)))')
    expect(CAPTURE).toContain('return value.trim().toLowerCase()')
    expect(CAPTURE).toContain('normalizeEmail(lead.email || \'\') === email')
    expect(CAPTURE).toContain('email: email,')
    expect(V194).toMatch(/does not\s+-- rewrite existing lead rows/)
  })
})
