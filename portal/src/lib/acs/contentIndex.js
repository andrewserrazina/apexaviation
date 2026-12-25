// Many-to-many index between Apex content items and ACS elements.
//
// Items are the rows served by the checkride-prep Edge Function:
//   { collection, key, version, status?, body: { acs: [...], ... } }
// The first code in `body.acs` is the item's primary element; the rest are
// supporting elements. One item can map to many elements and one element
// to many items. Mappings are authored, never inferred from keywords.

import { parseAcsCode } from './identifiers.js'

export const PRACTICE_COLLECTIONS = ['questions', 'scenarios', 'oral_flows']
export const COLLECTION_LABELS = {
  questions: 'Oral question',
  scenarios: 'Scenario',
  oral_flows: 'Progressive oral',
  quick_reference: 'Quick reference',
  binder: 'Binder section',
  readiness: 'Readiness criterion',
  study_recommendations: 'Study recommendation',
  element_guides: 'Element guide',
}

export function buildContentIndex(items, model) {
  const byCode = new Map()
  const byKey = new Map()
  const orphans = []
  for (const item of items ?? []) {
    byKey.set(item.key, item)
    const codes = Array.isArray(item.body?.acs) ? item.body.acs : []
    codes.forEach((code, i) => {
      if (!model.elements.has(code)) {
        orphans.push({ key: item.key, code })
        return
      }
      if (!byCode.has(code)) byCode.set(code, [])
      byCode.get(code).push({ item, role: i === 0 ? 'primary' : 'supporting' })
    })
  }
  return { byCode, byKey, orphans, size: byKey.size }
}

/**
 * Content for one element. A parent element also gathers its sub-elements'
 * content; a sub-element also shows content mapped to its parent, labelled
 * as broader so a student knows it is not specific to the sub-element.
 */
export function contentForElement(index, model, code) {
  const el = model.elements.get(code)
  if (!el) return []
  const seen = new Map()
  const add = (c, via) => {
    for (const link of index.byCode.get(c) ?? []) {
      const prev = seen.get(link.item.key)
      if (!prev || (prev.via !== 'direct' && via === 'direct')) seen.set(link.item.key, { ...link, via, viaCode: c })
    }
  }
  add(code, 'direct')
  for (const child of el.childCodes) add(child, 'sub_element')
  if (el.parentCode) add(el.parentCode, 'parent')
  return [...seen.values()]
}

export function byCollection(links, collection) {
  return links.filter((l) => l.item.collection === collection)
}

/** Every element code an item touches, with the K/R/S component each represents. */
export function componentsOfItem(item, model) {
  return (item.body?.acs ?? []).map((code, i) => ({
    code,
    role: i === 0 ? 'primary' : 'supporting',
    type: model.elements.get(code)?.type ?? parseAcsCode(code)?.type ?? null,
    known: model.elements.has(code),
  }))
}

/** Element codes linked to an item set, used to scope mastery evidence. */
export function itemKeysForCodes(index, codes) {
  const keys = new Set()
  for (const c of codes) for (const link of index.byCode.get(c) ?? []) keys.add(link.item.key)
  return keys
}
