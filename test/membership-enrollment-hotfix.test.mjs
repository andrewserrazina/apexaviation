// APEX-MEM-001 post-launch hotfix: DEF-01 (enrollment navigation) and
// DEF-02 (Systems Lab free-access claims).
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

const read = (name) => fs.readFileSync(new URL(`../site/${name}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const portalJs = read('portal-stable.js')
const slice = (from, to) => portalJs.slice(portalJs.indexOf(from), portalJs.indexOf(to))
const settle = () => new Promise((r) => setImmediate(r))

function render(state, { overview, checkout = { data: { url: 'https://checkout.stripe.com/c/pay/x' } } } = {}) {
  const elements = {}
  const node = () => ({ hidden: true, children: [], style: {}, textContent: '', appendChild(n) { this.children.push(n) }, replaceChildren() { this.children = [] }, setAttribute() {}, addEventListener(_, cb) { this.click = cb } })
  const calls = [], redirects = [], events = [], sections = []
  vm.runInNewContext(slice('  function renderMembershipSubscription()', '  function renderBillingHistory()') + '\nrenderMembershipSubscription()', {
    document: { getElementById: (id) => (elements[id] ??= node()), createElement: node },
    member: { id: 'm1' }, accessToken: 't', URL, Date, Number,
    window: { confirm: () => true, location: { assign: (u) => redirects.push(u) }, apexTrack: (...a) => events.push(a), apexShowSection: (s) => sections.push(s) },
    apexSupabase: { functions: { invoke: (_, o) => { calls.push(o.body.action); return Promise.resolve(o.body.action === 'overview' ? overview ?? { data: { membership: { state }, standalone: { checkridePrep: false } } } : checkout) } } },
  })
  const block = () => elements.membershipEnrollBlock.children
  return { calls, redirects, events, sections, block, buttons: () => block().filter((n) => n.click), text: () => block().map((n) => n.textContent).join(' | ') }
}

for (const state of ['none', 'expired']) {
  test(`${state}: one enrollment CTA; checkout_started only once Stripe returns a session`, async () => {
    const r = render(state); await settle()
    assert.deepEqual(r.buttons().map((b) => b.textContent), ['Join All-Access — $19.99/month'])
    assert.equal(r.events.length, 0)
    r.buttons()[0].click(); await settle()
    assert.deepEqual(r.calls, ['overview', 'checkout'])
    assert.deepEqual(r.redirects, ['https://checkout.stripe.com/c/pay/x'])
    assert.equal(r.events.length, 1)
    assert.equal(r.events[0][0], 'checkout_started')
    assert.equal(r.events[0][1].product, 'membership')
  })
}

test('a failed or unsafe checkout records no checkout_started', async () => {
  for (const checkout of [{ error: {} }, { data: { url: 'https://evil.example/' } }]) {
    const r = render('none', { checkout }); await settle()
    r.buttons()[0].click(); await settle()
    assert.equal(r.redirects.length, 0)
    assert.equal(r.events.length, 0)
  }
})

for (const state of ['active', 'canceling', 'grace']) {
  test(`${state}: routed to training or management, never a second checkout`, async () => {
    const r = render(state); await settle()
    const labels = r.buttons().map((b) => b.textContent)
    assert.ok(!labels.some((l) => /Join/.test(l)))
    assert.ok(labels.includes('Go to your training') && labels.includes('Membership settings'))
    assert.equal(labels.includes('Update payment method'), state === 'grace')
    r.buttons().find((b) => b.textContent === 'Go to your training').click()
    assert.deepEqual(r.sections, ['dashboard'])
    assert.deepEqual(r.calls, ['overview'])
  })
}

test('revoked: no enrollment button', async () => {
  const r = render('revoked'); await settle()
  assert.equal(r.buttons().length, 0)
  assert.match(r.text(), /access was removed/)
})

test('disabled or failing backend says so instead of loading forever', async () => {
  const off = render('none', { overview: { error: { context: { status: 404 } } } }); await settle()
  assert.match(off.text(), /not available/)
  const down = render('none', { overview: { error: {} } }); await settle()
  assert.match(down.text(), /temporarily unavailable/)
})

test('signed-out visitors keep enrollment intent, source and UTM through login', () => {
  const window = { location: { search: '?source=marketing_membership&utm_source=instagram', hash: '#membership', href: '' } }
  vm.runInNewContext(slice('  function redirectToLoginPreservingContext()', '  // Phase 9B.1: same narrow classifier') + '\nredirectToLoginPreservingContext()', { window, URLSearchParams })
  assert.equal(window.location.href, 'portal-login.html?dest=membership&source=marketing_membership&utm_source=instagram')
  const login = read('portal-login.html')
  assert.match(login, /signupDest === 'membership'/)
  assert.match(read('portal.html'), /id="section-membership"[\s\S]{0,900}\$19\.99/)
  assert.match(read('portal.html'), /data-section="membership"/)
})

test('no public page advertises Systems Lab as free or claims enforced gating', () => {
  const pages = fs.readdirSync(new URL('../site/', import.meta.url)).filter((f) => f.endsWith('.html'))
  for (const page of pages) {
    for (const sentence of read(page).split(/(?<=[.!?])\s+|\n/)) {
      if (!/Systems? Labs?\b/i.test(sentence)) continue
      assert.doesNotMatch(sentence, /\bfree\b|at no cost|without (a )?(paid )?membership/i, `${page}: ${sentence.trim().slice(0, 160)}`)
    }
  }
})

test('landing handoff accepts the real first-touch shapes and still records the CTA click', () => {
  const events = []
  let click
  const link = { href: 'https://apexaviationtx.com/portal?source=marketing_membership#membership', dataset: { ctaLabel: 'hero' }, hasAttribute: () => true, addEventListener: (_, cb) => { click = cb } }
  vm.runInNewContext(read('membership-landing.js'), {
    URL, URLSearchParams,
    window: {
      location: { search: '' }, apexTrack: (...a) => events.push(a),
      apexGetFirstTouchUtm: () => ({ source: 'instagram', medium: null }),
      apexGetFirstTouchLanding: () => ({ landing_page: '/blog', at: '2026-12-01T00:00:00Z' }),
    },
    document: { querySelectorAll: () => [link] },
  })
  const url = new URL(link.href)
  assert.equal(url.searchParams.get('utm_source'), 'instagram')
  assert.equal(url.searchParams.get('first_touch_landing'), '/blog')
  click()
  assert.equal(events[0][0], 'membership_cta_clicked')
  assert.match(read('readiness-assessment.html'), /apexGetFirstTouchLanding\(\) \|\| \{\}\)\.landing_page/)
})

test('the landing page can deliver its click event, and analytics inserts survive navigation', () => {
  const html = read('membership.html')
  const order = ['vendor/supabase-js', 'portal-supabase.js', 'analytics-events.js', 'membership-landing.js'].map((s) => html.indexOf(`${s}`))
  assert.ok(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1])), String(order))
  const sent = []
  let options
  vm.runInNewContext(read('portal-supabase.js'), {
    window: {}, Object, String, fetch: (input, init) => sent.push([input, init]),
    supabase: { createClient: (_url, _key, o) => { options = o } },
  })
  options.global.fetch('https://x.supabase.co/rest/v1/analytics_events', { method: 'POST' })
  options.global.fetch('https://x.supabase.co/functions/v1/membership', { method: 'POST' })
  assert.equal(sent[0][1].keepalive, true)
  assert.equal(sent[1][1].keepalive, undefined)
})

test('the membership pixel purchase fires once, only for a server-confirmed subscription', async () => {
  const source = read('portal-stable.js')
  const block = source.slice(source.indexOf('(function reportMembershipPurchase'), source.indexOf("onPaidReturn('groundschoolpack'"))
  const run = async (data, store, search = 'checkout=return') => {
    const fired = []
    vm.runInNewContext(block, {
      urlParams: new URLSearchParams(search), authReady: Promise.resolve(), Date, Number, Promise,
      setTimeout: (fn) => fn(), fireGa4Purchase: () => {},
      apexSupabase: { rpc: async () => ({ data, error: null }) },
      window: { fbq: true }, fbq: (...args) => fired.push(args),
      localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v }, removeItem: (k) => { delete store[k] } },
    })
    await new Promise((resolve) => setImmediate(resolve))
    return fired
  }
  const store = {}
  const purchase = { id: 'membership_1', tier: 'monthly', price: 19.99 }
  assert.equal((await run(null, store)).length, 0)
  const first = await run(purchase, store)
  assert.equal(first.length, 1)
  assert.equal(first[0][1], 'Purchase')
  assert.equal(first[0][3].eventID, 'membership_1')
  assert.equal((await run(purchase, store)).length, 0)
  assert.equal((await run(purchase, {}, '')).length, 0)
})
