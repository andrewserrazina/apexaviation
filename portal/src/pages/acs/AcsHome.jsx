// Program (certificate/rating) selection for the ACS Explorer.
import { Link } from 'react-router-dom'
import Layout from '../../components/Layout'
import { PROGRAMS, PUBLICATIONS } from '../../lib/acs/publications'
import '../../components/acs/acs.css'

const INTEGRATION = {
  integrated: 'Official standards, practice, progress',
  content_draft: 'Official standards; practice content in draft',
  planned: 'Planned',
}

export default function AcsHome() {
  return (
    <Layout>
      <div className="acs-page">
        <header className="acs-header">
          <p className="acs-eyebrow">Apex Checkride Success System</p>
          <h2 className="page-title">ACS Explorer</h2>
          <p className="page-sub">Every element of the FAA Airman Certification Standards, with Apex instruction and practice linked to it.</p>
        </header>
        <div className="acs-two-col">
          {PROGRAMS.map((p) => {
            const pub = PUBLICATIONS[p.publication]
            const open = p.integration !== 'planned' && pub?.dataFile
            return (
              <section key={p.key} className="acs-section" aria-labelledby={`program-${p.key}`}>
                <h3 className="acs-section__title" id={`program-${p.key}`}>{p.label}</h3>
                <p className="acs-section__note">{pub ? `${pub.id} · ${pub.title}` : 'Governing publication not yet confirmed'}</p>
                <p style={{ fontSize: 13, marginBottom: 12 }}>{INTEGRATION[p.integration]}</p>
                {open
                  ? <Link className="btn-primary-sm" to={`/acs/${p.key}`}>Open {p.shortLabel}</Link>
                  : <span className="badge">Not yet available</span>}
              </section>
            )
          })}
        </div>
      </div>
    </Layout>
  )
}
