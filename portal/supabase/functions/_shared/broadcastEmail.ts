// APEX-MKT-005: the one renderer for broadcast email. The composer preview (browser) and the
// send-broadcast Edge Function (Deno) both import this file, so what an admin previews is what is
// delivered. Keep it pure: no DOM, no Deno, no network, no environment reads.
import { EMAIL_COLORS as C } from './emailTemplate.ts'

export const SITE = 'https://apexaviationtx.com'
export const PREVIEW_UNSUBSCRIBE_URL = `${SITE}/unsubscribe.html`
export const MISSING_ADDRESS_NOTICE = '[Business mailing address not configured]'
const FONT = 'Arial,Helvetica,sans-serif'

const ALLOWED = new Set('a abbr b blockquote br caption center code col colgroup div em font h1 h2 h3 h4 h5 h6 hr i img li ol p pre s small span strong sub sup table tbody td tfoot th thead tr u ul'.split(' '))
const VOID = new Set(['br', 'col', 'hr', 'img'])
// Removed together with everything inside them.
const DROP = new Set('script style iframe object embed svg math noscript noembed noframes template head title textarea select option frameset xmp plaintext'.split(' '))
const GLOBAL_ATTRS = ['style', 'align', 'title', 'dir', 'lang']
const TABLE_ATTRS = ['width', 'height', 'cellpadding', 'cellspacing', 'border', 'bgcolor', 'valign', 'colspan', 'rowspan', 'role']
const TAG_ATTRS: Record<string, string[]> = {
  a: ['href', 'name'], img: ['src', 'alt', 'width', 'height', 'border'], font: ['color', 'face', 'size'],
  table: TABLE_ATTRS, tbody: TABLE_ATTRS, thead: TABLE_ATTRS, tfoot: TABLE_ATTRS, tr: TABLE_ATTRS, td: TABLE_ATTRS, th: TABLE_ATTRS,
}

export function escapeHtml(value: string): string {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function decodeEntities(value: string): string {
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", colon: ':', tab: '\t', newline: '\n', nbsp: '\u00a0' }
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);?/gi, (match, body: string) => {
    if (body[0] !== '#') return named[body.toLowerCase()] ?? match
    const code = body[1].toLowerCase() === 'x' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10)
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ''
  })
}

function cleanStyle(value: string): string {
  return value.split(';').map((d) => d.trim()).filter((d) =>
    d && !/expression|url\s*\(|@import|javascript:|behavior|-moz-binding|\\|\/\*|</i.test(d)
    && !/^border(-[a-z]+)*-radius\s*:/i.test(d), // brand rule: square corners
  ).join(';')
}

function cleanAttributes(tag: string, source: string): string {
  const allowed = [...GLOBAL_ATTRS, ...(TAG_ATTRS[tag] ?? [])]
  const seen = new Map<string, string>()
  const attr = /([^\s"'=<>`/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  for (const m of source.matchAll(attr)) {
    const name = m[1].toLowerCase()
    if (!allowed.includes(name) || seen.has(name)) continue
    let value = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '').trim()
    // Positive allow-list of schemes, so an obfuscated "javascript:" fails closed.
    if (name === 'href' && !/^(https?:\/\/|mailto:|tel:)/i.test(value)) continue
    if (name === 'src' && !/^https:\/\//i.test(value)) continue
    if (name === 'style') value = cleanStyle(value)
    seen.set(name, value)
  }
  if (tag === 'img') seen.set('style', [seen.get('style'), 'max-width:100%', 'height:auto'].filter(Boolean).join(';'))
  return [...seen].map(([name, value]) => ` ${name}="${escapeHtml(value)}"`).join('')
}

const TOKEN = /<!--[\s\S]*?(?:-->|$)|<[!?][^>]*>?|<(\/?)([a-zA-Z][^\s/>]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g
const textToken = (text: string) => text.replace(/</g, '&lt;').replace(/>/g, '&gt;')

// Rebuilds the markup from an allow-list: anything not recognised is dropped or shown as text, and every
// opened element is closed, so pasted HTML can neither run script nor break out of the email shell.
export function sanitizeEmailHtml(input: string): { html: string; removed: string[] } {
  const source = String(input ?? '')
  const removed = new Set<string>()
  const stack: string[] = []
  let out = ''
  let last = 0
  let skipping: string | null = null
  for (const m of source.matchAll(TOKEN)) {
    if (!skipping) out += textToken(source.slice(last, m.index))
    last = m.index! + m[0].length
    if (!m[2]) continue // comment or declaration
    const closing = m[1] === '/'
    const tag = m[2].toLowerCase()
    if (skipping) {
      if (closing && tag === skipping) skipping = null
      continue
    }
    if (DROP.has(tag)) {
      if (tag !== 'head' && tag !== 'title') removed.add(tag)
      if (!closing && !/\/\s*$/.test(m[3]) && tag !== 'embed') skipping = tag
      continue
    }
    if (!ALLOWED.has(tag)) {
      if (!['html', 'body', 'meta', 'link'].includes(tag)) removed.add(tag)
      continue
    }
    if (closing) {
      const at = stack.lastIndexOf(tag)
      if (at === -1) continue
      while (stack.length > at) out += `</${stack.pop()}>`
      continue
    }
    // The shell already carries the logo; a second copy pasted in the message is dropped.
    if (tag === 'img' && /apexwhite\.png|apex-logo/i.test(m[3])) continue
    out += `<${tag}${cleanAttributes(tag, m[3])}>`
    if (!VOID.has(tag)) stack.push(tag)
  }
  if (!skipping) out += textToken(source.slice(last))
  while (stack.length) out += `</${stack.pop()}>`
  return { html: out.trim(), removed: [...removed] }
}

export function plainTextToHtml(text: string): string {
  return String(text ?? '').replace(/\r\n?/g, '\n').trim().split(/\n{2,}/).filter(Boolean)
    .map((p) => `<p style="margin:0 0 16px;">${escapeHtml(p).replace(/\n/g, '<br>')}</p>`).join('')
}

const normalise = (s: string) => decodeEntities(s.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim().toLowerCase()

// True when the message already opens with the subject as its own heading.
function opensWithHeading(html: string, subject: string): boolean {
  const m = html.match(/^(?:\s*<(?:div|center|table|tbody|tr|td)[^>]*>)*\s*<(h[1-3])[^>]*>([\s\S]*?)<\/\1>/i)
  return !!m && normalise(m[2]) === normalise(escapeHtml(subject))
}

export interface BroadcastEmailInput {
  subject: string
  message: string
  isHtml?: boolean
  test?: boolean
  mailingAddress?: string
  unsubscribeUrl?: string
}

export function renderBroadcastEmail({ subject, message, isHtml = false, test = false, mailingAddress, unsubscribeUrl }: BroadcastEmailInput): { subject: string; html: string } {
  const title = String(subject ?? '').replace(/\s+/g, ' ').trim()
  const body = isHtml ? sanitizeEmailHtml(message).html : plainTextToHtml(message)
  const address = escapeHtml(mailingAddress?.trim() || MISSING_ADDRESS_NOTICE)
  const unsubscribe = escapeHtml(unsubscribeUrl || PREVIEW_UNSUBSCRIBE_URL)
  const small = (html: string) => `<p style="font-size:12px;line-height:1.6;color:${C.mutedText};margin:0 0 8px;text-align:center;font-family:${FONT};">${html}</p>`
  const link = (href: string, label: string) => `<a href="${href}" style="color:${C.mutedText};text-decoration:underline;">${label}</a>`
  const banner = test
    ? `<div style="background:#FEF3C7;border:1px solid #FDE68A;padding:10px 16px;margin-bottom:16px;font-size:12px;font-weight:700;color:#8A6B0E;">TEST EMAIL -- not sent to any real audience</div>`
    : ''
  const heading = opensWithHeading(body, title)
    ? ''
    : `<h1 style="color:${C.navy};margin:0 0 20px;font-size:22px;line-height:1.3;font-family:${FONT};">${escapeHtml(title)}</h1>`

  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title>
<style>.apex-body table{max-width:100%!important}.apex-body img{max-width:100%!important;height:auto!important}</style></head>
<body style="margin:0;padding:0;background:${C.softGray};font-family:${FONT};color:${C.bodyText};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.softGray};"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${C.white};text-align:left;">
<tr><td align="center" style="background:${C.navy};padding:28px 16px;">
<img src="${SITE}/apexwhite.png" alt="Apex Aviation" width="160" style="display:block;margin:0 auto 10px;height:auto;max-width:160px;">
<div style="font-size:14px;font-weight:700;letter-spacing:2px;color:${C.white};font-family:${FONT};">APEX ADVANTAGE</div>
</td></tr>
<tr><td class="apex-body" style="padding:32px 24px 24px;font-size:15px;line-height:1.7;color:${C.bodyText};font-family:${FONT};word-break:break-word;">
${banner}${heading}
${body}
</td></tr>
<tr><td style="padding:24px 24px 28px;border-top:1px solid ${C.softGray};">
${small('This is a marketing email from Apex Aviation Training Group LLC, sent because you have an Apex Advantage account.')}
${small(address)}
${small(`(512) 273-7510 &middot; ${link(SITE, 'apexaviationtx.com')}`)}
${small(`${link(unsubscribe, 'Unsubscribe')} &middot; ${link(`${SITE}/email-preferences.html`, 'Manage email preferences')}`)}
</td></tr>
</table>
</td></tr></table>
</body></html>`
  return { subject: test ? `[TEST] ${title}` : title, html }
}

// A single plain address, or "Name <address>". Rejects anything that could add headers or recipients.
export function isValidReplyTo(value: string): boolean {
  const v = String(value ?? '').trim()
  const address = '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\\.[A-Za-z0-9-]+)+'
  return new RegExp(`^(${address}|[^<>,;"\\r\\n@]{1,80} <${address}>)$`).test(v)
}
