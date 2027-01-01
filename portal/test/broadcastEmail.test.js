// APEX-MKT-005: the renderer shared by the composer preview and send-broadcast.
import { describe, it, expect } from 'vitest'
import {
  renderBroadcastEmail, sanitizeEmailHtml, plainTextToHtml, isValidReplyTo,
  MISSING_ADDRESS_NOTICE, PREVIEW_UNSUBSCRIBE_URL,
} from '../supabase/functions/_shared/broadcastEmail.ts'

const base = { subject: 'Founder note', message: '<p>Hello pilots</p>', isHtml: true, mailingAddress: '1 Test Way, Austin, TX 00000' }
const render = (over = {}) => renderBroadcastEmail({ ...base, ...over })
const count = (html, needle) => html.split(needle).length - 1

describe('canonical broadcast email', () => {
  it('wraps a fragment once in the branded shell with one logo and one heading', () => {
    const { subject, html } = render()
    expect(subject).toBe('Founder note')
    for (const once of ['<!DOCTYPE', '<body', 'apexwhite.png', '>APEX ADVANTAGE<', '<h1']) expect(count(html, once), once).toBe(1)
    expect(html).toContain('#0B1F3A')
    expect(html).toContain('<p>Hello pilots</p>')
  })

  it('does not duplicate wrappers, logo or heading when a whole document is pasted', () => {
    const message = '<!DOCTYPE html><html><head><title>x</title><style>p{color:red}</style></head><body><img src="https://apexaviationtx.com/apexwhite.png"><h2>Founder <b>note</b></h2><p>Hi</p></body></html>'
    const { html } = render({ message })
    expect(count(html, '<!DOCTYPE')).toBe(1)
    expect(count(html, '<body')).toBe(1)
    expect(count(html, 'apexwhite.png')).toBe(1)
    expect(html).not.toContain('<h1')
    expect(html).not.toContain('color:red')
  })

  it('follows the subject', () => {
    expect(render({ subject: 'One' }).html).toContain('>One</h1>')
    expect(render({ subject: 'Two <b>' }).html).toContain('>Two &lt;b&gt;</h1>')
  })

  it('carries the marketing footer: identification, address, unsubscribe, preferences', () => {
    const { html } = render({ unsubscribeUrl: 'https://apexaviationtx.com/unsubscribe.html?t=abc' })
    expect(html).toContain('This is a marketing email from Apex Aviation Training Group LLC')
    expect(html).toContain('1 Test Way, Austin, TX 00000')
    expect(html).toContain('href="https://apexaviationtx.com/unsubscribe.html?t=abc"')
    expect(html).toContain('email-preferences.html')
    expect(render({ mailingAddress: '' }).html).toContain(MISSING_ADDRESS_NOTICE)
    expect(render().html).toContain(`href="${PREVIEW_UNSUBSCRIBE_URL}"`)
  })

  it('makes a test differ only by the banner and subject prefix', () => {
    const live = render()
    const test = render({ test: true })
    expect(test.subject).toBe(`[TEST] ${live.subject}`)
    expect(test.html.replace(/<div style="background:#FEF3C7[^>]*>TEST EMAIL[^<]*<\/div>/, '')).toBe(live.html)
  })

  it('keeps plain text readable and escaped', () => {
    expect(plainTextToHtml('Hi <script>x</script>\nsecond line\n\nNew paragraph')).toBe(
      '<p style="margin:0 0 16px;">Hi &lt;script&gt;x&lt;/script&gt;<br>second line</p><p style="margin:0 0 16px;">New paragraph</p>',
    )
  })
})

describe('sanitizeEmailHtml', () => {
  it.each([
    '<script>alert(1)</script>',
    '<img src="https://x.test/a.png" onerror="alert(1)">',
    '<a href="javascript:alert(1)">x</a>',
    '<a href="&#106;avascript&colon;alert(1)">x</a>',
    '<a href="java\tscript:alert(1)">x</a>',
    '<iframe src="https://x.test"></iframe>',
    '<svg><a href="https://x.test" onload=alert(1)></a></svg>',
    '<form action="https://x.test"><input name="password"></form>',
    '<p style="background:url(javascript:alert(1))">x</p>',
    '<div title="a>b" onclick=alert(1)>x</div>',
    '<<script>script>alert(1)',
    '<img src=x onerror=alert(1)//',
  ])('neutralises %s', (dirty) => {
    const { html } = sanitizeEmailHtml(dirty)
    const doc = new DOMParser().parseFromString(html, 'text/html')
    expect(doc.querySelector('script, iframe, svg, form, input, object')).toBeNull()
    for (const el of doc.body.querySelectorAll('*')) {
      for (const a of el.attributes) {
        expect(a.name.startsWith('on'), `${a.name} in ${html}`).toBe(false)
        expect(a.value.replace(/\s/g, '')).not.toMatch(/^javascript:|url\(/i)
      }
    }
  })

  it('cannot break out of the email shell', () => {
    expect(sanitizeEmailHtml('</td></tr></table><p>after').html).toBe('<p>after</p>')
    expect(sanitizeEmailHtml('<table><tr><td>x').html).toBe('<table><tr><td>x</td></tr></table>')
  })

  it('keeps ordinary email markup, squares corners and reports what it removed', () => {
    const { html, removed } = sanitizeEmailHtml('<a href="https://x.test/?a=1&amp;b=2" style="background:#F4B400;border-radius:8px">Go</a><button>b</button>')
    expect(html).toBe('<a href="https://x.test/?a=1&amp;b=2" style="background:#F4B400">Go</a>b')
    expect(removed).toEqual(['button'])
  })
})

describe('isValidReplyTo', () => {
  it('accepts one address, with or without a name', () => {
    expect(isValidReplyTo('team@example.com')).toBe(true)
    expect(isValidReplyTo('Apex Team <team@example.com>')).toBe(true)
  })
  it.each(['', 'nope', 'a@b', 'a@example.com, b@example.com', 'a@example.com\r\nBcc: x@example.com'])('rejects %j', (v) => {
    expect(isValidReplyTo(v)).toBe(false)
  })
})
