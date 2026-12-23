// Shared instructional resource registry (content/acs-resources/*.json).
// Resources map to ACS tasks or elements; lookups work in both directions
// so any surface (element page, Systems Lab, Ground School, readiness) can
// reuse the same data instead of hard-coding page-specific links.

import { parseAcsCode } from './identifiers.js'

export const SITE_ORIGIN = 'https://apexaviationtx.com'

export const RESOURCE_TYPES = {
  ground_school_lesson: 'Ground School lesson',
  systems_lab_module: 'Systems Lab',
  apex_explains_video: 'Apex Explains',
  readiness_assessment: 'Readiness Assessment',
  reference: 'Reference resource',
}

export function buildResourceRegistry(raw, model) {
  const resources = []
  const orphans = []
  for (const r of raw?.resources ?? []) {
    const known = []
    for (const code of r.acs ?? []) {
      if (model.tasks.has(code) || model.elements.has(code)) known.push(code)
      else orphans.push({ resourceId: r.id, code })
    }
    resources.push({ ...r, acs: known })
  }
  return { resources, orphans, byId: new Map(resources.map((r) => [r.id, r])) }
}

export function resourceHref(resource) {
  if (!resource?.href) return null
  return resource.host === 'site' ? `${SITE_ORIGIN}${resource.href}` : resource.href
}

/** Resources relevant to one element: mapped to it, its parent, or its task. */
export function resourcesForElement(registry, element) {
  if (!registry || !element) return []
  const targets = new Map([
    [element.code, 'element'],
    [element.parentCode, 'parent element'],
    [element.taskCode, 'task'],
  ])
  const out = []
  for (const r of registry.resources) {
    const hit = r.acs.find((c) => targets.has(c))
    if (hit) out.push({ resource: r, matchedCode: hit, matchLevel: targets.get(hit) })
  }
  return out
}

/** Reverse navigation: the ACS codes a resource covers, as tasks or elements in the model. */
export function elementsForResource(registry, model, resourceId) {
  const resource = registry?.byId.get(resourceId)
  if (!resource) return null
  const tasks = []
  const elements = []
  for (const code of resource.acs) {
    const parsed = parseAcsCode(code)
    if (parsed?.level === 'task' && model.tasks.has(code)) tasks.push(model.tasks.get(code))
    else if (model.elements.has(code)) elements.push(model.elements.get(code))
  }
  return { resource, tasks, elements }
}
