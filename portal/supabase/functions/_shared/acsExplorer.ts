// APEX-ACS-002 free ACS Explorer rules, shared by the checkride-prep Edge
// Function and tests. Pure module: no Deno or network imports.
//
// Free tier: official ACS standards (public FAA text, bundled with the
// app), navigation, approved element guides, and a small redacted sample
// of approved practice questions. Everything else in Checkride Prep stays
// behind the existing entitlement in decideAccess().
//
// The free tier is itself unreleased until the owner sets the Edge
// Function secret ACS_EXPLORER_PUBLIC=true. Until then only admins can
// call the sample action, exactly like the paid preview.

import type { ContentRow } from './checkridePrep.ts'

export type ExplorerDecision = { allowed: true; preview: boolean } | { allowed: false; reason: 'not_released' }

export function decideExplorerAccess(input: { isAdmin: boolean; explorerPublic: boolean }): ExplorerDecision {
  if (input.isAdmin) return { allowed: true, preview: !input.explorerPublic }
  if (!input.explorerPublic) return { allowed: false, reason: 'not_released' }
  return { allowed: true, preview: false }
}

// Owner decision pending (docs/acs-002/RELEASE_READINESS.md): how much of
// a sample question a free user sees. Default: the question and its
// model answer, without the paid study tools around it.
export const EXPLORER_SAMPLE_POLICY = {
  questionsPerTask: 1,
  questionFields: ['id', 'acs', 'category', 'difficulty', 'question', 'model_answer', 'sources'] as const,
  guideFields: [
    'id', 'acs', 'acs_document', 'learning_objective', 'plain_language', 'expectation', 'why_it_matters',
    'evaluation_methods', 'important_distinctions', 'sources',
  ] as const,
}

function pick(body: Record<string, unknown>, fields: readonly string[]) {
  const out: Record<string, unknown> = {}
  for (const f of fields) if (f in body) out[f] = body[f]
  return out
}

const taskOf = (code: unknown) => String(code ?? '').split('.').slice(0, 3).join('.')

/**
 * Free-tier view of approved content: the lowest-difficulty approved
 * question per ACS task, plus approved element guides, each reduced to the
 * policy's fields. Input rows must already be approved-only.
 */
export function explorerSampleItems(rows: ContentRow[]) {
  const approved = rows.filter((r) => r.status === 'approved')
  const byTask = new Map<string, ContentRow[]>()
  for (const r of approved.filter((x) => x.collection === 'questions')) {
    const task = taskOf((r.body as { acs?: string[] }).acs?.[0])
    if (!task) continue
    byTask.set(task, [...(byTask.get(task) ?? []), r])
  }
  const samples: ContentRow[] = []
  for (const list of byTask.values()) {
    list.sort(
      (a, b) =>
        Number((a.body as { difficulty?: number }).difficulty ?? 9) - Number((b.body as { difficulty?: number }).difficulty ?? 9) ||
        a.item_key.localeCompare(b.item_key, 'en', { numeric: true }),
    )
    samples.push(...list.slice(0, EXPLORER_SAMPLE_POLICY.questionsPerTask))
  }
  const guides = approved.filter((r) => r.collection === 'element_guides')
  return [
    ...samples.map((r) => ({ collection: r.collection, key: r.item_key, version: r.version, sample: true, body: pick(r.body, EXPLORER_SAMPLE_POLICY.questionFields) })),
    ...guides.map((r) => ({ collection: r.collection, key: r.item_key, version: r.version, sample: true, body: pick(r.body, EXPLORER_SAMPLE_POLICY.guideFields) })),
  ]
}
