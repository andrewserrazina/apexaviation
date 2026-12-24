// AA-UX-004 F10: Continue Studying resolves to a real activity for a paid
// member, deterministically, and never to the Training Report.
import { resolveContinueStudying, type ContinueStudyingInputs } from '../lib/continueStudying'

const practice = { sessionId: 'ps1', userId: 'u1', kind: 'weak_area' as const, title: 'Weak area: I.C', startedAt: '2026-12-18T00:00:00Z', sessionSize: 10 }
const oral = { sessionId: 'os1', userId: 'u1', startedAt: '2026-12-18T00:00:00Z' }
const base: ContinueStudyingInputs = { activePractice: null, activeOral: null, drill: null, topWeakArea: null }

describe('resolveContinueStudying', () => {
  it('resumes an unfinished practice session first', () => {
    const t = resolveContinueStudying({ ...base, activePractice: practice, activeOral: oral, drill: { id: 'd1', status: 'pending' } })
    expect(t.kind).toBe('practice_session')
    expect(t.href).toEqual({ pathname: '/(app)/practice/session/[sessionId]', params: { sessionId: 'ps1', title: 'Weak area: I.C' } })
    expect(t.buttonLabel).toBe('Resume Practice')
  })

  it('then an unfinished oral practice session', () => {
    const t = resolveContinueStudying({ ...base, activeOral: oral, drill: { id: 'd1', status: 'pending' } })
    expect(t.kind).toBe('oral_session')
    expect(t.href).toEqual({ pathname: '/(app)/oral/session/[sessionId]', params: { sessionId: 'os1' } })
  })

  it('then today’s drill unless it is completed', () => {
    expect(resolveContinueStudying({ ...base, drill: { id: 'd1', status: 'pending' } })).toMatchObject({
      kind: 'daily_drill', buttonLabel: 'Start Today’s Drill', href: { pathname: '/(app)/practice/[drillId]', params: { drillId: 'd1' } },
    })
    expect(resolveContinueStudying({ ...base, drill: { id: 'd1', status: 'in_progress' } }).buttonLabel).toBe('Continue Today’s Drill')
    expect(resolveContinueStudying({ ...base, drill: { id: 'd1', status: 'completed' } }).kind).toBe('practice_hub')
  })

  it('falls back to the Practice hub, naming the top weak area when there is one', () => {
    expect(resolveContinueStudying(base)).toMatchObject({ kind: 'practice_hub', href: '/(app)/practice', buttonLabel: 'Open Practice' })
    const t = resolveContinueStudying({ ...base, topWeakArea: { area_code: 'I', task_code: 'C', task_title: 'Weather Information' } })
    expect(t.detail).toBe('Your top weak area is I.C Weather Information.')
  })

  it('never targets the Training Report, for any combination of inputs', () => {
    const drills = [null, { id: 'd', status: 'pending' as const }, { id: 'd', status: 'in_progress' as const }, { id: 'd', status: 'completed' as const }]
    for (const activePractice of [null, practice]) for (const activeOral of [null, oral]) for (const drill of drills) {
      const t = resolveContinueStudying({ activePractice, activeOral, drill, topWeakArea: null })
      expect(JSON.stringify(t.href)).not.toMatch(/training-report/)
      // deterministic
      expect(resolveContinueStudying({ activePractice, activeOral, drill, topWeakArea: null })).toEqual(t)
    }
  })
})
