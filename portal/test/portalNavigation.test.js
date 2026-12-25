// APEX-ADV-DASH-002-R5 -- portal sidebar navigation, access-state mapping
// and responsive guards. Runs against the real site/portal.html markup,
// the real site/portal.css, and functions extracted from the real
// site/portal-stable.js (same technique as studentCommandCenter.test.js).
import { describe, it, expect, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import CC from '../../site/portal-command-center.js'

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../site')
const read = (name) => readFileSync(path.join(SITE, name), 'utf8').replace(/\r\n/g, '\n')
const js = read('portal-stable.js')
const html = read('portal.html')
const css = read('portal.css')

function extractFunction(source, signature) {
  const start = source.indexOf(signature)
  if (start === -1) throw new Error(`${signature} not found`)
  const open = source.indexOf('{', start)
  let depth = 0
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++
    else if (source[i] === '}') { depth--; if (depth === 0) return source.slice(start, i + 1) }
  }
  throw new Error(`unbalanced braces for ${signature}`)
}

function navHtml() {
  const start = html.indexOf('<nav class="portal-nav"')
  return html.slice(start, html.indexOf('</nav>', start) + 6)
}
const sectionIds = [...html.matchAll(/<section class="portal-section[^"]*" id="section-([\w-]+)"/g)].map((m) => m[1])

// Every destination the sidebar offered before R5 (data-section values plus
// the Systems Lab link). None may be lost.
const PRE_R5_DESTINATIONS = [
  'dashboard', 'ground-school', 'checkride-prep', 'guided-notes', 'ask-andrew', 'dpe-library', 'ai-dpe-practice',
  'scenarios', 'checkride-binder', 'mock-oral', 'private-instruction', 'study-packs', 'progress', 'missions',
  'pilot-journey', 'free-resources', 'vault', 'success-wall', 'account', 'admin'
]

describe('navigation destination audit', () => {
  beforeEach(() => { document.body.innerHTML = navHtml() })

  it('every data-section destination maps to a real portal section (no broken links)', () => {
    const targets = [...document.querySelectorAll('[data-section]')].map((el) => el.dataset.section)
    expect(targets.length).toBeGreaterThan(15)
    for (const t of targets) expect(sectionIds, `section-${t}`).toContain(t)
  })

  it('keeps every pre-R5 destination reachable, plus the Systems Lab link', () => {
    const targets = new Set([...document.querySelectorAll('[data-section]')].map((el) => el.dataset.section))
    for (const d of PRE_R5_DESTINATIONS) expect(targets.has(d), d).toBe(true)
    expect(document.querySelector('a[href="/systems-lab/"]')).not.toBeNull()
  })

  it('Daily Training Plan anchors to an existing dashboard element', () => {
    const a = document.querySelector('[data-nav-anchor]')
    expect(a.textContent).toContain('Daily Training Plan')
    expect(html).toContain(`id="${a.dataset.navAnchor}"`)
  })

  it('uses the approved workflow labels and groups', () => {
    const groups = [...document.querySelectorAll('.portal-nav__group-toggle')].map((b) => b.textContent.trim())
    expect(groups).toEqual(['My Training', 'Study & Practice', 'Support'])
    const labels = [...document.querySelectorAll('.portal-nav__label')].map((l) => l.textContent.trim())
    for (const l of ['Dashboard', 'Daily Training Plan', 'My Progress', 'ACS Lessons', 'DPE Question Bank', 'Systems Lab',
      'More Training Tools', 'Book Instruction', 'Help & Resources', 'Account & Settings']) expect(labels).toContain(l)
  })

  it('secondary features live inside the collapsed More Training Tools group', () => {
    const more = document.getElementById('navgroup-more')
    const inside = [...more.querySelectorAll('[data-section]')].map((el) => el.dataset.section)
    for (const s of ['scenarios', 'checkride-binder', 'missions', 'pilot-journey', 'study-packs', 'ai-dpe-practice']) expect(inside).toContain(s)
    expect(more.hidden).toBe(true)
    expect(document.getElementById('moreToolsToggle').getAttribute('aria-expanded')).toBe('false')
  })

  it('Ask Andrew stays admin-preview only: hidden by default, labelled preview, inside the secondary group', () => {
    const ask = document.getElementById('askAndrewNavItem')
    expect(ask.hidden).toBe(true)
    expect(ask.textContent).toMatch(/admin preview/i)
    expect(document.getElementById('navgroup-more').contains(ask)).toBe(true)
    expect(js).toContain("id === 'ask-andrew' && member && member.role !== 'admin'")
  })

  it('conditional items keep their ids and hidden-by-default behaviour', () => {
    for (const id of ['groundSchoolNavItem', 'guidedNotesNavItem', 'askAndrewNavItem', 'adminNavItem']) {
      expect(document.getElementById(id).hidden, id).toBe(true)
    }
  })

  it('gated destinations are still enforced by showSection() and unchanged', () => {
    expect(js).toContain("var GATED_SECTIONS = ['checkride-prep', 'dpe-library', 'ai-dpe-practice', 'scenarios', 'progress', 'vault', 'missions', 'pilot-journey', 'checkride-binder'];")
    const gatedInNav = [...document.querySelectorAll('[data-gated="true"]')].map((el) => el.dataset.section).sort()
    expect(gatedInNav).toEqual(['ai-dpe-practice', 'checkride-binder', 'checkride-prep', 'dpe-library', 'missions', 'pilot-journey', 'progress', 'scenarios', 'vault'])
  })
})

describe('navigation accessibility state', () => {
  beforeEach(() => { document.body.innerHTML = navHtml() })

  it('nav is a labelled landmark and ids are unique', () => {
    expect(document.querySelector('nav').getAttribute('aria-label')).toBeTruthy()
    const ids = [...document.querySelectorAll('[id]')].map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('every disclosure button exposes aria-expanded and controls an existing region', () => {
    const toggles = document.querySelectorAll('.portal-nav__group-toggle, .portal-nav__item--more')
    expect(toggles.length).toBe(4)
    toggles.forEach((t) => {
      expect(['true', 'false']).toContain(t.getAttribute('aria-expanded'))
      const body = document.getElementById(t.getAttribute('aria-controls'))
      expect(body).not.toBeNull()
      expect(body.hidden).toBe(t.getAttribute('aria-expanded') === 'false')
      expect(t.tagName).toBe('BUTTON')
    })
  })

  it('the dashboard item starts as the current page; all nav controls are real buttons/links', () => {
    expect(document.querySelector('[data-section="dashboard"]').getAttribute('aria-current')).toBe('page')
    document.querySelectorAll('.portal-nav__item').forEach((el) => expect(['BUTTON', 'A']).toContain(el.tagName))
  })

  it('gated items carry screen-reader availability text, decorative icons are aria-hidden', () => {
    document.querySelectorAll('[data-gated="true"]').forEach((el) => expect(el.querySelector('[data-lock-note]'), el.dataset.section).not.toBeNull())
    document.querySelectorAll('[data-lock-icon]').forEach((i) => expect(i.getAttribute('aria-hidden')).toBe('true'))
  })

  it('lock icons are reduced to the three primary gated items; secondary items show none', () => {
    const withIcon = [...document.querySelectorAll('[data-lock-icon]')].map((i) => i.closest('[data-section]').dataset.section).sort()
    expect(withIcon).toEqual(['checkride-prep', 'dpe-library', 'progress'])
    expect(document.getElementById('navgroup-more').querySelector('[data-lock-icon]')).toBeNull()
  })

  it('the drawer toggle declares its controlled region and state', () => {
    const toggle = html.match(/<button[^>]*id="portalSidebarToggle"[^>]*>/)[0]
    expect(toggle).toContain('aria-controls="portalSidebar"')
    expect(toggle).toContain('aria-expanded="false"')
    expect(toggle).toContain('aria-label=')
  })

  it('setNavGroupOpen() and revealActiveNavItem() keep aria-expanded and hidden in sync (real code)', () => {
    const src = `${extractFunction(js, 'function setNavGroupOpen(')}; ${extractFunction(js, 'function revealActiveNavItem(')}; return { setNavGroupOpen, revealActiveNavItem };`
    // eslint-disable-next-line no-new-func
    const { setNavGroupOpen, revealActiveNavItem } = new Function(src)()
    const toggle = document.getElementById('moreToolsToggle')
    const body = document.getElementById('navgroup-more')
    setNavGroupOpen(toggle, true)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(body.hidden).toBe(false)
    setNavGroupOpen(toggle, false)
    expect(body.hidden).toBe(true)

    // Active page inside the collapsed group forces it open.
    document.querySelector('[data-section="dashboard"]').classList.remove('active')
    document.querySelector('[data-section="missions"]').classList.add('active')
    revealActiveNavItem()
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(body.hidden).toBe(false)
    expect(document.getElementById('navgroup-practice').hidden).toBe(false)
  })

  it('drawer closes on Escape, restores focus, and is inert while closed on narrow screens', () => {
    expect(js).toContain("e.key === 'Escape' && sidebar.classList.contains('open')")
    expect(js).toContain("sidebar.setAttribute('inert', '')")
    expect(js).toContain('sidebarToggleBtn.focus()')
    expect(js).toContain("b.setAttribute('aria-current', 'page')")
  })
})

describe('access-state mapping (ACS Mastery / Checkride Readiness)', () => {
  const snap = { overall_score: 70, evidence_level: 'high', assessable_task_count: 10, strong_task_count: 5, evidenced_task_count: 8, total_attempts: 30 }

  it('a legitimately locked student (access verified) is Locked, never Unavailable', () => {
    const input = { unlocked: false, accessKnown: true, snapshotStatus: 'idle', snapshot: null }
    expect(CC.acsMasteryState(input).state).toBe('locked')
    expect(CC.readinessState(input).state).toBe('locked')
  })

  it('Unavailable + access-verification message only when the server access check itself failed', () => {
    const input = { unlocked: false, accessKnown: false, snapshotStatus: 'idle', snapshot: null }
    for (const s of [CC.acsMasteryState(input), CC.readinessState(input)]) {
      expect(s.state).toBe('unavailable')
      expect(s.detail).toMatch(/verify your access/i)
    }
  })

  it('an unlocked, verified student with a snapshot gets real metrics (standalone Checkride Prep owner path)', () => {
    const input = { unlocked: true, accessKnown: true, snapshotStatus: 'ready', snapshot: snap }
    expect(CC.acsMasteryState(input).state).toBe('in_progress')
    expect(CC.acsMasteryState(input).pct).toBe(50)
    expect(CC.readinessState(input).state).toBe('estimate')
  })

  it('unlocked + snapshot failure is Unavailable with a snapshot message, not an access message; loading is distinct', () => {
    const failed = { unlocked: true, accessKnown: true, snapshotStatus: 'unavailable', snapshot: null }
    expect(CC.readinessState(failed).state).toBe('unavailable')
    expect(CC.readinessState(failed).detail).not.toMatch(/verify your access/i)
    expect(CC.readinessState({ unlocked: true, accessKnown: true, snapshotStatus: 'loading', snapshot: null }).state).toBe('loading')
  })

  it('unknown access never unlocks, even if a stale unlocked flag is passed with a snapshot', () => {
    const t = CC.trainingTools({ unlocked: false, accessKnown: false, snapshotStatus: 'ready', snapshot: snap, tasks: [] })
    expect(t.find((x) => x.id === 'dpe-question-bank').target.type).toBe('none')
    expect(t.find((x) => x.id === 'acs-mastery').status).toBe('unavailable')
  })

  it('the client loader retries once, still treats failure as no access, and never invents access', () => {
    const once = extractFunction(js, 'function loadServerAccess()')
    expect(once).toContain('member.serverAccessKnown = false')
    expect(once).toMatch(/catch\(function \(error\) \{[\s\S]*checkridePrepUnlocked = false[\s\S]*return false;/)
    const wrapper = extractFunction(js, 'function loadServerAccessWithRetry(')
    expect(wrapper).toContain('loadServerAccess')
    expect(wrapper).toContain('ACCESS_RETRY_DELAY_MS')
    expect(wrapper.match(/loadServerAccess\b/g).length).toBe(2)
  })

  it('the Unavailable cards offer a retry that only reloads (grants nothing)', () => {
    expect(js).toContain("var retryAction = { key: 'retry', label: 'Try again' };")
    expect(js).toContain("if (action === 'retry') { e.preventDefault(); window.location.reload(); return; }")
  })

  it('server-side access function and entitlement flags are untouched by this change', () => {
    expect(js).toContain("member.checkridePrepUnlocked = access.checkridePrep.unlocked === true;")
    expect(js).toContain('member.serverAccessKnown = access.serverAccessKnown === true;')
  })
})

describe('Today\'s Flight Plan task separation', () => {
  it('available tasks render first; locked ones sit in a labelled optional group; indices are preserved', () => {
    const src = extractFunction(js, 'function renderMyTraining(')
    expect(src).toContain('availableRows')
    expect(src).toContain('lockedRows')
    expect(src).toContain('Optional · included with Checkride Prep')
    expect(src).toContain('data-plan-idx=')
  })
})

describe('responsive + motion behaviour (CSS)', () => {
  it('Training Tools is a 3+2 grid on desktop and single column on mobile', () => {
    expect(css).toMatch(/@media \(min-width: 1100px\) \{[^}]*\.cc-tools \{ grid-template-columns: repeat\(6, minmax\(0, 1fr\)\)/)
    expect(css).toContain('.cc-tool { grid-column: span 2; }')
    expect(css).toContain('.cc-tool:nth-child(n+4) { grid-column: span 3; }')
    expect(css).toMatch(/@media \(max-width: 640px\) \{[\s\S]*\.cc-tools \{ grid-template-columns: 1fr; \}/)
  })

  it('the sidebar becomes an off-canvas drawer at 900px', () => {
    expect(css).toMatch(/@media \(max-width: 900px\) \{[\s\S]*\.portal-sidebar \{\s*transform: translateX\(-100%\)/)
    expect(css).toContain('.portal-sidebar.open { transform: translateX(0); }')
  })

  it('has visible focus styles and reduced-motion support for nav and cards', () => {
    expect(css).toContain('.portal-nav__item:focus-visible')
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.portal-sidebar, \.portal-nav__item, \.portal-nav__chevron \{ transition: none; \}/)
  })

  it('introduces no gradients or new fonts in the R5 block', () => {
    const r5 = css.slice(css.indexOf('APEX-ADV-DASH-002-R5'))
    expect(r5).not.toMatch(/gradient|backdrop-filter|font-family:\s*[^v\s]/)
  })
})
