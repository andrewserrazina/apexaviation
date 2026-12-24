// Small shared pieces for the ACS pages.
import { Link, NavLink, useLocation } from 'react-router-dom'
import Layout from '../Layout'
import LoadingState from '../ui/LoadingState'
import EmptyState from '../ui/EmptyState'
import StatusBadge from '../ui/StatusBadge'
import { useAuth } from '../../context/AuthContext'
import { useAcs } from './AcsWorkspace'
import { MASTERY_LABELS } from '../../lib/acs/mastery'
import './acs.css'

export const elementPath = (programKey, code) => `/acs/${programKey}/element/${encodeURIComponent(code)}`

const TYPE_CLASS = { K: 'acs-type--k', R: 'acs-type--r', S: 'acs-type--s' }
const TYPE_NAME = { K: 'Knowledge', R: 'Risk management', S: 'Skill' }
export function TypeBadge({ type }) {
  return <span className={`acs-type ${TYPE_CLASS[type] ?? ''}`} title={TYPE_NAME[type]}>
    <span aria-hidden="true">{type}</span><span className="sr-only">{TYPE_NAME[type]}</span>
  </span>
}

const MASTERY_TONE = {
  needs_review: 'danger',
  practicing: 'warning',
  studying: 'info',
  knowledge_demonstrated: 'success',
  instructor_assessment_required: 'warning',
  instructor_assessed_proficient: 'success',
}
export function MasteryBadge({ status }) {
  if (!status) return null
  return <StatusBadge tone={MASTERY_TONE[status] ?? 'neutral'}>{MASTERY_LABELS[status]}</StatusBadge>
}

const CONTENT_TONE = { approved: 'success', in_review: 'info', changes_requested: 'danger', draft: 'warning' }
const CONTENT_LABEL = { approved: 'Instructor approved', in_review: 'In instructor review', changes_requested: 'Changes requested', draft: 'Draft — not instructor reviewed' }
/** Only shown in admin preview; students only ever receive approved content. */
export function ContentStatus({ status }) {
  if (!status || status === 'approved') return null
  return <StatusBadge tone={CONTENT_TONE[status] ?? 'neutral'}>{CONTENT_LABEL[status] ?? status}</StatusBadge>
}

export function CodeLink({ programKey, code, from }) {
  const qs = from ? `?${new URLSearchParams(from)}` : ''
  return <Link className="acs-code" to={`${elementPath(programKey, code)}${qs}`}>{code}</Link>
}

function SubNav({ programKey }) {
  const { profile } = useAuth()
  const links = [
    ['', 'Explorer'],
    ['practice', 'Practice'],
    ['deficiencies', 'Knowledge test codes'],
    ['progress', 'Progress'],
    ...(profile?.role === 'admin' ? [['coverage', 'Coverage']] : []),
  ]
  return (
    <nav className="acs-subnav" aria-label="ACS sections">
      {links.map(([to, label]) => (
        <NavLink key={to} end to={`/acs/${programKey}${to ? `/${to}` : ''}`} className={({ isActive }) => `acs-subnav__link${isActive ? ' is-active' : ''}`}>{label}</NavLink>
      ))}
    </nav>
  )
}

const MODE_NOTES = {
  preview: 'Admin preview. Includes draft content that has not been instructor reviewed. Students receive approved content only.',
  sample: 'Free ACS Explorer: the official standards with a sample of practice questions. Full practice, model answers and progress tracking come with Checkride Prep.',
  unavailable: 'Practice content is not available for this program on this account. The official standards are shown in full.',
}

/** Page frame: heading, section nav, mode notices, and loading/error states. */
export function AcsShell({ title, eyebrow, children }) {
  const acs = useAcs()
  const location = useLocation()
  if (acs.status === 'unknown_program') {
    return <Layout><EmptyState title="Program not found" description="This certificate or rating is not available in the ACS Explorer yet." action={<Link className="btn-secondary" to="/acs">Choose a program</Link>} /></Layout>
  }
  if (acs.status === 'loading') return <Layout><LoadingState label="Loading the ACS…" /></Layout>
  if (acs.status === 'error') {
    return (
      <Layout>
        <div className="form-error" role="alert">{acs.error}</div>
        <button className="btn-secondary" onClick={acs.reload}>Try again</button>
      </Layout>
    )
  }
  const { model, contentMode, records } = acs
  return (
    <Layout>
      <div className="acs-page" key={location.pathname}>
        <header className="acs-header">
          <p className="acs-eyebrow">{eyebrow ?? `${model.program.label} · ${model.publication.id}`}</p>
          <h2 className="page-title">{title}</h2>
        </header>
        <SubNav programKey={acs.programKey} />
        {MODE_NOTES[contentMode] && <p className={`acs-notice acs-notice--${contentMode}`}>{MODE_NOTES[contentMode]}</p>}
        {!records.available && contentMode !== 'sample' && contentMode !== 'unavailable' && (
          <p className="acs-notice">Progress tracking is not available yet: database migration V196 has not been applied. Practice works, but attempts are kept only until you leave this page.</p>
        )}
        {records.error && <p className="acs-notice" role="alert">Your saved progress could not be loaded: {records.error}</p>}
        {children}
      </div>
    </Layout>
  )
}

export function Section({ id, title, note, children }) {
  return (
    <section className="acs-section" aria-labelledby={`${id}-title`}>
      <h3 className="acs-section__title" id={`${id}-title`}>{title}</h3>
      {note && <p className="acs-section__note">{note}</p>}
      {children}
    </section>
  )
}
