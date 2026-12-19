// AA-UX-004 F10: what Home's "Continue Studying" opens for a paid member
// (flag on). Pure and deterministic -- the same inputs always pick the
// same target, in this order:
//   1. an unfinished ad-hoc practice session (local resume pointer)
//   2. an unfinished AI oral practice session (local resume pointer)
//   3. today's drill, if it is not completed
//   4. the Practice hub (always actionable: weak-area starts, library,
//      scenarios), labelled by the top weak area when there is one
// The Training Report is never the target; it stays on Profile.
// Every target is an existing Expo route, so deep links are unchanged.
import type { DrillStatus } from '../../shared/mobile-dto'
import type { ActivePracticeSession } from './activePracticeStorage'
import type { ActiveOralSession } from './activeOralSessionStorage'

export interface ContinueStudyingInputs {
  activePractice: ActivePracticeSession | null
  activeOral: ActiveOralSession | null
  drill: { id: string; status: DrillStatus } | null
  topWeakArea: { area_code: string; task_code: string; task_title?: string | null } | null
}

export type ContinueStudyingHref =
  | { pathname: '/(app)/practice/session/[sessionId]'; params: { sessionId: string; title: string } }
  | { pathname: '/(app)/oral/session/[sessionId]'; params: { sessionId: string } }
  | { pathname: '/(app)/practice/[drillId]'; params: { drillId: string } }
  | '/(app)/practice'

export interface ContinueStudyingTarget {
  kind: 'practice_session' | 'oral_session' | 'daily_drill' | 'practice_hub'
  title: string
  detail: string
  buttonLabel: string
  href: ContinueStudyingHref
}

export function resolveContinueStudying(inputs: ContinueStudyingInputs): ContinueStudyingTarget {
  const { activePractice, activeOral, drill, topWeakArea } = inputs
  if (activePractice) {
    return {
      kind: 'practice_session',
      title: 'Pick up where you left off',
      detail: activePractice.title,
      buttonLabel: 'Resume Practice',
      href: { pathname: '/(app)/practice/session/[sessionId]', params: { sessionId: activePractice.sessionId, title: activePractice.title } },
    }
  }
  if (activeOral) {
    return {
      kind: 'oral_session',
      title: 'Pick up where you left off',
      detail: 'Your AI Oral Practice session is still open.',
      buttonLabel: 'Resume Oral Practice',
      href: { pathname: '/(app)/oral/session/[sessionId]', params: { sessionId: activeOral.sessionId } },
    }
  }
  if (drill && drill.status !== 'completed') {
    return {
      kind: 'daily_drill',
      title: drill.status === 'in_progress' ? 'Finish today’s drill' : 'Start today’s drill',
      detail: 'Your daily drill is the next step.',
      buttonLabel: drill.status === 'in_progress' ? 'Continue Today’s Drill' : 'Start Today’s Drill',
      href: { pathname: '/(app)/practice/[drillId]', params: { drillId: drill.id } },
    }
  }
  const area = topWeakArea ? `${topWeakArea.area_code}.${topWeakArea.task_code}${topWeakArea.task_title ? ` ${topWeakArea.task_title}` : ''}` : null
  return {
    kind: 'practice_hub',
    title: 'Keep practicing',
    detail: area ? `Your top weak area is ${area}.` : 'Choose a practice session, the DPE Question Bank or Scenarios.',
    buttonLabel: 'Open Practice',
    href: '/(app)/practice',
  }
}
