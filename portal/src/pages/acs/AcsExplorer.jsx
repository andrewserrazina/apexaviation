// ACS Explorer: navigate, search and filter every element of a program.
// Filters live in the URL so results can be shared and survive navigation.
import { useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AcsShell, CodeLink, MasteryBadge, TypeBadge, elementPath } from '../../components/acs/AcsParts'
import { useAcs } from '../../components/acs/AcsWorkspace'
import EmptyState from '../../components/ui/EmptyState'
import { contentForElement, PRACTICE_COLLECTIONS } from '../../lib/acs/contentIndex'
import { MASTERY_STATUSES } from '../../lib/acs/mastery'
import { findByCode, groupByTask, searchElements } from '../../lib/acs/search'

function readFilters(params) {
  return {
    query: params.get('q') ?? '',
    types: (params.get('types') ?? 'KRS').split('').filter((t) => 'KRS'.includes(t)),
    area: params.get('area') ?? '',
    statuses: params.get('status') ? [params.get('status')] : [],
    bookmarkedOnly: params.get('bookmarked') === '1',
    withPracticeOnly: params.get('practice') === '1',
  }
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function AcsExplorer() {
  const acs = useAcs()
  return (
    <AcsShell title="ACS Explorer">
      {acs.status === 'ready' && <ExplorerBody />}
    </AcsShell>
  )
}

function ExplorerBody() {
  const { model, index, mastery, bookmarkedCodes, programKey, records } = useAcs()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const paramsKey = params.toString()
  const filters = useMemo(() => readFilters(new URLSearchParams(paramsKey)), [paramsKey])

  const set = (key, value) => {
    const next = new URLSearchParams(params)
    if (value === '' || value === null || value === false) next.delete(key)
    else next.set(key, value === true ? '1' : value)
    setParams(next, { replace: true })
  }
  const toggleType = (t) => {
    const types = filters.types.includes(t) ? filters.types.filter((x) => x !== t) : [...filters.types, t]
    set('types', types.length === 3 ? '' : types.join(''))
  }

  const practiceCount = useMemo(() => {
    const cache = new Map()
    return (code) => {
      if (!cache.has(code)) cache.set(code, contentForElement(index, model, code).filter((l) => PRACTICE_COLLECTIONS.includes(l.item.collection) && l.via !== 'parent').length)
      return cache.get(code)
    }
  }, [index, model])

  const results = useMemo(
    () => searchElements(model, filters, { mastery, bookmarkedCodes, practiceCount }),
    [model, filters, mastery, bookmarkedCodes, practiceCount],
  )
  const groups = groupByTask(model, results)
  const narrowed = !!(filters.query || filters.area || filters.statuses.length || filters.bookmarkedOnly || filters.withPracticeOnly || filters.types.length < 3)

  const goToCode = (e) => {
    e.preventDefault()
    const found = findByCode(model, filters.query)
    if (found?.officialText) navigate(elementPath(programKey, found.code))
  }

  return (
    <>
      <form className="acs-search" role="search" onSubmit={goToCode}>
        <label className="sr-only" htmlFor="acs-q">Search by ACS code, topic or keyword</label>
        <input id="acs-q" type="search" placeholder="Search by code (PA.I.B.K3a) or topic (inoperative equipment)" value={filters.query} onChange={(e) => set('q', e.target.value)} />
        <button className="btn-primary-sm" type="submit">Go to code</button>
      </form>

      <div className="acs-filters">
        <fieldset>
          <legend>Element type</legend>
          {[['K', 'Knowledge'], ['R', 'Risk management'], ['S', 'Skill']].map(([t, label]) => (
            <label key={t}><input type="checkbox" checked={filters.types.includes(t)} onChange={() => toggleType(t)} /> <TypeBadge type={t} /> {label}</label>
          ))}
        </fieldset>
        <label className="sr-only" htmlFor="acs-area">Area of Operation</label>
        <select id="acs-area" value={filters.area} onChange={(e) => set('area', e.target.value)}>
          <option value="">All Areas of Operation</option>
          {model.areas.map((a) => <option key={a.area} value={a.area}>{a.area}. {a.title}</option>)}
        </select>
        <label className="sr-only" htmlFor="acs-status">Progress</label>
        <select id="acs-status" value={filters.statuses[0] ?? ''} onChange={(e) => set('status', e.target.value)} disabled={!records.available}>
          <option value="">Any progress</option>
          {MASTERY_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
        <label><input type="checkbox" checked={filters.bookmarkedOnly} disabled={!records.available} onChange={(e) => set('bookmarked', e.target.checked)} /> Bookmarked</label>
        <label><input type="checkbox" checked={filters.withPracticeOnly} onChange={(e) => set('practice', e.target.checked)} /> Has practice</label>
      </div>

      <p className="acs-result-count" aria-live="polite">
        {narrowed ? `${plural(results.length, 'matching element')}` : `${model.elements.size} elements in ${model.tasks.size} Tasks`}
        {model.excludedTasks.length > 0 && ` · ${model.excludedTasks.length} Tasks for other aircraft classes not shown`}
      </p>

      {!groups.length && (
        <EmptyState title="No elements match" description="Try a shorter code (PA.I.B), a different keyword, or clear a filter." action={<button className="btn-secondary" onClick={() => setParams({}, { replace: true })}>Clear filters</button>} />
      )}

      {groups.map(({ area, tasks }) => (
        <section key={area.area} className="acs-area" aria-labelledby={`area-${area.area}`}>
          <h3 className="acs-area__title" id={`area-${area.area}`}>Area {area.area} · {area.title}</h3>
          {tasks.map(({ task, elements }) => (
            <details key={task.code} className="acs-task" open={narrowed}>
              <summary>
                <span className="acs-code">{task.code}</span>
                <span className="acs-task__title">{task.title}</span>
                <span className="acs-task__meta">{plural(elements.filter((e) => !e.hasSubElements).length, 'element')}</span>
              </summary>
              <ul className="acs-elements">
                {elements.map((el) => {
                  const n = practiceCount(el.code)
                  return (
                    <li key={el.code} className={`acs-element-row${el.parentCode ? ' acs-element-row--sub' : ''}`}>
                      <TypeBadge type={el.type} />
                      <CodeLink programKey={programKey} code={el.code} />
                      <span className="acs-element-row__text">{el.officialText}</span>
                      <span className="acs-element-row__side">
                        {n > 0 && <span className="acs-count">{n} practice</span>}
                        {bookmarkedCodes.has(el.code) && <span className="badge badge--yellow">Bookmarked</span>}
                        {!el.hasSubElements && records.available && mastery.get(el.code)?.status !== 'not_started' && <MasteryBadge status={mastery.get(el.code)?.status} />}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </details>
          ))}
        </section>
      ))}
    </>
  )
}
