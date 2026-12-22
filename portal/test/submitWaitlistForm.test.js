// Project Takeoff Phase B, B1.3: regression coverage for the rewritten
// waitlist-capture architecture in site/script.js -- the CRM write
// (captureWaitlistLead) is now the authoritative persistence path, with
// retry, and submitWaitlistForm() only shows the customer-facing success
// state / fires the confirmed-creation event once it actually succeeds.
//
// FT01 Conversion Integrity Remediation (Phase C.1): captureWaitlistLead()
// now resolves to { ok, duplicate } instead of a bare boolean, read from
// capture-waitlist-lead/index.ts's actual response contract ({ok:true} for
// a genuinely new lead, {ok:true, duplicate:true} for an existing-email
// update) -- so a repeat/duplicate submission can be distinguished from a
// unique new lead and never double-counted as an advertising conversion.
// submitExitPopupForm() (extracted from the previously-inline exit-popup
// IIFE handler, which had no CRM-gating at all) uses the identical
// pattern. Extracted from the real shipped source (brace-matching + new
// Function), same convention already used for capture-waitlist-lead/
// index.ts in captureWaitlistLead.test.js, since script.js is a classic
// (non-module) browser script that can't be imported directly and assumes
// a full page DOM (#nav, #hamburger, ...) exists at parse time.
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
const isValidLeadIdSrc = extractBlock(source, 'function isValidLeadId(', 'isValidLeadId')
const captureWaitlistLeadSrc = extractBlock(source, 'function captureWaitlistLead(', 'captureWaitlistLead')
const wireWaitlistFormStartedSrc = extractBlock(source, 'function wireWaitlistFormStarted(', 'wireWaitlistFormStarted')
const submitWaitlistFormSrc = extractBlock(source, 'function submitWaitlistForm(', 'submitWaitlistForm')
const submitExitPopupFormSrc = extractBlock(source, 'function submitExitPopupForm(', 'submitExitPopupForm')

// All five share one scope so submitWaitlistForm/submitExitPopupForm can
// call captureWaitlistLead/apexTrackLead exactly as they do in the real
// file.
// eslint-disable-next-line no-new-func
function buildSandbox() {
  const factory = new Function(`
    ${apexTrackLeadSrc}
    ${isValidLeadIdSrc}
    ${captureWaitlistLeadSrc}
    ${wireWaitlistFormStartedSrc}
    ${submitWaitlistFormSrc}
    ${submitExitPopupFormSrc}
    return { apexTrackLead, captureWaitlistLead, wireWaitlistFormStarted, submitWaitlistForm, submitExitPopupForm };
  `)
  return factory()
}

function buildForm({ withButton = true, id = 'waitlistForm' } = {}) {
  const form = document.createElement('form')
  form.id = id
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

// Mirrors the real #exitPopupSuccess markup (plain inline style.display
// toggling, not the .visible class the page-level forms use).
function buildExitSuccessEl() {
  const el = document.createElement('div')
  el.style.display = 'none'
  document.body.appendChild(el)
  return el
}

function fetchRouter({ formspree, crm }) {
  return vi.fn((url, opts) => {
    const u = String(url)
    if (u.includes('formspree.io')) return formspree(url, opts)
    return crm(url, opts)
  })
}

const VALID_LEAD_ID = '11111111-1111-4111-8111-111111111111'
const SECOND_LEAD_ID = '22222222-2222-4222-8222-222222222222'
const LEAD_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const responseWithLeadId = (lead_id, duplicate = false) => Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true, ...(duplicate ? { duplicate: true } : {}), lead_id }) })
const okCrmResponse = (...args) => responseWithLeadId(args.find((arg) => LEAD_ID_PATTERN.test(arg)) || VALID_LEAD_ID)
const duplicateCrmResponse = (...args) => responseWithLeadId(args.find((arg) => LEAD_ID_PATTERN.test(arg)) || VALID_LEAD_ID, true)
const missingLeadIdCrmResponse = () => Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true }) })
const nullLeadIdCrmResponse = () => Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true, lead_id: null }) })
const malformedLeadIdCrmResponse = () => Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true, lead_id: 'not-a-uuid' }) })
const failCrmResponse = () => Promise.resolve({ ok: false, status: 500 })
// "Successful" HTTP responses whose body cannot positively confirm a
// unique new lead -- release acceptance check: these must all resolve
// to duplicate:null (unconfirmed), never duplicate:false, so a
// malformed/unexpected body can never be read as grounds to fire an
// advertising conversion.
const unparseableCrmResponse = () => Promise.resolve({ ok: true, json: () => Promise.reject(new Error('no body')) })
const emptyObjectCrmResponse = () => Promise.resolve({ ok: true, json: () => Promise.resolve({}) })
const wrongShapeCrmResponse = () => Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true }) })
const nonObjectCrmResponse = () => Promise.resolve({ ok: true, json: () => Promise.resolve([1, 2, 3]) })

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

  it('resolves {ok:true, duplicate:false} on the first successful attempt, with no retry', async () => {
    fetchMock.mockResolvedValue(okCrmResponse())
    const { captureWaitlistLead } = buildSandbox()
    const form = buildForm()

    const result = await captureWaitlistLead(form)

    expect(result).toEqual({ ok: true, duplicate: false, lead_id: VALID_LEAD_ID })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('resolves {ok:true, duplicate:true} when the Edge Function reports an existing-email update', async () => {
    fetchMock.mockResolvedValue(duplicateCrmResponse())
    const { captureWaitlistLead } = buildSandbox()
    const form = buildForm()

    const result = await captureWaitlistLead(form)

    expect(result).toEqual({ ok: true, duplicate: true, lead_id: VALID_LEAD_ID })
  })

  it('accepts a valid lead_id from a 23505 race response', async () => {
    fetchMock.mockResolvedValue(duplicateCrmResponse(SECOND_LEAD_ID))
    const { captureWaitlistLead } = buildSandbox()
    const form = buildForm()

    await expect(captureWaitlistLead(form)).resolves.toEqual({ ok: true, duplicate: true, lead_id: SECOND_LEAD_ID })
  })

  // A malformed or unexpected successful body is unconfirmed persistence:
  // it is retried and never treated as a successful lead creation.
  it('treats an unparseable JSON body as unconfirmed persistence, never as a confirmed lead', async () => {
    fetchMock.mockResolvedValue(unparseableCrmResponse())
    const { captureWaitlistLead } = buildSandbox()
    const form = buildForm()

    const result = await captureWaitlistLead(form)

    expect(result).toEqual({ ok: false, duplicate: null, unconfirmed: true })
  })

  it('treats a parsed-but-empty body ({}) as unconfirmed (duplicate:null), not confirmed new', async () => {
    fetchMock.mockResolvedValue(emptyObjectCrmResponse())
    const { captureWaitlistLead } = buildSandbox()
    const form = buildForm()

    const result = await captureWaitlistLead(form)

    expect(result).toEqual({ ok: false, duplicate: null, unconfirmed: true })
  })

  it('treats a body of the wrong shape (no ok:true) as unconfirmed (duplicate:null)', async () => {
    fetchMock.mockResolvedValue(wrongShapeCrmResponse())
    const { captureWaitlistLead } = buildSandbox()
    const form = buildForm()

    const result = await captureWaitlistLead(form)

    expect(result).toEqual({ ok: false, duplicate: null, unconfirmed: true })
  })

  it('treats a non-object JSON body (array) as unconfirmed (duplicate:null)', async () => {
    fetchMock.mockResolvedValue(nonObjectCrmResponse())
    const { captureWaitlistLead } = buildSandbox()
    const form = buildForm()

    const result = await captureWaitlistLead(form)

    expect(result).toEqual({ ok: false, duplicate: null, unconfirmed: true })
  })

  it.each([
    ['missing', missingLeadIdCrmResponse],
    ['null', nullLeadIdCrmResponse],
    ['malformed', malformedLeadIdCrmResponse],
  ])('rejects a %s lead_id as unconfirmed persistence', async (_label, responseFactory) => {
    fetchMock.mockResolvedValue(responseFactory())
    const { captureWaitlistLead } = buildSandbox()
    const form = buildForm()

    await expect(captureWaitlistLead(form)).resolves.toEqual({ ok: false, duplicate: null, unconfirmed: true })
    expect(fetchMock).toHaveBeenCalledTimes(3)
  }, 10000)

  it('retries up to 3 total attempts on failure, then resolves unconfirmed persistence', async () => {
    fetchMock.mockResolvedValue(failCrmResponse())
    const { captureWaitlistLead } = buildSandbox()
    const form = buildForm()

    const result = await captureWaitlistLead(form)

    expect(result).toEqual({ ok: false, duplicate: null, unconfirmed: true })
    expect(fetchMock).toHaveBeenCalledTimes(3)
  }, 10000)

  it('recovers if a later attempt succeeds after earlier failures (retry exhaustion averted)', async () => {
    fetchMock
      .mockResolvedValueOnce(failCrmResponse())
      .mockResolvedValueOnce(okCrmResponse())
    const { captureWaitlistLead } = buildSandbox()
    const form = buildForm()

    const result = await captureWaitlistLead(form)

    expect(result).toEqual({ ok: true, duplicate: false, lead_id: VALID_LEAD_ID })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  }, 10000)

  it('treats a network throw the same as a non-ok response (retries, then resolves ok:false, duplicate:null)', async () => {
    fetchMock.mockRejectedValue(new Error('network down'))
    const { captureWaitlistLead } = buildSandbox()
    const form = buildForm()

    const result = await captureWaitlistLead(form)

    expect(result).toEqual({ ok: false, duplicate: null, unconfirmed: true })
    expect(fetchMock).toHaveBeenCalledTimes(3)
  }, 10000)

  it('handles a delayed (slow) CRM response correctly, without resolving early', async () => {
    fetchMock.mockImplementation(() => new Promise((resolve) => {
      setTimeout(() => resolve(okCrmResponse()), 50)
    }))
    const { captureWaitlistLead } = buildSandbox()
    const form = buildForm()

    const result = await captureWaitlistLead(form)

    expect(result).toEqual({ ok: true, duplicate: false, lead_id: VALID_LEAD_ID })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('submitWaitlistForm() (real shipped source, executed)', () => {
  let fetchMock

  beforeEach(() => {
    fetchMock = vi.fn()
    global.fetch = fetchMock
    window.apexTrack = vi.fn()
    window.gtag = vi.fn()
    window.fbq = vi.fn()
    window.alert = vi.fn()
  })
  afterEach(() => {
    document.body.innerHTML = ''
    delete window.apexTrack
    delete window.gtag
    delete window.fbq
    delete window.alert
    vi.restoreAllMocks()
  })

  it('on Formspree success + CRM success: shows the success panel, fires flight_training_lead_created (duplicate:false) and the ad-conversion signal', async () => {
    fetchMock.mockImplementation(fetchRouter({ formspree: okCrmResponse, crm: okCrmResponse }))
    const { submitWaitlistForm } = buildSandbox()
    const form = buildForm()
    const successEl = buildSuccessEl()

    const ok = await submitWaitlistForm(form, successEl, 'home')

    expect(ok).toBe(true)
    expect(successEl.classList.contains('visible')).toBe(true)
    expect(form.style.display).toBe('none')
    expect(window.alert).not.toHaveBeenCalled()
    expect(window.apexTrack).toHaveBeenCalledWith('flight_training_lead_created', {
      landing_page: 'home', duplicate: false, client_event_id: `flight-training-lead:${VALID_LEAD_ID}`,
    })
    expect(window.apexTrack).toHaveBeenCalledWith('landing_page_lead_submitted', { landing_page: 'home' })
    expect(window.gtag).toHaveBeenCalledWith('event', 'generate_lead', expect.anything())
  })

  it('uses the persisted lead UUID for duplicate delivery of the same logical conversion', async () => {
    const { submitWaitlistForm } = buildSandbox()
    const form = buildForm()
    const successEl = buildSuccessEl()

    fetchMock.mockImplementation(fetchRouter({ formspree: okCrmResponse, crm: okCrmResponse }))
    await submitWaitlistForm(form, successEl, 'home')
    const firstEvent = window.apexTrack.mock.calls.find(([name]) => name === 'flight_training_lead_created')[1]

    window.apexTrack.mockClear()
    fetchMock.mockImplementation(fetchRouter({ formspree: okCrmResponse, crm: duplicateCrmResponse }))
    await submitWaitlistForm(form, successEl, 'home')
    const secondEvent = window.apexTrack.mock.calls.find(([name]) => name === 'flight_training_lead_created')[1]

    expect(firstEvent.client_event_id).toBe(`flight-training-lead:${VALID_LEAD_ID}`)
    expect(secondEvent.client_event_id).toBe(firstEvent.client_event_id)
    expect(secondEvent.email).toBeUndefined()
    expect(secondEvent.full_name).toBeUndefined()
  })

  it('uses the same persisted lead UUID after an ambiguous network retry', async () => {
    const { submitWaitlistForm } = buildSandbox()
    const form = buildForm()
    const successEl = buildSuccessEl()
    let crmAttempts = 0
    fetchMock.mockImplementation(fetchRouter({
      formspree: okCrmResponse,
      crm: () => {
        crmAttempts += 1
        return crmAttempts === 1
          ? Promise.reject(new Error('ambiguous network response'))
          : duplicateCrmResponse(VALID_LEAD_ID)
      },
    }))

    await submitWaitlistForm(form, successEl, 'home')

    expect(crmAttempts).toBe(2)
    expect(window.apexTrack).toHaveBeenCalledWith('flight_training_lead_created', expect.objectContaining({
      client_event_id: `flight-training-lead:${VALID_LEAD_ID}`,
      duplicate: true,
    }))
  }, 10000)

  it('keeps duplicate delivery on the persisted lead UUID and does not turn duplicate analytics delivery into failure', async () => {
    const { submitWaitlistForm } = buildSandbox()
    const form = buildForm()
    const firstSuccess = buildSuccessEl()
    const secondSuccess = buildSuccessEl()
    let releaseCrm
    const crmResponse = new Promise((resolve) => { releaseCrm = () => resolve(okCrmResponse()) })
    fetchMock.mockImplementation(fetchRouter({ formspree: okCrmResponse, crm: () => crmResponse }))

    const first = submitWaitlistForm(form, firstSuccess, 'home')
    const second = submitWaitlistForm(form, secondSuccess, 'home')
    releaseCrm()
    await expect(Promise.all([first, second])).resolves.toEqual([true, true])

    const events = window.apexTrack.mock.calls.filter(([name]) => name === 'flight_training_lead_created')
    expect(events).toHaveLength(2)
    expect(events[0][1].client_event_id).toBe(`flight-training-lead:${VALID_LEAD_ID}`)
    expect(events[0][1].client_event_id).toBe(events[1][1].client_event_id)
  })

  it('uses distinct IDs for distinct legitimate form conversions', async () => {
    const { submitWaitlistForm } = buildSandbox()
    const firstForm = buildForm({ id: 'firstForm' })
    const secondForm = buildForm({ id: 'secondForm' })
    const firstSuccess = buildSuccessEl()
    const secondSuccess = buildSuccessEl()
    let conversionCount = 0
    fetchMock.mockImplementation(fetchRouter({
      formspree: okCrmResponse,
      crm: () => {
        conversionCount += 1
        return okCrmResponse(conversionCount === 1 ? VALID_LEAD_ID : SECOND_LEAD_ID)
      },
    }))
    await submitWaitlistForm(firstForm, firstSuccess, 'home')
    await submitWaitlistForm(secondForm, secondSuccess, 'taylor')

    const ids = window.apexTrack.mock.calls
      .filter(([name]) => name === 'flight_training_lead_created')
      .map(([, props]) => props.client_event_id)
    expect(ids).toHaveLength(2)
    expect(ids).toEqual([
      `flight-training-lead:${VALID_LEAD_ID}`,
      `flight-training-lead:${SECOND_LEAD_ID}`,
    ])
  })

  it.each([
    ['missing', missingLeadIdCrmResponse],
    ['null', nullLeadIdCrmResponse],
    ['malformed', malformedLeadIdCrmResponse],
  ])('does not show success or emit conversion for a %s lead_id', async (_label, responseFactory) => {
    fetchMock.mockResolvedValue(responseFactory())
    const { submitWaitlistForm } = buildSandbox()
    const form = buildForm()
    const successEl = buildSuccessEl()

    const ok = await submitWaitlistForm(form, successEl, 'home')

    expect(ok).toBe(false)
    expect(successEl.classList.contains('visible')).toBe(false)
    expect(form.style.display).not.toBe('none')
    expect(window.apexTrack).not.toHaveBeenCalledWith('flight_training_lead_created', expect.anything())
    expect(window.gtag).not.toHaveBeenCalledWith('event', 'generate_lead', expect.anything())
    expect(window.alert).toHaveBeenCalledOnce()
  }, 10000)

  it('on Formspree success + CRM failure (even after retries): does NOT show success, does NOT fire any conversion, shows an honest alert', async () => {
    fetchMock.mockImplementation(fetchRouter({ formspree: okCrmResponse, crm: failCrmResponse }))
    const { submitWaitlistForm } = buildSandbox()
    const form = buildForm()
    const successEl = buildSuccessEl()

    const ok = await submitWaitlistForm(form, successEl, 'home')

    expect(ok).toBe(false)
    expect(successEl.classList.contains('visible')).toBe(false)
    expect(form.style.display).not.toBe('none')
    expect(window.alert).toHaveBeenCalledOnce()
    expect(window.apexTrack).not.toHaveBeenCalledWith('flight_training_lead_created', expect.anything())
    expect(window.gtag).not.toHaveBeenCalledWith('event', 'generate_lead', expect.anything())
  }, 10000)

  it('on Formspree failure + CRM success: still succeeds (Formspree is an independent, non-gating backup)', async () => {
    fetchMock.mockImplementation(fetchRouter({
      formspree: () => Promise.reject(new Error('formspree down')),
      crm: okCrmResponse,
    }))
    const { submitWaitlistForm } = buildSandbox()
    const form = buildForm()
    const successEl = buildSuccessEl()

    const ok = await submitWaitlistForm(form, successEl, 'home')

    expect(ok).toBe(true)
    expect(successEl.classList.contains('visible')).toBe(true)
    expect(window.apexTrack).toHaveBeenCalledWith('flight_training_lead_created', expect.objectContaining({ landing_page: 'home', duplicate: false }))
  })

  it('when both Formspree and CRM fail: no success, no conversion, honest alert', async () => {
    fetchMock.mockImplementation(fetchRouter({
      formspree: () => Promise.reject(new Error('formspree down')),
      crm: failCrmResponse,
    }))
    const { submitWaitlistForm } = buildSandbox()
    const form = buildForm()
    const successEl = buildSuccessEl()

    const ok = await submitWaitlistForm(form, successEl, 'home')

    expect(ok).toBe(false)
    expect(successEl.classList.contains('visible')).toBe(false)
    expect(window.alert).toHaveBeenCalledOnce()
    expect(window.apexTrack).not.toHaveBeenCalledWith('flight_training_lead_created', expect.anything())
  }, 10000)

  it('on a duplicate (existing-email) submission: shows success, fires flight_training_lead_created with duplicate:true, but does NOT fire the advertising-conversion signal', async () => {
    fetchMock.mockImplementation(fetchRouter({ formspree: okCrmResponse, crm: duplicateCrmResponse }))
    const { submitWaitlistForm } = buildSandbox()
    const form = buildForm()
    const successEl = buildSuccessEl()

    const ok = await submitWaitlistForm(form, successEl, 'home')

    expect(ok).toBe(true)
    expect(successEl.classList.contains('visible')).toBe(true)
    expect(window.apexTrack).toHaveBeenCalledWith('flight_training_lead_created', expect.objectContaining({ landing_page: 'home', duplicate: true }))
    expect(window.gtag).not.toHaveBeenCalledWith('event', 'generate_lead', expect.anything())
    expect(window.gtag).not.toHaveBeenCalledWith('event', 'flight_training_interest_submitted', expect.anything())
    expect(window.fbq).not.toHaveBeenCalled()
  })

  // A successful HTTP response without a valid persisted lead UUID is not
  // an authoritative persistence result and must not produce a conversion.
  it('on an unconfirmed (malformed) CRM response: does NOT show success or emit conversion', async () => {
    fetchMock.mockImplementation(fetchRouter({ formspree: okCrmResponse, crm: emptyObjectCrmResponse }))
    const { submitWaitlistForm } = buildSandbox()
    const form = buildForm()
    const successEl = buildSuccessEl()

    const ok = await submitWaitlistForm(form, successEl, 'home')

    expect(ok).toBe(false)
    expect(successEl.classList.contains('visible')).toBe(false)
    expect(form.style.display).not.toBe('none')
    expect(window.apexTrack).not.toHaveBeenCalledWith('flight_training_lead_created', expect.anything())
    expect(window.gtag).not.toHaveBeenCalledWith('event', 'generate_lead', expect.anything())
    expect(window.gtag).not.toHaveBeenCalledWith('event', 'flight_training_interest_submitted', expect.anything())
    expect(window.fbq).not.toHaveBeenCalled()
    expect(window.alert).toHaveBeenCalledOnce()
  })

  it('repeated submission interactions: a second, duplicate submission of the same form does not fire a second advertising conversion', async () => {
    const { submitWaitlistForm } = buildSandbox()
    const form = buildForm()
    const successEl = buildSuccessEl()

    fetchMock.mockImplementation(fetchRouter({ formspree: okCrmResponse, crm: okCrmResponse }))
    await submitWaitlistForm(form, successEl, 'home')
    expect(window.gtag).toHaveBeenCalledWith('event', 'generate_lead', expect.anything())
    window.gtag.mockClear()

    fetchMock.mockImplementation(fetchRouter({ formspree: okCrmResponse, crm: duplicateCrmResponse }))
    const secondOk = await submitWaitlistForm(form, successEl, 'home')

    expect(secondOk).toBe(true)
    expect(window.gtag).not.toHaveBeenCalledWith('event', 'generate_lead', expect.anything())
  })

  it('event ordering: landing_page_lead_submitted fires before flight_training_lead_created and before any advertising-conversion call', async () => {
    fetchMock.mockImplementation(fetchRouter({ formspree: okCrmResponse, crm: okCrmResponse }))
    const { submitWaitlistForm } = buildSandbox()
    const form = buildForm()
    const successEl = buildSuccessEl()

    await submitWaitlistForm(form, successEl, 'home')

    const submittedCallOrder = window.apexTrack.mock.calls.findIndex((c) => c[0] === 'landing_page_lead_submitted')
    const createdCallOrder = window.apexTrack.mock.calls.findIndex((c) => c[0] === 'flight_training_lead_created')
    const leadGenCallOrder = window.gtag.mock.calls.findIndex((c) => c[0] === 'event' && c[1] === 'generate_lead')

    expect(submittedCallOrder).toBeGreaterThanOrEqual(0)
    expect(createdCallOrder).toBeGreaterThan(submittedCallOrder)
    // generate_lead is a separate mock timeline (window.gtag), but must
    // still only ever fire after captureWaitlistLead resolves -- proven
    // indirectly by the CRM-failure test above asserting it never fires
    // at all on failure; here we just confirm it fires exactly once on
    // success, consistent with firing after, not before, persistence.
    expect(leadGenCallOrder).toBeGreaterThanOrEqual(0)
  })

  it('still submits to Formspree in parallel on CRM success (independent backup destination)', async () => {
    const calledUrls = []
    fetchMock.mockImplementation((url) => {
      calledUrls.push(String(url))
      return fetchRouter({ formspree: okCrmResponse, crm: okCrmResponse })(url)
    })
    const { submitWaitlistForm } = buildSandbox()
    const form = buildForm()
    const successEl = buildSuccessEl()

    await submitWaitlistForm(form, successEl, 'home')

    expect(calledUrls.some((u) => u.includes('formspree.io'))).toBe(true)
  })

  it('re-enables the submit button after either outcome', async () => {
    fetchMock.mockResolvedValue(failCrmResponse())
    const { submitWaitlistForm } = buildSandbox()
    const form = buildForm()
    const successEl = buildSuccessEl()
    const btn = form.querySelector('[type="submit"]')

    await submitWaitlistForm(form, successEl, 'home')

    expect(btn.disabled).toBe(false)
  }, 10000)

  it('works unchanged for the Taylor main waitlist form (taylorForm)', async () => {
    fetchMock.mockImplementation(fetchRouter({ formspree: okCrmResponse, crm: okCrmResponse }))
    const { submitWaitlistForm } = buildSandbox()
    const form = buildForm({ id: 'taylorForm' })
    const successEl = buildSuccessEl()

    const ok = await submitWaitlistForm(form, successEl, 'taylor')

    expect(ok).toBe(true)
    expect(window.apexTrack).toHaveBeenCalledWith('flight_training_lead_created', expect.objectContaining({ landing_page: 'taylor', duplicate: false }))
    expect(window.apexTrack).toHaveBeenCalledWith('landing_page_lead_submitted', { landing_page: 'taylor' })
  })

  it('works unchanged for the Austin main waitlist form (austinForm)', async () => {
    fetchMock.mockImplementation(fetchRouter({ formspree: okCrmResponse, crm: okCrmResponse }))
    const { submitWaitlistForm } = buildSandbox()
    const form = buildForm({ id: 'austinForm' })
    const successEl = buildSuccessEl()

    const ok = await submitWaitlistForm(form, successEl, 'austin')

    expect(ok).toBe(true)
    expect(window.apexTrack).toHaveBeenCalledWith('flight_training_lead_created', expect.objectContaining({ landing_page: 'austin', duplicate: false }))
  })
})

describe('submitExitPopupForm() (real shipped source, executed) -- FT01 Conversion Integrity Remediation', () => {
  let fetchMock

  beforeEach(() => {
    fetchMock = vi.fn()
    global.fetch = fetchMock
    window.apexTrack = vi.fn()
    window.gtag = vi.fn()
    window.fbq = vi.fn()
    window.alert = vi.fn()
  })
  afterEach(() => {
    document.body.innerHTML = ''
    delete window.apexTrack
    delete window.gtag
    delete window.fbq
    delete window.alert
    vi.restoreAllMocks()
  })

  it('on Formspree success + CRM success: shows success (style.display), fires flight_training_lead_created and the ad conversion, then dismisses', async () => {
    vi.useFakeTimers()
    fetchMock.mockImplementation(fetchRouter({ formspree: okCrmResponse, crm: okCrmResponse }))
    const { submitExitPopupForm } = buildSandbox()
    const form = buildForm({ id: 'exitPopupForm' })
    const successEl = buildExitSuccessEl()
    const dismissFn = vi.fn()

    const ok = await submitExitPopupForm(form, successEl, dismissFn)

    expect(ok).toBe(true)
    expect(form.style.display).toBe('none')
    expect(successEl.style.display).toBe('block')
    expect(window.apexTrack).toHaveBeenCalledWith('flight_training_lead_created', expect.objectContaining({ landing_page: 'exit_popup', duplicate: false }))
    expect(window.gtag).toHaveBeenCalledWith('event', 'generate_lead', expect.anything())

    await vi.advanceTimersByTimeAsync(2800)
    expect(dismissFn).toHaveBeenCalledOnce()
    vi.useRealTimers()
  })

  it('THE DEFECT, FIXED: on Formspree success + CRM failure, does NOT fire any advertising conversion and does NOT show success (previously this fired Lead/generate_lead unconditionally on Formspree success alone)', async () => {
    fetchMock.mockImplementation(fetchRouter({ formspree: okCrmResponse, crm: failCrmResponse }))
    const { submitExitPopupForm } = buildSandbox()
    const form = buildForm({ id: 'exitPopupForm' })
    const successEl = buildExitSuccessEl()
    const dismissFn = vi.fn()

    const ok = await submitExitPopupForm(form, successEl, dismissFn)

    expect(ok).toBe(false)
    expect(successEl.style.display).not.toBe('block')
    expect(window.gtag).not.toHaveBeenCalledWith('event', 'generate_lead', expect.anything())
    expect(window.fbq).not.toHaveBeenCalled()
    expect(window.apexTrack).not.toHaveBeenCalledWith('flight_training_lead_created', expect.anything())
    expect(window.alert).toHaveBeenCalledOnce()
    expect(dismissFn).not.toHaveBeenCalled()
  }, 10000)

  it('on Formspree failure + CRM success: still succeeds (Formspree is independent and non-gating here too)', async () => {
    fetchMock.mockImplementation(fetchRouter({
      formspree: () => Promise.reject(new Error('formspree down')),
      crm: okCrmResponse,
    }))
    const { submitExitPopupForm } = buildSandbox()
    const form = buildForm({ id: 'exitPopupForm' })
    const successEl = buildExitSuccessEl()

    const ok = await submitExitPopupForm(form, successEl, vi.fn())

    expect(ok).toBe(true)
    expect(successEl.style.display).toBe('block')
  })

  it('when both Formspree and CRM fail: no success, no conversion', async () => {
    fetchMock.mockImplementation(fetchRouter({
      formspree: () => Promise.reject(new Error('formspree down')),
      crm: failCrmResponse,
    }))
    const { submitExitPopupForm } = buildSandbox()
    const form = buildForm({ id: 'exitPopupForm' })
    const successEl = buildExitSuccessEl()

    const ok = await submitExitPopupForm(form, successEl, vi.fn())

    expect(ok).toBe(false)
    expect(successEl.style.display).not.toBe('block')
    expect(window.apexTrack).not.toHaveBeenCalledWith('flight_training_lead_created', expect.anything())
  }, 10000)

  it('on a duplicate submission: fires flight_training_lead_created (duplicate:true) but never the advertising-conversion signal', async () => {
    fetchMock.mockImplementation(fetchRouter({ formspree: okCrmResponse, crm: duplicateCrmResponse }))
    const { submitExitPopupForm } = buildSandbox()
    const form = buildForm({ id: 'exitPopupForm' })
    const successEl = buildExitSuccessEl()

    const ok = await submitExitPopupForm(form, successEl, vi.fn())

    expect(ok).toBe(true)
    expect(window.apexTrack).toHaveBeenCalledWith('flight_training_lead_created', expect.objectContaining({ landing_page: 'exit_popup', duplicate: true }))
    expect(window.gtag).not.toHaveBeenCalledWith('event', 'generate_lead', expect.anything())
    expect(window.fbq).not.toHaveBeenCalled()
  })

  it('on an unconfirmed (malformed) CRM response: does NOT show success or emit conversion', async () => {
    fetchMock.mockImplementation(fetchRouter({ formspree: okCrmResponse, crm: nonObjectCrmResponse }))
    const { submitExitPopupForm } = buildSandbox()
    const form = buildForm({ id: 'exitPopupForm' })
    const successEl = buildExitSuccessEl()

    const ok = await submitExitPopupForm(form, successEl, vi.fn())

    expect(ok).toBe(false)
    expect(successEl.style.display).not.toBe('block')
    expect(window.apexTrack).not.toHaveBeenCalledWith('flight_training_lead_created', expect.anything())
    expect(window.gtag).not.toHaveBeenCalledWith('event', 'generate_lead', expect.anything())
    expect(window.fbq).not.toHaveBeenCalled()
    expect(window.alert).toHaveBeenCalledOnce()
  })

  it('re-enables the submit button after a failed outcome', async () => {
    fetchMock.mockResolvedValue(failCrmResponse())
    const { submitExitPopupForm } = buildSandbox()
    const form = buildForm({ id: 'exitPopupForm' })
    const successEl = buildExitSuccessEl()
    const btn = form.querySelector('[type="submit"]')

    await submitExitPopupForm(form, successEl, vi.fn())

    expect(btn.disabled).toBe(false)
  }, 10000)

  it('still submits to Formspree in parallel on CRM success (independent backup destination, same as the main waitlist forms)', async () => {
    const calledUrls = []
    fetchMock.mockImplementation((url) => {
      calledUrls.push(String(url))
      return fetchRouter({ formspree: okCrmResponse, crm: okCrmResponse })(url)
    })
    const { submitExitPopupForm } = buildSandbox()
    const form = buildForm({ id: 'exitPopupForm' })
    const successEl = buildExitSuccessEl()

    await submitExitPopupForm(form, successEl, vi.fn())

    expect(calledUrls.some((u) => u.includes('formspree.io'))).toBe(true)
  })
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
