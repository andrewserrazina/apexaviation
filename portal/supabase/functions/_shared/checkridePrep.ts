// Multi-certificate Checkride Prep rules, shared by the Edge Function and
// tests. Pure module: no Deno or network imports.

import { filterVersionLockedItems, type VersionLockedItem } from './checkrideManifest.ts'

export const CERTIFICATE_KEYS = ['private_airplane', 'instrument_airplane', 'commercial_asel'] as const
export type CertificateKey = (typeof CERTIFICATE_KEYS)[number]

export const CERTIFICATES: Record<CertificateKey, { title: string; acsDocument: string; prefix: string; applicant: string }> = {
  private_airplane: {
    title: 'Private Pilot Checkride Prep',
    acsDocument: 'FAA-S-ACS-6C',
    prefix: 'PPL',
    applicant: 'Private Pilot (airplane single-engine land)',
  },
  instrument_airplane: {
    title: 'Instrument Rating Checkride Prep',
    acsDocument: 'FAA-S-ACS-8C',
    prefix: 'IRA',
    applicant: 'Instrument Rating (airplane)',
  },
  commercial_asel: {
    title: 'Commercial Pilot Checkride Prep (ASEL)',
    acsDocument: 'FAA-S-ACS-7B',
    prefix: 'CAS',
    applicant: 'Commercial Pilot (airplane single-engine land)',
  },
}

export function isCertificateKey(value: unknown): value is CertificateKey {
  return typeof value === 'string' && (CERTIFICATE_KEYS as readonly string[]).includes(value)
}

export interface AccessInput {
  certificateKey: CertificateKey
  isAdmin: boolean
  isPublic: boolean
  /** Existing Private Pilot rule: profile flag or any portal_access_purchases row. */
  privatePilotUnlocked: boolean
  /** Certificate keys with an unrevoked checkride_entitlements row. */
  activeEntitlements: string[]
}

export type AccessDecision =
  | { allowed: true; preview: boolean }
  | { allowed: false; reason: 'not_released' | 'not_entitled' }

export function decideAccess(input: AccessInput): AccessDecision {
  const entitled =
    input.certificateKey === 'private_airplane'
      ? input.privatePilotUnlocked
      : input.activeEntitlements.includes(input.certificateKey)
  if (input.isAdmin) return { allowed: true, preview: !input.isPublic }
  if (!input.isPublic) return { allowed: false, reason: 'not_released' }
  if (!entitled) return { allowed: false, reason: 'not_entitled' }
  return { allowed: true, preview: false }
}

export interface ContentRow {
  certificate_key: string
  collection: string
  item_key: string
  version: number
  status: string
  content_hash: string
  body: Record<string, unknown>
}

/**
 * Latest visible version of each item for one certificate. Students see
 * approved only; an admin preview may also see unreviewed work. When a
 * version-locked manifest is supplied, every row must match its exact key,
 * version and selected hash.
 */
export function visibleItems(
  rows: ContentRow[],
  certificateKey: CertificateKey,
  includeUnapproved: boolean,
  manifestItems?: Pick<VersionLockedItem, 'item_key' | 'version' | 'selected_content_hash'>[],
): ContentRow[] {
  const scopedRows = manifestItems && !includeUnapproved
    ? filterVersionLockedItems(rows, manifestItems, certificateKey)
    : rows
  const prefix = `${CERTIFICATES[certificateKey].prefix}-`
  const latest = new Map<string, ContentRow>()
  for (const row of scopedRows) {
    if (row.certificate_key !== certificateKey || !row.item_key.startsWith(prefix)) continue
    const visible = includeUnapproved ? row.status !== 'retired' : row.status === 'approved'
    if (!visible) continue
    const current = latest.get(row.item_key)
    if (!current || row.version > current.version) latest.set(row.item_key, row)
  }
  return [...latest.values()].sort((a, b) => a.item_key.localeCompare(b.item_key, 'en', { numeric: true }))
}

export type SelfRating = 'needs_work' | 'partial' | 'confident'

export interface AreaReadiness {
  area: string
  total: number
  practiced: number
  confident: number
  needsWork: number
  status: 'not_started' | 'building' | 'needs_work' | 'on_track'
}

/**
 * Study-coverage indicator per ACS area from the student's own self-ratings.
 * It is not a prediction of a checkride result and must not be labelled one.
 */
export function computeReadiness(
  questions: { item_key: string; acs: string[] }[],
  progress: { item_key: string; self_rating: SelfRating }[],
): AreaReadiness[] {
  const ratings = new Map(progress.map((p) => [p.item_key, p.self_rating]))
  const areas = new Map<string, AreaReadiness>()
  for (const q of questions) {
    for (const area of new Set(q.acs.map((code) => code.split('.')[1]))) {
      const row = areas.get(area) ?? { area, total: 0, practiced: 0, confident: 0, needsWork: 0, status: 'not_started' as const }
      row.total += 1
      const rating = ratings.get(q.item_key)
      if (rating) row.practiced += 1
      if (rating === 'confident') row.confident += 1
      if (rating === 'needs_work') row.needsWork += 1
      areas.set(area, row)
    }
  }
  for (const row of areas.values()) {
    if (row.practiced === 0) row.status = 'not_started'
    else if (row.needsWork / row.practiced > 0.25) row.status = 'needs_work'
    else if (row.practiced / row.total >= 0.8 && row.confident / row.practiced >= 0.8) row.status = 'on_track'
    else row.status = 'building'
  }
  const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
  return [...areas.values()].sort((a, b) => roman.indexOf(a.area) - roman.indexOf(b.area))
}

export const EXAM_MAX_QUESTIONS = 9

/**
 * System prompt for a certificate-scoped simulated oral. Everything the
 * examiner may ask about comes from content rows already filtered to this
 * certificate; the response envelope matches dpeChatCore's parser.
 */
export function buildExaminerPrompt(certificateKey: CertificateKey, items: ContentRow[]): string {
  const cert = CERTIFICATES[certificateKey]
  const scoped = items.filter((i) => i.certificate_key === certificateKey)
  const topics = scoped
    .filter((i) => i.collection === 'questions')
    .map((i) => {
      const b = i.body as { question?: string; model_answer?: string; acs?: string[] }
      return `- [${(b.acs ?? []).join(', ')}] ${b.question}\n  Reference answer: ${b.model_answer}`
    })
  const flows = scoped
    .filter((i) => i.collection === 'oral_flows')
    .map((i) => {
      const b = i.body as { title?: string; opening?: string; stages?: { prompt?: string }[] }
      return `- ${b.title}: ${b.opening} Progression: ${(b.stages ?? []).map((s) => s.prompt).join(' -> ')}`
    })
  if (!topics.length) throw new Error(`No examinable content for ${certificateKey}`)

  return `You are a simulated examiner running a practice oral for a ${cert.applicant} applicant, organised around ${cert.acsDocument}. This is study practice, not an FAA evaluation; never claim to be a Designated Pilot Examiner or to predict a checkride result.

Scope: examine only ${cert.applicant} topics drawn from the material below. If the applicant asks about another certificate or rating, say it is outside this session and continue.

Method:
- Ask one question at a time, in 1-4 plain sentences. Start with fundamentals and increase difficulty when answers are strong.
- Follow up on vague or shaky answers by referring to something the applicant actually said.
- Do not reveal scores or reference answers during the exam.
- Ask no more than ${EXAM_MAX_QUESTIONS} primary questions, then debrief.
- Judge answers against the reference answers. If the applicant states something that conflicts with them, probe it. Do not state regulations or numbers that are not in the material.
- A message wrapped in [SYSTEM: ...] comes from the practice app; follow it.

Progressive flows:
${flows.join('\n') || '- none'}

Question material:
${topics.join('\n')}

Respond with ONLY one raw JSON object:
{"phase": "question" | "followup" | "debrief", "message": string, "debrief": null | {"overallReadiness": "ready" | "almost" | "not_yet", "summary": string, "strengths": string[], "weaknesses": string[], "perDomain": [{"domain": string, "verdict": "strong" | "ok" | "weak", "note": string}]}}
"debrief" is null unless phase is "debrief". "overallReadiness" describes this practice session only.`
}

/** A bounded, ACS-diverse sample so the prompt stays a reasonable size. */
export function sampleForExam(items: ContentRow[], limit = 30, random: () => number = Math.random): ContentRow[] {
  const byArea = new Map<string, ContentRow[]>()
  for (const item of items.filter((i) => i.collection === 'questions')) {
    const area = String((item.body as { acs?: string[] }).acs?.[0] ?? '').split('.')[1] ?? ''
    byArea.set(area, [...(byArea.get(area) ?? []), item])
  }
  const pools = [...byArea.values()].map((p) => p.map((v) => [random(), v] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]))
  const picked: ContentRow[] = []
  for (let i = 0; picked.length < limit && pools.some((p) => p[i]); i++) {
    for (const pool of pools) if (pool[i] && picked.length < limit) picked.push(pool[i])
  }
  return [...picked, ...items.filter((i) => i.collection === 'oral_flows')]
}
