#!/usr/bin/env node
// APEX-ACS-003 link verification for the shared resource registry.
// Checks that every Ground School and Systems Lab mapping can be traced to the
// curated source it claims, that links resolve in both directions, and says
// plainly which surfaces still have no registry data. No network, no database.
// Usage: node scripts/acs/verify_links.mjs [program] [--json]
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildAcsModel, leafElements } from '../../portal/src/lib/acs/model.js'
import { buildResourceRegistry, resourcesForElement, elementsForResource } from '../../portal/src/lib/acs/resources.js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const FILES = { private_airplane: 'private_airplane', instrument_airplane: 'instrument_airplane', commercial_asel: 'commercial_airplane' }
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'))

/** Ground School module -> ACS task codes, from the human-curated migration rows. */
export function groundSchoolMappingsFromSql(portalDir = join(ROOT, 'portal')) {
  const map = new Map()
  const files = readdirSync(portalDir).filter((f) => /^supabase-portal-schema-v\d+.*\.sql$/.test(f) && !/rollback|verify/.test(f))
  for (const f of files) {
    const sql = readFileSync(join(portalDir, f), 'utf8')
    for (const chunk of sql.split(/insert into public\.content_acs_mappings/i).slice(1)) {
      const stmt = chunk.split(/on conflict/i)[0]
      if (!/human_curated/.test(stmt)) continue
      const task = stmt.match(/area_code = '([IVX]+)'\s+and\s+(?:t\.)?task_code = '([A-Z])'/)
      if (!task) continue
      const code = `PA.${task[1]}.${task[2]}`
      for (const m of new Set(stmt.match(/PPL-M\d{2}/g) ?? [])) map.set(m, new Set([...(map.get(m) ?? []), code]))
    }
  }
  return map
}

export function verifyProgram(key) {
  const model = buildAcsModel(readJson(`content/checkride-prep/acs/${FILES[key]}.json`), key)
  const regPath = `content/acs-resources/${key}.json`
  const out = { program: key, resources: 0, findings: [], notes: [] }
  if (!existsSync(join(ROOT, regPath))) {
    out.notes.push('No resource registry exists for this program; none was invented. Registry rows need a curated source first.')
    return out
  }
  const raw = readJson(regPath)
  const registry = buildResourceRegistry(raw, model)
  out.resources = registry.resources.length
  for (const o of registry.orphans) out.findings.push({ id: o.resourceId, kind: 'orphan_code', detail: o.code })

  const sqlMap = key === 'private_airplane' ? groundSchoolMappingsFromSql() : new Map()
  const labs = existsSync(join(ROOT, 'site/systems-lab/content/labs.json')) ? readJson('site/systems-lab/content/labs.json').labs : []
  for (const r of registry.resources) {
    // forward and reverse navigation must agree
    const rev = elementsForResource(registry, model, r.id)
    const covered = leafElements(model).filter((el) => resourcesForElement(registry, el).some((x) => x.resource.id === r.id))
    if (!rev || !covered.length) out.findings.push({ id: r.id, kind: 'no_forward_path', detail: 'no element page lists this resource' })
    if (r.type === 'ground_school_lesson') {
      const source = sqlMap.get(r.moduleId)
      const declared = new Set(r.acs)
      if (!source) out.findings.push({ id: r.id, kind: 'no_curated_source', detail: `no human_curated mapping rows for ${r.moduleId} in the migrations` })
      else {
        for (const c of declared) if (!source.has(c)) out.findings.push({ id: r.id, kind: 'registry_not_in_source', detail: `${c} is not in the curated migration rows` })
        for (const c of source) if (!declared.has(c)) out.findings.push({ id: r.id, kind: 'source_not_in_registry', detail: `${c} is mapped by migration rows but not listed in the registry` })
      }
    }
    if (r.type === 'systems_lab_module') {
      const lab = labs.find((l) => l.id === r.labId)
      const labCodes = new Set((lab?.acs_reference ?? lab?.acs ?? []).map((a) => a.code ?? a))
      if (!lab) out.findings.push({ id: r.id, kind: 'no_lab', detail: r.labId })
      else for (const c of r.acs) if (!labCodes.has(c)) out.findings.push({ id: r.id, kind: 'lab_does_not_declare', detail: `labs.json does not declare ${c}` })
      if (lab) for (const c of labCodes) if (!r.acs.includes(c)) out.findings.push({ id: r.id, kind: 'lab_declares_unlisted', detail: `labs.json declares ${c} but the registry omits it` })
    }
  }
  const types = new Set(registry.resources.map((r) => r.type))
  for (const t of ['apex_explains_video']) if (!types.has(t)) out.notes.push(`No ${t} resources: the repository has no Apex Explains library to map.`)
  out.notes.push('Readiness Assessment scope is stored as database flags across several migrations and corrections, so it is not derivable from the repository alone.')
  return out
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const keys = process.argv.slice(2).filter((a) => a in FILES)
  const results = (keys.length ? keys : Object.keys(FILES)).map(verifyProgram)
  if (process.argv.includes('--json')) console.log(JSON.stringify(results, null, 2))
  else for (const r of results) {
    console.log(`${r.program}: ${r.resources} resources, ${r.findings.length} findings`)
    for (const f of r.findings) console.log(`  ${f.id}\t${f.kind}\t${f.detail}`)
    for (const n of r.notes) console.log(`  note: ${n}`)
  }
}
