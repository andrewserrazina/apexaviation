// APEX-ACS-002: content-production validation and server-side access for
// the free ACS Explorer. Synthetic content only.
import { describe, it, expect } from 'vitest'
import { loadAcs, loadResources, validateAll, validateItems, validateResources } from '../../scripts/checkride/validate.mjs'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { EXPLORER_SAMPLE_POLICY, decideExplorerAccess, explorerSampleItems } from '../supabase/functions/_shared/acsExplorer'
import { decideAccess } from '../supabase/functions/_shared/checkridePrep'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const INDEX = JSON.parse(readFileSync(path.join(ROOT, 'content/checkride-prep/sources/index.json'), 'utf8'))
const ACS = loadAcs('private_airplane')

const guide = (extra = {}) => ({
  id: 'PPL-G-TEST-1', acs: ['PA.I.B.K3a'], acs_document: 'FAA-S-ACS-6C', provenance: 'ai_draft',
  learning_objective: 'x', plain_language: 'x', why_it_matters: 'x', sources: [{ ref: '14 CFR 91.213' }],
  technical_reviewer: null, review_date: null, ...extra,
})
const errorsFor = (item, collection = 'element_guides') =>
  validateItems([{ collection, item }], 'private_airplane', INDEX, ACS, new Set())

describe('content production validation', () => {
  it('all committed content, including the new element guides, validates with zero errors', () => {
    const results = validateAll()
    for (const r of Object.values(results)) expect(r.errors).toEqual([])
    expect(results.private_airplane.entries.filter((e) => e.collection === 'element_guides').length).toBeGreaterThan(0)
  })

  it('every committed element guide is an unreviewed draft', () => {
    for (const { item } of validateAll().private_airplane.entries.filter((e) => e.collection === 'element_guides')) {
      expect(item.provenance).toBe('ai_draft')
      expect(item.technical_reviewer).toBeNull()
      expect(item.review_date).toBeNull()
    }
  })

  it('accepts a well-formed guide', () => {
    expect(errorsFor(guide())).toEqual([])
  })

  it('detects invalid identifiers, wrong revisions and unsupported classifications', () => {
    expect(errorsFor(guide({ acs: ['PA.I.B.K99'] })).join()).toMatch(/not in scope/)
    expect(errorsFor(guide({ acs: ['IR.I.A.K1'] })).join()).toMatch(/not in scope/)
    expect(errorsFor(guide({ acs_document: 'FAA-S-ACS-6B' })).join()).toMatch(/acs_document must be FAA-S-ACS-6C/)
    expect(errorsFor(guide({ id: 'PPL-X-1' })).join()).toMatch(/id must start with PPL-G-/)
    expect(errorsFor(guide({ evaluation_methods: [{ method: 'telepathy', example: 'x' }] })).join()).toMatch(/bad evaluation method/)
    expect(errorsFor(guide({ acs: ['PA.I.B.K3'] })).join()).toMatch(/without sub-elements/)
  })

  it('detects missing fields, missing references and broken resource links', () => {
    expect(errorsFor(guide({ learning_objective: '' })).join()).toMatch(/missing learning_objective/)
    expect(errorsFor(guide({ sources: [] })).join()).toMatch(/missing sources/)
    expect(errorsFor(guide({ sources: [{ ref: '14 CFR 91.9999' }] })).join()).toMatch(/unverifiable source/)
    expect(errorsFor(guide({ related_resources: ['ground-school:PPL-M99'] })).join()).toMatch(/unknown related resource/)
  })

  it('refuses content files that assert approval or review', () => {
    expect(errorsFor(guide({ status: 'approved' })).join()).toMatch(/cannot set status/)
    expect(errorsFor(guide({ technical_reviewer: 'A. Instructor', review_date: '2026-12-01' })).join()).toMatch(/recorded at review/)
    expect(errorsFor(guide({ provenance: 'faa' })).join()).toMatch(/bad provenance/)
    const q = { id: 'PPL-Q-T-1', acs: ['PA.I.B.K3a'], category: 'x', difficulty: 1, question: 'q', model_answer: 'a', explanation: 'e', common_mistakes: ['m'], dpe_evaluating: 'd', real_world: 'r', requirement_level: 'regulatory', caveats: '', follow_ups: [], sources: [{ ref: '14 CFR 91.213' }], published: true }
    expect(errorsFor(q, 'questions').join()).toMatch(/cannot set published/)
  })

  it('detects duplicate content identifiers', () => {
    const seen = new Set(['PPL-G-TEST-1'])
    expect(validateItems([{ collection: 'element_guides', item: guide() }], 'private_airplane', INDEX, ACS, seen).join()).toMatch(/duplicate id/)
  })

  it('validates the resource registry: orphaned mappings and broken links', () => {
    expect(validateResources('private_airplane', ACS)).toEqual([])
    const reg = loadResources('private_airplane')
    const broken = {
      ...reg,
      resources: [
        { ...reg.resources[0], acs: ['PA.XX.Z'] },
        { ...reg.resources[0], id: 'gs-broken', href: '/no-such-page.html' },
        { id: 'systems-lab:x', type: 'systems_lab_module', labId: 'nope', href: '/x', acs: ['PA.I.G'], mappingSource: 'test' },
        { ...reg.resources[1], id: reg.resources[1].id, mappingSource: '' },
      ],
    }
    const errs = validateResources('private_airplane', ACS, broken).join('\n')
    expect(errs).toMatch(/orphaned ACS mapping PA.XX.Z/)
    expect(errs).toMatch(/broken link \/no-such-page.html/)
    expect(errs).toMatch(/no Systems Lab nope/)
    expect(errs).toMatch(/missing mappingSource/)
  })
})

const row = (key, collection, status, body) => ({ certificate_key: 'private_airplane', collection, item_key: key, version: 1, status, body })
const fullQuestion = (key, acs, difficulty, status = 'approved') =>
  row(key, 'questions', status, { id: key, acs, difficulty, category: 'c', question: `q ${key}`, model_answer: 'a', explanation: 'paid explanation', follow_ups: ['paid'], common_mistakes: ['paid'], sources: [{ ref: 'x' }] })

describe('free ACS Explorer access (server-side)', () => {
  it('is unreleased by default: only admins may call it', () => {
    expect(decideExplorerAccess({ isAdmin: false, explorerPublic: false })).toEqual({ allowed: false, reason: 'not_released' })
    expect(decideExplorerAccess({ isAdmin: true, explorerPublic: false })).toEqual({ allowed: true, preview: true })
    expect(decideExplorerAccess({ isAdmin: false, explorerPublic: true })).toEqual({ allowed: true, preview: false })
  })

  it('serves one approved, redacted sample per task and never drafts', () => {
    const rows = [
      fullQuestion('PPL-Q-2', ['PA.I.B.K3a'], 2),
      fullQuestion('PPL-Q-1', ['PA.I.B.K1a'], 1),
      fullQuestion('PPL-Q-3', ['PA.I.C.K1'], 1, 'draft'),
      row('PPL-G-1', 'element_guides', 'approved', { id: 'PPL-G-1', acs: ['PA.I.B.K3a'], plain_language: 'p', provenance: 'ai_draft' }),
      row('PPL-G-2', 'element_guides', 'draft', { id: 'PPL-G-2', acs: ['PA.I.B.K3b'] }),
      row('PPL-S-1', 'scenarios', 'approved', { id: 'PPL-S-1', acs: ['PA.I.B.R1'] }),
    ]
    const out = explorerSampleItems(rows)
    expect(out.map((i) => i.key)).toEqual(['PPL-Q-1', 'PPL-G-1'])
    const q = out[0].body
    expect(Object.keys(q).sort()).toEqual([...EXPLORER_SAMPLE_POLICY.questionFields].sort())
    expect(q.explanation).toBeUndefined()
    expect(q.follow_ups).toBeUndefined()
    expect(out[1].body.provenance).toBeUndefined()
    expect(out.every((i) => i.sample)).toBe(true)
  })

  it('leaves the paid entitlement rule unchanged for existing customers', () => {
    const base = { certificateKey: 'private_airplane', isAdmin: false, isPublic: true, activeEntitlements: [] }
    expect(decideAccess({ ...base, privatePilotUnlocked: true })).toEqual({ allowed: true, preview: false })
    expect(decideAccess({ ...base, privatePilotUnlocked: false })).toEqual({ allowed: false, reason: 'not_entitled' })
    expect(decideAccess({ ...base, isPublic: false, privatePilotUnlocked: true })).toEqual({ allowed: false, reason: 'not_released' })
  })

  it('wires explorer_samples into the Edge Function without touching existing actions', () => {
    const src = readFileSync(path.join(ROOT, 'portal/supabase/functions/checkride-prep/index.ts'), 'utf8')
    expect(src).toMatch(/action === 'explorer_samples'/)
    expect(src).toMatch(/decideExplorerAccess\(\{ isAdmin: caller\.isAdmin, explorerPublic: ACS_EXPLORER_PUBLIC \}\)/)
    expect(src).toMatch(/loadItems\(supabase, body\.certificateKey, false\)/) // approved only
    for (const a of ['catalog', 'content', 'oral_start', 'oral_message', 'oral_end']) expect(src).toContain(`'${a}'`)
  })
})
