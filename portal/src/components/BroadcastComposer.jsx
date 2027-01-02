import { useEffect, useMemo, useRef, useState } from 'react'
import { renderBroadcastEmail, sanitizeEmailHtml } from '../../supabase/functions/_shared/broadcastEmail.ts'
import { emailButton } from '../../supabase/functions/_shared/emailTemplate.ts'

const WIDTHS = { desktop: 600, mobile: 375 } // desktop = 560px email plus its gray surround

// The sandbox is empty on purpose: no scripts, no same-origin access. The frame is scaled down when the
// column is narrower than the chosen width, so nothing is cut off.
function PreviewFrame({ html, width, height, title }) {
  const box = useRef(null)
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(([entry]) => setScale(Math.min(1, entry.contentRect.width / width)))
    observer.observe(el)
    return () => observer.disconnect()
  }, [width])
  return (
    <div ref={box} className="bc-frame" style={{ height: height * scale }}>
      <div style={{ width: width * scale, height: height * scale, margin: '0 auto', overflow: 'hidden' }}>
        <iframe title={title} srcDoc={html} sandbox="" style={{ width, height, border: 0, background: '#fff', transform: `scale(${scale})`, transformOrigin: 'top left' }} />
      </div>
    </div>
  )
}

function ViewToggle({ view, setView }) {
  return (
    <div className="bc-toggle" role="group" aria-label="Preview size">
      {['desktop', 'mobile'].map(v => (
        <button key={v} type="button" className={`tab-btn${view === v ? ' tab-btn--active' : ''}`} aria-pressed={view === v} onClick={() => setView(v)}>
          {v === 'desktop' ? 'Desktop' : 'Mobile'}
        </button>
      ))}
    </div>
  )
}

export default function BroadcastComposer({
  subject, setSubject, message, setMessage, isHtml, setIsHtml,
  config, configError, testEmail, onSendTest, testSending, testResult,
}) {
  const [view, setView] = useState(() => (window.innerWidth < 700 ? 'mobile' : 'desktop'))
  const [expanded, setExpanded] = useState(false)
  const [copied, setCopied] = useState('')

  const email = useMemo(
    () => renderBroadcastEmail({ subject, message, isHtml, mailingAddress: config?.mailingAddress }),
    [subject, message, isHtml, config],
  )
  const removed = useMemo(() => (isHtml ? sanitizeEmailHtml(message).removed : []), [message, isHtml])
  const looksLikeHtml = !isHtml && /<\/?(p|div|a|br|h[1-6]|table|ul|ol|li|strong|em)\b[^>]*>/i.test(message)

  useEffect(() => {
    if (!expanded) return undefined
    const close = (e) => { if (e.key === 'Escape') setExpanded(false) }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [expanded])

  useEffect(() => { setCopied('') }, [email.html])

  async function copyHtml() {
    try {
      await navigator.clipboard.writeText(email.html)
      setCopied('Email HTML copied.')
    } catch {
      setCopied('Could not copy. Your browser blocked clipboard access.')
    }
  }

  return (
    <div className="bc">
      <div className="bc-compose">
        <div className="form-group">
          <label htmlFor="bc-subject">Subject</label>
          <input id="bc-subject" type="text" value={subject} onChange={e => setSubject(e.target.value)} required placeholder="e.g. New feature in your portal" />
        </div>

        <div className="bc-toggle" role="group" aria-label="Message format">
          <button type="button" className={`tab-btn${isHtml ? '' : ' tab-btn--active'}`} aria-pressed={!isHtml} onClick={() => setIsHtml(false)}>Plain text</button>
          <button type="button" className={`tab-btn${isHtml ? ' tab-btn--active' : ''}`} aria-pressed={isHtml} onClick={() => setIsHtml(true)}>HTML</button>
        </div>

        <div className="form-group">
          <label htmlFor="bc-message">{isHtml ? 'Message (HTML fragment)' : 'Message'}</label>
          <textarea
            id="bc-message" value={message} onChange={e => setMessage(e.target.value)} rows={14} required
            placeholder={isHtml ? '<p>Write your HTML…</p>' : 'Write your message. A blank line starts a new paragraph.'}
            style={isHtml ? { fontFamily: 'monospace', fontSize: 13 } : undefined}
          />
        </div>

        {isHtml && (
          <button type="button" className="btn-link" onClick={() => setMessage(`${message}${message ? '\n' : ''}${emailButton('Button label', 'https://apexaviationtx.com')}`)}>
            + Insert gold button
          </button>
        )}
        {looksLikeHtml && <p className="bc-note bc-note--warn">This looks like HTML. In plain-text mode the tags are shown as text; switch to HTML to format it.</p>}
        {removed.length > 0 && <p className="bc-note bc-note--warn">Removed for safety or email support: {removed.join(', ')}.</p>}
        {message.trim() && !subject.trim() && <p className="bc-note bc-note--warn">Add a subject before sending.</p>}

        <dl className="bc-meta">
          <dt>From</dt><dd>{config?.from ?? '—'}</dd>
          <dt>Reply-To</dt><dd>{!config ? '—' : config.replyTo || 'Not configured: replies go to the sender address above'}</dd>
          <dt>Mailing address</dt><dd>{!config ? '—' : config.mailingAddress || 'Not configured'}</dd>
        </dl>
        {configError && <div className="form-error">{configError}</div>}
        {config && !config.ready && <div className="form-error">Sending is off until these are set: {config.missing.join(', ')}.</div>}

        <div className="bc-actions">
          <button type="button" className="btn-secondary" disabled={testSending || !config || !subject.trim() || !message.trim()} onClick={onSendTest}>
            {testSending ? 'Sending Test…' : 'Send Test Email'}
          </button>
          <span className="bc-note">Goes only to {testEmail || 'your own address'}.</span>
        </div>
        {testResult && <p className="bc-note" role="status">{testResult}</p>}
      </div>

      <div className="bc-preview">
        <div className="bc-actions">
          <strong>Preview</strong>
          <ViewToggle view={view} setView={setView} />
          <button type="button" className="btn-link" onClick={() => setExpanded(true)}>Full preview</button>
          <button type="button" className="btn-link" onClick={copyHtml} disabled={!message.trim()}>Copy HTML</button>
        </div>
        {copied && <p className="bc-note" role="status">{copied}</p>}
        <PreviewFrame title="Email preview" html={email.html} width={WIDTHS[view]} height={720} />
        <p className="bc-note">Each recipient gets their own unsubscribe link.</p>
      </div>

      {expanded && (
        <div className="modal-overlay" onClick={() => setExpanded(false)}>
          <div className="modal bc-modal" role="dialog" aria-modal="true" aria-label="Full email preview" onClick={e => e.stopPropagation()}>
            <div className="bc-actions">
              <strong>{email.subject || 'No subject'}</strong>
              <ViewToggle view={view} setView={setView} />
              <button type="button" className="btn-secondary" autoFocus onClick={() => setExpanded(false)}>Close</button>
            </div>
            <PreviewFrame title="Full email preview" html={email.html} width={WIDTHS[view]} height={Math.max(480, window.innerHeight - 180)} />
          </div>
        </div>
      )}
    </div>
  )
}
