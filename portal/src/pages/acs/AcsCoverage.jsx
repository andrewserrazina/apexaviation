// Admin-only content coverage dashboard. Uses the admin preview content
// (all non-retired versions with their review status) and, for Private
// Pilot, the legacy dpe_questions task-level mappings. Mapping coverage is
// a count, never a technical approval.
import { useEffect, useMemo, useState } from 'react'
import { AcsShell, CodeLink } from '../../components/acs/AcsParts'
import { useAcs } from '../../components/acs/AcsWorkspace'
import Table from '../../components/ui/Table'
import StatsRow from '../../components/ui/StatsRow'
import ReviewDesk from '../../components/acs/ReviewDesk'
import { coverageReport } from '../../lib/acs/coverage'
import { supabase } from '../../lib/supabase'

export default function AcsCoverage() {
  const acs = useAcs()
  return <AcsShell title="Content coverage (admin)">{acs.status === 'ready' && <CoverageBody />}</AcsShell>
}

function useLegacyBank(programKey) {
  const [state, setState] = useState({ loading: true })
  useEffect(() => {
    if (programKey !== 'private_airplane') { setState({ loading: false, skipped: true }); return undefined }
    let current = true
    Promise.all([
      supabase.from('dpe_questions').select('id', { count: 'exact', head: true }).eq('exam_type', 'private_pilot'),
      supabase.from('content_acs_mappings').select('content_id').eq('content_type', 'dpe_question'),
    ]).then(([q, m]) => {
      if (!current) return
      if (q.error || m.error) return setState({ loading: false, error: (q.error || m.error).message })
      setState({ loading: false, total: q.count ?? 0, taskMapped: new Set((m.data ?? []).map((r) => r.content_id)).size })
    })
    return () => { current = false }
  }, [programKey])
  return state
}

const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '—')

function CoverageBody() {
  const { model, index, resources, ledger, programKey, contentMode } = useAcs()
  const blocked = useMemo(() => Object.fromEntries((ledger?.blocked ?? []).map((b) => [b.code, b.reason])), [ledger])
  const report = useMemo(() => coverageReport(model, index, { registry: resources, blocked }), [model, index, resources, blocked])
  const legacy = useLegacyBank(programKey)
  const legacyRevised = new Set(report.legacyCrosswalk.map((c) => c.legacyId)).size

  return (
    <>
      {contentMode !== 'preview' && <p className="acs-notice">Coverage needs the admin preview, which includes unreviewed content.</p>}
      <StatsRow stats={[
        { label: 'Content items', value: report.totals.items },
        { label: 'Practice items', value: report.totals.practiceItems },
        { label: 'K elements with practice', value: `${report.byType.K.withPractice}/${report.byType.K.elements}` },
        { label: 'R elements with practice', value: `${report.byType.R.withPractice}/${report.byType.R.elements}` },
        { label: 'S elements with practice', value: `${report.byType.S.withPractice}/${report.byType.S.elements}`, sub: 'Skills are mostly flight-assessed' },
      ]} />

      <ReviewDesk programKey={programKey} areas={model.areas} />

      <section className="acs-section" aria-labelledby="cov-status">
        <h3 className="acs-section__title" id="cov-status">Review status by collection</h3>
        <Table className="acs-table">
          <thead><tr><th>Collection</th><th>Draft</th><th>In review</th><th>Changes requested</th><th>Approved (published to entitled students)</th></tr></thead>
          <tbody>
            {Object.entries(report.statusByCollection).map(([c, s]) => (
              <tr key={c}><td>{c}</td><td>{s.draft}</td><td>{s.in_review}</td><td>{s.changes_requested}</td><td>{s.approved}</td></tr>
            ))}
          </tbody>
        </Table>
        <p className="acs-section__note" style={{ marginTop: 8 }}>A product only reaches students when its checkride_products row is released; every product is currently unreleased.</p>
      </section>

      <section className="acs-section" aria-labelledby="cov-area">
        <h3 className="acs-section__title" id="cov-area">Coverage by Area and Task (elements with at least one practice item)</h3>
        <Table className="acs-table">
          <thead><tr><th>Task</th><th>Title</th><th>Knowledge</th><th>Risk</th><th>Skill</th></tr></thead>
          <tbody>
            {report.byArea.flatMap((a) => a.tasks.map((t) => (
              <tr key={t.taskCode}>
                <td className="acs-code">{t.taskCode}</td><td>{t.title}</td>
                {['K', 'R', 'S'].map((k) => <td key={k}>{t[k].elements ? `${t[k].withPractice}/${t[k].elements}` : ''}</td>)}
              </tr>
            )))}
          </tbody>
        </Table>
      </section>

      <div className="acs-two-col">
        <section className="acs-section" aria-labelledby="cov-gaps">
          <h3 className="acs-section__title" id="cov-gaps">K/R elements without practice ({report.withoutPractice.length})</h3>
          <ul>{report.withoutPractice.slice(0, 80).map((c) => <li key={c}><CodeLink programKey={programKey} code={c} /></li>)}</ul>
        </section>
        <section className="acs-section" aria-labelledby="cov-div">
          <h3 className="acs-section__title" id="cov-div">Low content diversity ({report.lowDiversity.length})</h3>
          <p className="acs-section__note">Fewer than two items, or only one kind of item.</p>
          <ul>{report.lowDiversity.slice(0, 80).map((r) => <li key={r.code}><CodeLink programKey={programKey} code={r.code} /> {r.practice} · {r.collections.join(', ')}</li>)}</ul>
        </section>
      </div>

      {(report.excluded.length > 0 || (ledger?.ambiguous?.length ?? 0) > 0) && (
        <div className="acs-two-col">
          <section className="acs-section" aria-labelledby="cov-excluded">
            <h3 className="acs-section__title" id="cov-excluded">Not treated as content gaps ({report.excluded.length})</h3>
            <p className="acs-section__note">No practice item, but not an authoring target: FAA-archived or non-ASEL wording, or blocked until a source exists.</p>
            <ul>{report.excluded.map((e) => (
              <li key={e.code}><CodeLink programKey={programKey} code={e.code} /> {{ archived: 'FAA text is [Archived]', not_asel: 'Not an ASEL element', blocked: e.reason }[e.kind]}</li>
            ))}</ul>
          </section>
          <section className="acs-section" aria-labelledby="cov-ambiguous">
            <h3 className="acs-section__title" id="cov-ambiguous">Candidate mappings awaiting an instructor ({ledger?.ambiguous?.length ?? 0})</h3>
            <p className="acs-section__note">Not applied and not counted as coverage. Accept or reject each in the content review.</p>
            <ul>{(ledger?.ambiguous ?? []).map((a) => (
              <li key={`${a.item}-${a.candidates.join()}`}><span className="acs-code">{a.item}</span> → {a.candidates.join(', ')}: {a.reason}</li>
            ))}</ul>
          </section>
        </div>
      )}

      <section className="acs-section" aria-labelledby="cov-flags">
        <h3 className="acs-section__title" id="cov-flags">Mappings to check ({report.flagged.length})</h3>
        <p className="acs-section__note">Heuristic flags for instructor review, not errors.</p>
        <ul>{report.flagged.slice(0, 150).map((f, i) => <li key={i}><span className="acs-code">{f.key}</span> {f.reason}</li>)}</ul>
      </section>

      <div className="acs-two-col">
        <section className="acs-section" aria-labelledby="cov-dup">
          <h3 className="acs-section__title" id="cov-dup">Possible duplicate questions ({report.duplicates.length})</h3>
          <ul>{report.duplicates.slice(0, 50).map((d) => <li key={`${d.a}-${d.b}`}><span className="acs-code">{d.a}</span> / <span className="acs-code">{d.b}</span> ({d.similarity})</li>)}</ul>
        </section>
        <section className="acs-section" aria-labelledby="cov-misc">
          <h3 className="acs-section__title" id="cov-misc">Integrity</h3>
          <ul>
            <li>Items without sources: {report.missingSources.length}</li>
            <li>Mappings to codes not in {model.publication.id}: {report.orphanMappings.length}</li>
            <li>Resource registry orphans: {report.orphanResources.length}</li>
            {legacy.loading && <li>Loading legacy question bank…</li>}
            {legacy.error && <li role="alert">Legacy bank: {legacy.error}</li>}
            {legacy.total !== undefined && (
              <>
                <li>Legacy production questions (dpe_questions): {legacy.total}</li>
                <li>…with a task-level ACS mapping: {legacy.taskMapped} ({pct(legacy.taskMapped, legacy.total)})</li>
                <li>…with a drafted element-level revision: {legacyRevised} (proposed, awaiting instructor review)</li>
              </>
            )}
          </ul>
        </section>
      </div>
    </>
  )
}
