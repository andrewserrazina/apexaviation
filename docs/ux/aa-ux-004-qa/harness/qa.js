// AA-UX-004 browser QA against a fixture session. All requests are served
// from local files by Playwright routing; anything else is aborted and
// logged, so nothing reaches Supabase, analytics or any other service.
// usage: node qa.js <branchSiteDir> <mainSiteDir> <screenshotDir> <outJson>
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright-core')
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')
const FAKE = fs.readFileSync(path.join(__dirname, 'fake-supabase.js'), 'utf8')
const [BRANCH_SITE, MAIN_SITE, SHOTS, OUT] = process.argv.slice(2)
const EXE = path.join(process.env.LOCALAPPDATA, 'ms-playwright/chromium-1255/chrome-win64/chrome.exe')
const LOCAL = 'http://localhost:8799'
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2', '.ico': 'image/x-icon' }
const SITE_HOSTS = ['localhost', 'apexaviationtx.com', 'claude-aa-ux-004-quick-wins.apexadvantage.pages.dev']
const results = { blocked: [], scenarios: {} }

function fileFor(siteDir, pathname) {
  let p = decodeURIComponent(pathname)
  if (p.endsWith('/')) p += 'index.html'
  let f = path.join(siteDir, p)
  if (!fs.existsSync(f) && fs.existsSync(f + '.html')) f += '.html'
  return fs.existsSync(f) && fs.statSync(f).isFile() ? f : null
}

async function newPage(browser, { tier = 'free', snapshot = 'none', site = BRANCH_SITE, viewport = { width: 1280, height: 900 }, scale = 1 } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: scale })
  await ctx.addInitScript((qa) => { window.__QA = qa }, { tier, snapshot })
  await ctx.route('**/*', async (route) => {
    const u = new URL(route.request().url())
    if (SITE_HOSTS.includes(u.hostname)) {
      if (u.pathname.startsWith('/portal-supabase.js')) return route.fulfill({ contentType: 'application/javascript', body: FAKE })
      const f = fileFor(site, u.pathname)
      if (!f) return route.fulfill({ status: 404, body: 'not found' })
      return route.fulfill({ contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) })
    }
    if (u.hostname === 'cdn.jsdelivr.net' && u.pathname.includes('supabase-js')) {
      return route.fulfill({ contentType: 'application/javascript', body: 'window.supabase={createClient:function(){return window.apexSupabase}};' })
    }
    if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') return route.continue()
    results.blocked.push(u.hostname)
    return route.abort()
  })
  const page = await ctx.newPage()
  page.__errors = []
  page.on('pageerror', (e) => page.__errors.push(String(e.message).slice(0, 200)))
  page.on('console', (m) => { if (m.type() === 'error') page.__errors.push(m.text().slice(0, 200)) })
  return page
}

async function openPortal(page, { flag, hash = '', host = LOCAL }) {
  const q = flag ? '?ux_quick_wins_v1=1' : ''
  await page.goto(`${host}/portal.html${q}${hash}`, { waitUntil: 'load' })
  await page.waitForFunction(() => document.querySelectorAll('#studentStudyPlanList > *').length > 0, null, { timeout: 8000 }).catch(() => {})
  await page.waitForTimeout(600)
}

const state = (page) => page.evaluate(() => {
  const txt = (el) => (el ? el.innerText.replace(/\s+/g, ' ').trim() : null)
  const active = document.querySelector('.portal-section.active')
  return {
    flagOn: !!(window.ApexUxQuickWins && window.ApexUxQuickWins.isEnabled()),
    activeSection: active ? active.id.replace('section-', '') : null,
    unlockModalShown: !!(document.getElementById('unlockModalOverlay') && document.getElementById('unlockModalOverlay').classList.contains('show')),
    planRows: [...document.querySelectorAll('#studentStudyPlanList [data-plan-idx]')].map(txt),
    planRowRoles: [...document.querySelectorAll('#studentStudyPlanList [data-plan-idx]')].map((r) => `${r.getAttribute('role')}/${r.getAttribute('tabindex')}`),
    why: txt(document.getElementById('trainingPlanWhy')),
    upgradeCard: (() => { const c = document.getElementById('trainingPlanUpgradeCard'); return c && !c.hidden ? txt(c) : null })(),
    focusPanel: txt(document.getElementById('trainingPlanFocus')),
    weakAreasFirst: txt(document.querySelector('#weakAreasList > *')),
    navLabels: [...document.querySelectorAll('.portal-nav__item[data-section]')].map((b) => `${b.dataset.section}=${txt(b)}`),
  }
})

async function axe(page) {
  await page.addScriptTag({ content: AXE })
  return page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, targets: v.nodes.slice(0, 4).map((n) => n.target.join(' ')) }))
  })
}

async function shot(page, name, selector) {
  const file = path.join(SHOTS, name + '.png')
  if (selector) {
    const el = await page.$(selector)
    if (el) { await el.screenshot({ path: file }); return name + '.png' }
  }
  await page.screenshot({ path: file, fullPage: false })
  return name + '.png'
}

async function main() {
  fs.mkdirSync(SHOTS, { recursive: true })
  const browser = await chromium.launch({ executablePath: EXE })
  const R = results.scenarios

  // 1. Training Plan states, flag off and on.
  const states = [
    ['free', 'none'], ['paid', 'evidence'], ['paid', 'none'], ['paid', 'allstrong'],
  ]
  for (const [tier, snapshot] of states) {
    for (const flag of [false, true]) {
      const key = `${tier}-${snapshot}-${flag ? 'on' : 'off'}`
      const page = await newPage(browser, { tier, snapshot })
      await openPortal(page, { flag })
      R[key] = await state(page)
      R[key].screenshot = await shot(page, `plan-${key}`, '.portal-my-training')
      if (tier === 'free' && flag) R[key].upgradeShot = await shot(page, `upgrade-card-${key}`, '#trainingPlanUpgradeCard')
      R[key].errors = page.__errors
      R[key].writes = await page.evaluate(() => window.__qaWrites.filter((w) => w.op || w.fn))
      if (snapshot !== 'allstrong') R[key].axe = await axe(page)
      await page.context().close()
    }
  }

  // 2. Flag-off parity with origin/main: the same fixture on main's site.
  for (const [tier, snapshot] of [['free', 'none'], ['paid', 'evidence']]) {
    const page = await newPage(browser, { tier, snapshot, site: MAIN_SITE })
    await openPortal(page, { flag: false })
    const main = await state(page)
    const dashMain = await page.evaluate(() => document.getElementById('section-dashboard').innerText)
    await page.context().close()
    const page2 = await newPage(browser, { tier, snapshot })
    await openPortal(page2, { flag: false })
    const dashBranch = await page2.evaluate(() => document.getElementById('section-dashboard').innerText)
    const branch = await state(page2)
    await page2.context().close()
    const strip = (s) => s.replace(/\d{1,2}:\d{2}(:\d{2})?\s?(AM|PM)?/g, '').replace(/\s+/g, ' ')
    R[`parity-${tier}`] = {
      dashboardTextIdentical: strip(dashMain) === strip(dashBranch),
      planRowsIdentical: JSON.stringify(main.planRows) === JSON.stringify(branch.planRows),
      navIdentical: JSON.stringify(main.navLabels) === JSON.stringify(branch.navLabels),
      mainPlanRows: main.planRows,
    }
  }

  // 3. Free plan actionability, flag on: every row by keyboard.
  {
    const probe = await newPage(browser, { tier: 'free' })
    await openPortal(probe, { flag: true })
    const n = (await state(probe)).planRows.length
    await probe.context().close()
    R['free-actions'] = []
    for (let i = 0; i < n; i++) {
      const page = await newPage(browser, { tier: 'free' })
      await openPortal(page, { flag: true })
      const label = (await state(page)).planRows[i]
      await page.focus(`#studentStudyPlanList [data-plan-idx="${i}"]`)
      await page.keyboard.press('Enter')
      await page.waitForTimeout(700)
      const s = await state(page)
      R['free-actions'].push({ label, url: page.url().replace(LOCAL, ''), activeSection: s.activeSection, paywall: s.unlockModalShown })
      await page.context().close()
    }
    // the upgrade card button is the only path to the paywall
    const page = await newPage(browser, { tier: 'free' })
    await openPortal(page, { flag: true })
    await page.focus('#trainingPlanUpgradeCard [data-plan-upgrade]')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(500)
    R['free-upgrade-button'] = { paywall: (await state(page)).unlockModalShown }
    await page.context().close()
  }

  // 4. Keyboard: nav activation moves focus to the section heading; tab order reaches plan rows.
  for (const flag of [false, true]) {
    const page = await newPage(browser, { tier: 'paid', snapshot: 'evidence' })
    await openPortal(page, { flag })
    await page.focus('.portal-nav__item[data-section="free-resources"]')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(400)
    const afterNav = await page.evaluate(() => { const a = document.activeElement; return `${a.tagName} ${a.innerText.slice(0, 60)}` })
    await page.focus('.portal-nav__item[data-section="dashboard"]')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(400)
    const reachable = []
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press('Tab')
      const d = await page.evaluate(() => { const a = document.activeElement; return { plan: !!a.closest('#studentStudyPlanList'), focus: !!a.closest('#trainingPlanFocus,#trainingPlanCheckride,#trainingPlanReadiness'), outline: getComputedStyle(a).outlineStyle } })
      if (d.plan || d.focus) reachable.push(d)
    }
    R[`keyboard-${flag ? 'on' : 'off'}`] = { focusAfterNavActivation: afterNav, planOrPanelStopsReachedByTab: reachable.length, focusOutlineStyles: [...new Set(reachable.map((r) => r.outline))] }
    await page.context().close()
  }

  // 5. Small screen and 200% zoom (1280 CSS px at 2x = 640 CSS px viewport).
  for (const [name, viewport, scale] of [['375', { width: 375, height: 812 }, 2], ['zoom200', { width: 640, height: 450 }, 2]]) {
    for (const tier of ['free', 'paid']) {
      const page = await newPage(browser, { tier, snapshot: 'evidence', viewport, scale })
      await openPortal(page, { flag: true })
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      const cardOverflow = await page.evaluate(() => { const c = document.querySelector('.portal-my-training'); return c ? c.scrollWidth - c.clientWidth : null })
      R[`${name}-${tier}`] = { horizontalOverflowPx: overflow, trainingCardOverflowPx: cardOverflow, screenshot: await shot(page, `${name}-${tier}-on`, '.portal-my-training') }
      await page.context().close()
    }
  }

  // 6. Hash deep links, flag off vs on.
  R.hashes = {}
  for (const tier of ['free', 'paid']) {
    for (const hash of ['#learn', '#free-resources', '#scenarios', '#checkride-prep', '#progress', '#study-packs', '#private-instruction', '#no-such-section']) {
      const row = {}
      for (const flag of [false, true]) {
        const page = await newPage(browser, { tier, snapshot: 'evidence' })
        await openPortal(page, { flag, hash })
        const s = await state(page)
        row[flag ? 'on' : 'off'] = `${s.activeSection}${s.unlockModalShown ? ' +unlock modal' : ''}`
        await page.context().close()
      }
      R.hashes[`${tier} ${hash}`] = row
    }
  }

  // 7. Systems Lab hub: Back to Learn, then the return path.
  for (const tier of ['free', 'paid']) {
    for (const flag of [false, true]) {
      const page = await newPage(browser, { tier, snapshot: 'evidence' })
      await page.goto(`${LOCAL}/systems-lab/${flag ? '?ux_quick_wins_v1=1' : ''}`, { waitUntil: 'load' })
      await page.waitForTimeout(800)
      const visible = await page.evaluate(() => { const l = document.querySelector('[data-ux-back-to-learn]'); return !!l && !l.hidden && l.offsetParent !== null })
      const key = `lab-${tier}-${flag ? 'on' : 'off'}`
      R[key] = { backToLearnVisible: visible, backToPortalPresent: await page.evaluate(() => [...document.querySelectorAll('a')].some((a) => /Back to portal/.test(a.textContent))) }
      if (tier === 'free') R[key].axe = await axe(page)
      if (flag && tier === 'free') R[key].screenshot = await shot(page, 'lab-hub-on', '.portal-topbar')
      if (visible) {
        await page.focus('[data-ux-back-to-learn]')
        await page.keyboard.press('Enter')
        await page.waitForURL(/portal\.html#learn/)
        await page.waitForFunction(() => document.querySelectorAll('#studentStudyPlanList > *').length > 0, null, { timeout: 8000 }).catch(() => {})
        await page.waitForTimeout(800)
        const s = await state(page)
        R[key].afterBackToLearn = { url: page.url().replace(LOCAL, ''), activeSection: s.activeSection, paywall: s.unlockModalShown, flagStillOn: s.flagOn }
      }
      await page.context().close()
    }
  }

  // 8. Host gate: the same files served under the production hostname and a preview hostname.
  R.hostGate = {}
  for (const host of ['https://apexaviationtx.com', 'https://claude-aa-ux-004-quick-wins.apexadvantage.pages.dev', LOCAL]) {
    const page = await newPage(browser, { tier: 'free' })
    await openPortal(page, { flag: true, host })
    const s = await state(page)
    R.hostGate[new URL(host).hostname] = { flagOnWithParam: s.flagOn, upgradeCardShown: !!s.upgradeCard }
    await page.context().close()
  }

  await browser.close()
  results.blocked = [...new Set(results.blocked)]
  fs.writeFileSync(OUT, JSON.stringify(results, null, 2))
  console.log('done', Object.keys(R).length, 'scenarios; blocked hosts:', results.blocked.join(', '))
}
main().catch((e) => { console.error(e); process.exit(1) })
