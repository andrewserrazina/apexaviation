// Canonical ACS model built from a parsed FAA publication file
// (content/checkride-prep/acs/*.json, generated from the FAA PDF by
// scripts/checkride/parse_acs.py).
//
// Certificate/rating -> publication -> Area of Operation -> Task ->
// element (K/R/S) -> sub-element.
//
// `officialText` is the FAA wording exactly as parsed. Apex explanations
// live in separate content items (collection `element_guides`) and are
// never merged into these objects.

import { ELEMENT_TYPES, getProgram, getPublication } from './publications.js'
import { compareAcsCodes, parseAcsCode, romanToNumber, stableElementId } from './identifiers.js'

// Parsed publication files do not yet capture task objectives, evaluator
// notes or task-selection tables. The model exposes the fields so the UI
// can show them once the parser captures them, and says so until then.
const NOT_CAPTURED = null

export function buildAcsModel(raw, programKey) {
  const program = getProgram(programKey)
  if (!program) throw new Error(`Unknown program ${programKey}`)
  const publication = getPublication(program.publication)
  if (!publication) throw new Error(`Program ${programKey} has no loadable publication`)
  if (raw?.document !== publication.id) {
    throw new Error(`Publication mismatch: expected ${publication.id}, file is ${raw?.document}`)
  }
  if (raw.prefix !== publication.codePrefix) {
    throw new Error(`Code prefix mismatch: expected ${publication.codePrefix}, file is ${raw.prefix}`)
  }

  const classes = new Set(program.aircraftClasses)
  const areaTitles = new Map(raw.areas.map((a) => [a.area, a.title]))
  const tasks = new Map()
  const areas = new Map()
  const elements = new Map()
  const excludedTasks = []

  for (const t of raw.tasks) {
    const code = `${raw.prefix}.${t.area}.${t.task}`
    if (!t.classes.some((c) => classes.has(c))) {
      excludedTasks.push({ code, title: t.title, classes: t.classes })
      continue
    }
    const task = {
      id: stableElementId(publication.id, code),
      code,
      area: t.area,
      task: t.task,
      title: t.title,
      areaTitle: areaTitles.get(t.area) || '',
      references: t.references || '',
      aircraftClasses: t.classes,
      objective: NOT_CAPTURED,
      evaluatorNotes: NOT_CAPTURED,
      elementCodes: [],
    }
    tasks.set(code, task)
    if (!areas.has(t.area)) {
      areas.set(t.area, { id: stableElementId(publication.id, `${raw.prefix}.${t.area}`), area: t.area, title: task.areaTitle, taskCodes: [] })
    }
    areas.get(t.area).taskCodes.push(code)
  }

  for (const e of raw.elements) {
    const parsed = parseAcsCode(e.code)
    const task = tasks.get(`${raw.prefix}.${e.area}.${e.task}`)
    if (!task) continue // task not applicable to this program's aircraft class
    if (!parsed || parsed.prefix !== raw.prefix) throw new Error(`Malformed element code ${e.code}`)
    elements.set(e.code, {
      id: stableElementId(publication.id, e.code),
      code: e.code,
      publication: publication.id,
      revision: publication.revision,
      programKey,
      area: e.area,
      areaTitle: task.areaTitle,
      task: e.task,
      taskCode: task.code,
      taskTitle: task.title,
      type: e.type,
      typeLabel: ELEMENT_TYPES[e.type].label,
      number: e.number,
      sub: e.sub,
      level: parsed.level,
      parentCode: parsed.parentCode,
      childCodes: [],
      hasSubElements: !!e.has_sub_elements,
      officialText: e.text,
      aircraftClasses: task.aircraftClasses,
      taskReferences: task.references,
      sourceLocation: `${publication.id}, Area ${e.area}, Task ${e.task}`,
      contentVersion: publication.revision,
      technicalReviewStatus: 'faa_text_parsed',
      publicationStatus: publication.status,
    })
  }

  for (const el of elements.values()) {
    if (el.parentCode) {
      const parent = elements.get(el.parentCode)
      if (!parent) throw new Error(`Sub-element ${el.code} has no parent ${el.parentCode}`)
      parent.childCodes.push(el.code)
    } else {
      tasks.get(el.taskCode).elementCodes.push(el.code)
    }
  }
  for (const el of elements.values()) {
    if (el.hasSubElements !== el.childCodes.length > 0) {
      throw new Error(`Sub-element flag disagrees with parsed children for ${el.code}`)
    }
    el.childCodes.sort(compareAcsCodes)
  }

  const orderedAreas = [...areas.values()].sort((a, b) => romanToNumber(a.area) - romanToNumber(b.area))
  return {
    program,
    publication,
    title: raw.title,
    areas: orderedAreas,
    tasks,
    elements,
    excludedTasks,
  }
}

/** Elements that carry their own assessment (no sub-elements), in document order. */
export function leafElements(model, filter = () => true) {
  return [...model.elements.values()].filter((e) => !e.hasSubElements && filter(e)).sort((a, b) => compareAcsCodes(a.code, b.code))
}

/** Every element code under a task, area, element or sub-element code, including itself. */
export function codesWithin(model, code) {
  if (model.elements.has(code)) {
    const el = model.elements.get(code)
    return [code, ...el.childCodes]
  }
  if (model.tasks.has(code)) {
    return [...model.elements.values()].filter((e) => e.taskCode === code).map((e) => e.code)
  }
  const area = model.areas.find((a) => `${model.publication.codePrefix}.${a.area}` === code)
  if (area) return [...model.elements.values()].filter((e) => e.area === area.area).map((e) => e.code)
  return []
}

/**
 * How an element is assessed, from its classification and official wording.
 * Skill elements always need an instructor; some can be shown on the ground
 * when the ACS says "in a scenario given by the evaluator".
 */
export function assessmentMethodsFor(element) {
  if (element.type === 'K') {
    return [
      { key: 'oral', label: 'Oral explanation', instructorRequired: false },
      { key: 'application', label: 'Applying the knowledge to a situation', instructorRequired: false },
    ]
  }
  if (element.type === 'R') {
    return [
      { key: 'scenario', label: 'Scenario reasoning: identify, assess and mitigate the hazard', instructorRequired: false },
      { key: 'oral', label: 'Oral discussion of the decision', instructorRequired: false },
    ]
  }
  const ground = /scenario given by the evaluator/i.test(element.officialText)
  return ground
    ? [
        { key: 'ground_scenario', label: 'Applied on the ground in a scenario or with documents', instructorRequired: true },
        { key: 'instructor', label: 'Instructor evaluation', instructorRequired: true },
      ]
    : [
        { key: 'flight', label: 'Demonstration in the airplane or a simulator', instructorRequired: true },
        { key: 'instructor', label: 'Instructor evaluation against the ACS standard', instructorRequired: true },
      ]
}
