#!/usr/bin/env node
// Validates content/checkride-prep against the contract in FORMAT.md.
// Usage: node scripts/checkride/validate.mjs [--report]
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const CONTENT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../content/checkride-prep')

export const CERTIFICATES = {
  private_airplane: { prefix: 'PPL', acsFile: 'private_airplane', acsPrefix: 'PA', document: 'FAA-S-ACS-6C' },
  instrument_airplane: { prefix: 'IRA', acsFile: 'instrument_airplane', acsPrefix: 'IR', document: 'FAA-S-ACS-8C' },
  commercial_asel: { prefix: 'CAS', acsFile: 'commercial_airplane', acsPrefix: 'CA', document: 'FAA-S-ACS-7B' },
}

const COLLECTIONS = {
  questions: { code: 'Q', required: ['question', 'model_answer', 'explanation', 'common_mistakes', 'dpe_evaluating', 'real_world', 'requirement_level', 'difficulty', 'category'] },
  scenarios: { code: 'S', required: ['title', 'situation', 'decision_points', 'debrief', 'difficulty'] },
  oral_flows: { code: 'F', required: ['title', 'opening', 'stages'] },
  quick_reference: { code: 'R', required: ['title', 'rows'] },
  binder: { code: 'B', required: ['title', 'part', 'items'] },
  readiness: { code: 'C', required: ['title', 'area', 'ready_when', 'not_ready_signs'] },
  study_recommendations: { code: 'T', required: ['title', 'area', 'read', 'practice'] },
  // APEX-ACS-002: original Apex instruction for one ACS element.
  element_guides: { code: 'G', required: ['acs_document', 'provenance', 'learning_objective', 'plain_language', 'why_it_matters'] },
}

// Review state lives only in the database review workflow; a content file
// may never assert it (APEX-ACS-002).
const REVIEW_STATE_FIELDS = ['status', 'approved', 'approved_by', 'reviewed_by', 'reviewed_at', 'published']
export const GUIDE_PROVENANCE = ['ai_draft', 'instructor_authored', 'instructor_revised_ai_draft']
export const EVALUATION_METHODS = ['oral', 'scenario', 'aircraft_specific', 'follow_up', 'demonstration', 'document_interpretation', 'risk_assessment', 'decision_making']
export const RESOURCES_ROOT = resolve(CONTENT_ROOT, '../acs-resources')

const BANNED = [/pass[- ]rate/i, /guarantee[ds]? (that )?(you|a student|the applicant)?\s*(will )?(to )?pass/i, /pass(ing)? (is )?guaranteed/i, /(pass|checkride) guarantee/i, /faa[- ](approved|endorsed)/i, /endorsed by/i, /examiners? (always|never|love)/i, /in my experience/i]
const PLAIN_SOURCES = ['FAA Chart Supplement', "FAA Aeronautical Chart Users' Guide", 'POH/AFM']

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'))

export function loadAcs(certificateKey) {
  const acs = readJson(join(CONTENT_ROOT, 'acs', `${CERTIFICATES[certificateKey].acsFile}.json`))
  const aselTasks = new Set(acs.tasks.filter((t) => t.classes.includes('ASEL')).map((t) => `${t.area}.${t.task}`))
  return { ...acs, inScope: acs.elements.filter((e) => aselTasks.has(`${e.area}.${e.task}`)) }
}

export function loadCertificate(certificateKey) {
  const dir = join(CONTENT_ROOT, certificateKey)
  const out = []
  if (!existsSync(dir)) return out
  for (const collection of Object.keys(COLLECTIONS)) {
    const files = []
    if (collection === 'questions') {
      const qdir = join(dir, 'questions')
      if (existsSync(qdir)) for (const f of readdirSync(qdir).sort()) if (f.endsWith('.json')) files.push(join(qdir, f))
    } else {
      // APEX-ACS-003: a collection may also live in a <collection>/ directory of files.
      if (existsSync(join(dir, `${collection}.json`))) files.push(join(dir, `${collection}.json`))
      const cdir = join(dir, collection)
      if (existsSync(cdir)) for (const f of readdirSync(cdir).sort()) if (f.endsWith('.json')) files.push(join(cdir, f))
    }
    for (const file of files) for (const item of readJson(file)) out.push({ certificateKey, collection, file, item })
  }
  return out
}

export function verifySource(ref, index, certificateKey) {
  if (typeof ref !== 'string') return false
  let m
  if ((m = ref.match(/^(14|49) CFR (\d+\.\d+[a-z]?)((\([a-zA-Z0-9]+\))*)$/))) return `${m[1]} CFR ${m[2]}` in index.cfr
  if ((m = ref.match(/^14 CFR (\d+) appendix ([A-Z])(\([a-z]\))?$/))) return `14 CFR ${m[1]} appendix ${m[2]}` in (index.cfr_appendices ?? {})
  if ((m = ref.match(/^AIM (\d+-\d+-\d+)$/))) return m[1] in index.aim
  if ((m = ref.match(/^(FAA-H-8083-[0-9A-Z]+) ch\. (\d+)$/))) {
    const book = index.handbooks[m[1]]
    return !!book && Number(m[2]) >= 1 && Number(m[2]) <= book.chapters
  }
  // APEX-ACS-004: circulars and FAA publications added from a retrieved primary source (index.supplements)
  if (/^AC /.test(ref)) return index.advisory_circulars_cited_by_acs.includes(ref) || ref in (index.additional_advisory_circulars ?? {})
  if (ref in (index.faa_publications ?? {})) return true
  if (ref in (index.faa_legal_interpretations ?? {})) return true
  if (/^FAA-S-ACS-/.test(ref)) return ref === CERTIFICATES[certificateKey].document
  return PLAIN_SOURCES.includes(ref)
}

const words = (s) => new Set(String(s).toLowerCase().match(/[a-z0-9]{3,}/g) || [])
export function similarity(a, b) {
  const x = words(a)
  const y = words(b)
  const inter = [...x].filter((w) => y.has(w)).length
  return inter / (x.size + y.size - inter || 1)
}

export function loadResources(certificateKey) {
  const file = join(RESOURCES_ROOT, `${certificateKey}.json`)
  return existsSync(file) ? readJson(file) : null
}

export function validateItems(entries, certificateKey, index, acs, seenIds = new Set(), resources = loadResources(certificateKey)) {
  const errors = []
  const cert = CERTIFICATES[certificateKey]
  const inScope = new Set(acs.inScope.map((e) => e.code))
  const stems = []
  for (const { collection, item } of entries) {
    const spec = COLLECTIONS[collection]
    const id = item.id || '(missing id)'
    const fail = (msg) => errors.push(`${certificateKey} ${id}: ${msg}`)
    if (!new RegExp(`^${cert.prefix}-${spec.code}-[A-Za-z0-9-]+$`).test(id)) fail(`id must start with ${cert.prefix}-${spec.code}-`)
    if (seenIds.has(id)) fail('duplicate id')
    seenIds.add(id)
    for (const field of spec.required) {
      const v = item[field]
      if (v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)) fail(`missing ${field}`)
    }
    if (!Array.isArray(item.acs) || item.acs.length === 0) fail('missing acs')
    else for (const code of item.acs) if (!inScope.has(code)) fail(`ACS code not in scope for this certificate: ${code}`)
    if (!Array.isArray(item.sources) || item.sources.length === 0) fail('missing sources')
    else for (const s of item.sources) if (!verifySource(s.ref, index, certificateKey)) fail(`unverifiable source: ${s.ref}`)
    for (const row of collection === 'quick_reference' ? item.rows || [] : []) {
      if (!verifySource(row.source, index, certificateKey)) fail(`unverifiable row source: ${row.source}`)
    }
    for (const ref of collection === 'study_recommendations' ? item.read || [] : []) {
      if (!verifySource(ref, index, certificateKey)) fail(`unverifiable reading: ${ref}`)
    }
    if (collection === 'questions') {
      if (![1, 2, 3].includes(item.difficulty)) fail('difficulty must be 1, 2 or 3')
      if (!['regulatory', 'recommended', 'aircraft_specific', 'mixed'].includes(item.requirement_level)) fail('bad requirement_level')
      if (typeof item.caveats !== 'string') fail('caveats must be a string')
      if (!Array.isArray(item.follow_ups)) fail('follow_ups must be an array')
      if (item.revises && !item.revision_reason) fail('revises needs revision_reason')
      for (const other of stems) {
        if (similarity(other.q, item.question) >= 0.8) fail(`near-duplicate question of ${other.id}`)
      }
      stems.push({ id, q: item.question })
    }
    for (const field of REVIEW_STATE_FIELDS) if (field in item) fail(`content files cannot set ${field}; review state is recorded by the review workflow`)
    if (collection === 'element_guides') {
      if (item.acs?.length !== 1) fail('an element guide covers exactly one ACS element')
      if (item.acs_document !== cert.document) fail(`acs_document must be ${cert.document}`)
      if (!GUIDE_PROVENANCE.includes(item.provenance)) fail('bad provenance')
      if (item.technical_reviewer != null || item.review_date != null) fail('technical_reviewer and review_date are recorded at review, not in the file')
      const element = acs.inScope.find((e) => e.code === item.acs?.[0])
      if (element?.has_sub_elements) fail('guides target an element without sub-elements, or each sub-element')
      for (const m of item.evaluation_methods || []) {
        if (!EVALUATION_METHODS.includes(m.method)) fail(`bad evaluation method ${m.method}`)
        if (!m.example) fail('evaluation method needs an example')
      }
      for (const m of item.common_misconceptions || []) if (!m.misconception || !m.correction) fail('misconception needs misconception and correction')
      const known = new Set((resources?.resources || []).map((r) => r.id))
      for (const id of item.related_resources || []) if (!known.has(id)) fail(`unknown related resource ${id}`)
    }
    if (collection === 'binder' && !['Applicant', 'Aircraft', 'Flight', 'Oral', 'Final Readiness'].includes(item.part)) fail('bad binder part')
    const text = JSON.stringify(item)
    for (const re of BANNED) if (re.test(text)) fail(`unsupported claim matches ${re}`)
  }
  return errors
}

// Knowledge and risk elements with no sub-elements are the oral-exam coverage target;
// skill elements are reported but are largely flight-only.
export function coverage(entries, acs, collections = ['questions', 'scenarios', 'oral_flows']) {
  const cited = new Map()
  for (const { collection, item } of entries) {
    if (!collections.includes(collection)) continue
    for (const code of item.acs || []) cited.set(code, [...(cited.get(code) || []), item.id])
  }
  return acs.inScope.filter((e) => !e.has_sub_elements).map((e) => ({ ...e, items: cited.get(e.code) || [] }))
}

// Resource registry: every code must exist, every link must resolve to a
// destination in this repository (APEX-ACS-002).
export function validateResources(certificateKey, acs, registry = loadResources(certificateKey)) {
  const errors = []
  if (!registry) return errors
  const fail = (id, msg) => errors.push(`${certificateKey} resource ${id}: ${msg}`)
  const tasks = new Set(acs.tasks.filter((t) => t.classes.includes('ASEL')).map((t) => `${acs.prefix}.${t.area}.${t.task}`))
  const elements = new Set(acs.inScope.map((e) => e.code))
  const seen = new Set()
  const siteRoot = resolve(CONTENT_ROOT, '../../site')
  const labsFile = join(siteRoot, 'systems-lab/content/labs.json')
  const labs = existsSync(labsFile) ? readJson(labsFile).labs : []
  if (registry.publication !== CERTIFICATES[certificateKey].document) errors.push(`${certificateKey} resources: publication must be ${CERTIFICATES[certificateKey].document}`)
  for (const r of registry.resources || []) {
    if (!r.id) { errors.push(`${certificateKey} resource without id`); continue }
    if (seen.has(r.id)) fail(r.id, 'duplicate id')
    seen.add(r.id)
    if (!r.mappingSource) fail(r.id, 'missing mappingSource')
    if (!Array.isArray(r.acs) || !r.acs.length) fail(r.id, 'missing acs')
    for (const code of r.acs || []) if (!tasks.has(code) && !elements.has(code)) fail(r.id, `orphaned ACS mapping ${code}`)
    if (r.type === 'systems_lab_module') {
      const lab = labs.find((l) => l.id === r.labId)
      if (!lab) fail(r.id, `no Systems Lab ${r.labId}`)
      else if (lab.status !== 'released') fail(r.id, 'Systems Lab is not released')
      else if (lab.href !== r.href) fail(r.id, `broken link ${r.href}; labs.json has ${lab.href}`)
    } else if (r.host === 'site') {
      const page = String(r.href || '').split(/[#?]/)[0]
      if (!page || !existsSync(join(siteRoot, page))) fail(r.id, `broken link ${r.href}`)
    }
  }
  return errors
}

export function validateAll() {
  const index = readJson(join(CONTENT_ROOT, 'sources', 'index.json'))
  const seen = new Set()
  const results = {}
  for (const key of Object.keys(CERTIFICATES)) {
    const entries = loadCertificate(key)
    const acs = loadAcs(key)
    results[key] = { entries, acs, errors: [...validateItems(entries, key, index, acs, seen), ...validateResources(key, acs)] }
  }
  return results
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const results = validateAll()
  let total = 0
  for (const [key, { entries, acs, errors }] of Object.entries(results)) {
    total += errors.length
    const rows = coverage(entries, acs)
    const pct = (type) => {
      const of = rows.filter((r) => r.type === type)
      return `${of.filter((r) => r.items.length).length}/${of.length}`
    }
    const counts = entries.reduce((c, e) => ({ ...c, [e.collection]: (c[e.collection] || 0) + 1 }), {})
    console.log(key, JSON.stringify(counts), `K ${pct('K')} R ${pct('R')} S ${pct('S')} errors ${errors.length}`)
    for (const e of errors.slice(0, 40)) console.log('  ', e)
    if (process.argv.includes('--report')) {
      const gaps = rows.filter((r) => r.type !== 'S' && !r.items.length).map((r) => r.code)
      if (entries.length && gaps.length) console.log('   uncovered K/R:', gaps.join(' '))
    }
  }
  process.exit(total ? 1 : 0)
}
