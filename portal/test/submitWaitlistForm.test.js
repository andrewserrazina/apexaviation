// Project Takeoff Phase B, B1.3: regression coverage for the rewritten
// waitlist-capture architecture in site/script.js -- the CRM write
// (captureWaitlistLead) is now the authoritative persistence path, with
// retry, and submitWaitlistForm() only shows the customer-facing success
// state / fires the confirmed-creation event once it actually succeeds.
// Extracted from the real shipped source (brace-matching + new Function),
// same convention already used for capture-waitlist-lead/index.ts in
// captureWaitlistLead.test.js, since script.js is a classic (non-module)
// browser script that can't be imported directly and assumes a full page
// DOM (#nav, #hamburger, ...) exists at parse time.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE_PATH = path.join(REPO_ROOT, '..', 'site', 'script.js')
const source = readFileSync(SOURCE_PATH, 'utf8')

function extractBlock(src, marker, label = marker) {
  const startIdx = src.indexOf(marker)
  expect(startIdx, `${label} not found`).toBeGreaterThan(-1)
  const braceOpen = src.indexOf('{', startIdx)
  let depth = 0
  let i = braceOpen
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++
    else if (src[i] === '}') {
      depth--
      if (depth === 0) break
    }
  }
  return src.slice(startIdx, i + 1)
}

const apexTrackLeadSrc = extractBlock(source, 'function apexTrackLead(', 'apexTrackLead')
const captureWaitlistLeadSrc = extractBlock(source, 'function captureWaitlistLead(', 'captureWaitlistLead')
const wireWaitlistFormStartedSrc = extractBlock(source, 'function wireWaitlistFormStarted(', 'wireWaitlistFormStarted')
const submitWaitlistFormSrc = extractBlock(source, 'function submitWaitlistForm(', 'submitWaitlistForm')

// All four share one scope so submitWaitlistForm can call
// captureWaitlistLead/apexTrackLead exactly as they do in the real file.
// eslint-disable-next-line no-new-func
function buildSandbox() {
  const factory = new Function(`
    ${apexTrackLeadSrc}
    ${captureWaitlistLeadSrc}
    ${wireWaitlistFormStartedSrc}
    ${submitWaitlistFormSrc}
    return { apexTrackLead, captureWaitlistLead, wireWaitlistFormStarted, submitWaitlistForm };
  `)
  return factory()
}

function buildForm({ withButton = true } = {}) {
  const form = document.createElement('form')
  form.id = 'waitlistForm'
  const email = document.createElement('input')
  email.name = 'email'
  email.value = 'andrew@example.com'
  form.appendChild(email)
  if (withButton) {
    const btn = document.createElement('button')
    btn.type = 'submit'
    btn.textContent = 'Join the Waitlist'
    form.appendChild(btn)
  }
  document.body.appendChild(form)
  return form
}

function buildSuccessEl() {
  const el = document.createElement('div')
  el.className = 'form__success'
  document.body.appendChild(el)
  return el
}

describe('captureWaitlistLead() (real shipped source, executed)', () => {
  let fetchMock

  beforeEach(() => {
    fetchMock = vi.fn()
    global.fetch = fetchMock
  })
  afterEach(() => {
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  it('resolves true on the first successful attempt, with no retry', async () => {
    fetchMock.mockResolvedValue({ ok: true })
    const { captureWaitlistLead } = buildSandbox()
    const form = buildForm()

    const result = await captureWaitlistLead(form)

    expect(result).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('retries up to 3 total attempts on failure, then resolves false', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500 })
    const { captureWaitlistLead } = buildSandbox()
    const form = buildForm()

    const result = await captureWaitlistLead(form)

    expect(result).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(3)
  }, 10000)

  it('recovers if a later attempt succeeds after earlier failures', async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValueOnce({ ok: true })
    const { captureWaitlistLead } = buildSandbox()
    const form = buildForm()

    const result = await captureWaitlistLead(form)

    expect(result).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  }, 10000)

  it('treats a network throw the same as a non-ok response (retries, then resolves false)', async () => {
    fetchMock.mockRejectedValue(new Error('network down'))
    const { captureWaitlistLead } = buildSandbox()
    const form = buildForm()

    const result = await captureWaitlistLead(form)

    expect(result).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(3)
  }, 10000)
})

describe('submitWaitlistForm() (real shipped source, executed)', () => {
  let fetchMock

  beforeEach(() => {
    fetchMock = vi.fn()
    global.fetch = fetchMock
    window.apexTrack = vi.fn()
    window.gtag = vi.fn()
    window.alert = vi.fn()
  })
  afterEach(() => {
    document.body.innerHTML = ''
    delete window.apexTrack
    delete window.gtag
    delete window.alert
    vi.restoreAllMocks()
  })

  it('on CRM success: shows the success panel, fires flight_training_lead_created, never shows an error', async () => {
    fetchMock.mockImplementation((url) => {
      if (String(url).includes('formspree.io')) return Promise.resolve({ ok: true })
      return Promise.resolve({ ok: true })
    })
    const { submitWaitlistForm } = buildSandbox()
    const form = buildForm()
    const successEl = buildSuccessEl()

    const ok = await submitWaitlistForm(form, successEl, 'home')

    expect(ok).toBe(true)
    expect(successEl.classList.contains('visible')).toBe(true)
    expect(form.style.display).toBe('none')
    expect(window.alert).not.toHaveBeenCalled()
    expect(window.apexTrack).toHaveBeenCalledWith('flight_training_lead_created', { landing_page: 'home' })
    expect(window.apexTrack).toHaveBeenCalledWith('landing_page_lead_submitted', { landing_page: 'home' })
  })

  it('still submits to Formspree in parallel on CRM success (independent backup destination)', async () => {
    const calledUrls = []
    fetchMock.mockImplementation((url) => {
      calledUrls.push(String(url))
      return Promise.resolve({ ok: true })
    })
    const { submitWaitlistForm } = buildSandbox()
    const form = buildForm()
    const successEl = buildSuccessEl()

    await submitWaitlistForm(form, successEl, 'home')

    expect(calledUrls.some((u) => u.includes('formspree.io'))).toBe(true)
  })

  it('on CRM failure (even after retries): does NOT show the success panel, does NOT fire the created event, shows an honest alert', async () => {
    fetchMock.mockImplementation((url) => {
      if (String(url).includes('formspree.io')) return Promise.resolve({ ok: true }) // Formspree can still succeed independently
      return Promise.resolve({ ok: false, status: 500 }) // CRM write keeps failing
    })
    const { submitWaitlistForm } = buildSandbox()
    const form = buildForm()
    const successEl = buildSuccessEl()

    const ok = await submitWaitlistForm(form, successEl, 'home')

    expect(ok).toBe(false)
    expect(successEl.classList.contains('visible')).toBe(false)
    expect(form.style.display).not.toBe('none')
    expect(window.alert).toHaveBeenCalledOnce()
    expect(window.apexTrack).not.toHaveBeenCalledWith('flight_training_lead_created', expect.anything())
  }, 10000)

  it('re-enables the submit button after either outcome', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500 })
    const { submitWaitlistForm } = buildSandbox()
    const form = buildForm()
    const successEl = buildSuccessEl()
    const btn = form.querySelector('[type="submit"]')

    await submitWaitlistForm(form, successEl, 'home')

    expect(btn.disabled).toBe(false)
  }, 10000)
})

describe('wireWaitlistFormStarted() (real shipped source, executed)', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    delete window.apexTrack
  })

  it('fires waitlist_form_started once, on the first focus-in, never again', () => {
    window.apexTrack = vi.fn()
    const { wireWaitlistFormStarted } = buildSandbox()
    const form = buildForm()
    wireWaitlistFormStarted(form, 'taylor')

    const input = form.querySelector('input')
    input.dispatchEvent(new Event('focusin', { bubbles: true }))
    input.dispatchEvent(new Event('focusin', { bubbles: true }))

    expect(window.apexTrack).toHaveBeenCalledTimes(1)
    expect(window.apexTrack).toHaveBeenCalledWith('waitlist_form_started', { landing_page: 'taylor' })
  })

  it('does nothing if apexTrack is unavailable', () => {
    const { wireWaitlistFormStarted } = buildSandbox()
    const form = buildForm()
    expect(() => {
      wireWaitlistFormStarted(form, 'taylor')
      form.querySelector('input').dispatchEvent(new Event('focusin', { bubbles: true }))
    }).not.toThrow()
  })
})
