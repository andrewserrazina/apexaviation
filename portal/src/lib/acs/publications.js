// Registry of certificate/rating programs and the FAA publications that
// govern them. One application architecture serves every program: a
// program becomes "integrated" by adding its parsed publication file and
// content, not by adding new pages.
//
// Only publications whose parsed data exists in
// content/checkride-prep/acs/ are listed with a `dataFile`. Programs whose
// governing ACS or PTS has not been confirmed carry `publication: null`
// and a TODO; nothing here asserts that an ACS exists for them.

export const PUBLICATIONS = {
  'FAA-S-ACS-6C': {
    id: 'FAA-S-ACS-6C',
    kind: 'acs',
    title: 'Private Pilot for Airplane Category Airman Certification Standards',
    revision: '6C',
    codePrefix: 'PA',
    dataFile: 'private_airplane',
    status: 'current',
  },
  'FAA-S-ACS-8C': {
    id: 'FAA-S-ACS-8C',
    kind: 'acs',
    title: 'Instrument Rating - Airplane Airman Certification Standards',
    revision: '8C',
    codePrefix: 'IR',
    dataFile: 'instrument_airplane',
    status: 'current',
  },
  'FAA-S-ACS-7B': {
    id: 'FAA-S-ACS-7B',
    kind: 'acs',
    title: 'Commercial Pilot for Airplane Category Airman Certification Standards',
    revision: '7B',
    codePrefix: 'CA',
    dataFile: 'commercial_airplane',
    status: 'current',
  },
}

// integration:
//   integrated     official standard, content, practice and progress wired end to end
//   content_draft  official standard parsed and draft content exists; not yet integrated
//   planned        no parsed publication or content in this repository
export const PROGRAMS = [
  {
    key: 'private_airplane',
    label: 'Private Pilot — Airplane',
    shortLabel: 'Private Pilot',
    publication: 'FAA-S-ACS-6C',
    aircraftClasses: ['ASEL'],
    integration: 'integrated',
  },
  {
    key: 'instrument_airplane',
    label: 'Instrument Rating — Airplane',
    shortLabel: 'Instrument',
    publication: 'FAA-S-ACS-8C',
    aircraftClasses: ['ASEL'],
    integration: 'content_draft',
  },
  {
    key: 'commercial_asel',
    label: 'Commercial Pilot — Airplane Single-Engine Land',
    shortLabel: 'Commercial ASEL',
    publication: 'FAA-S-ACS-7B',
    aircraftClasses: ['ASEL'],
    integration: 'content_draft',
  },
  {
    key: 'commercial_amel',
    label: 'Commercial Pilot — Airplane Multi-Engine Land',
    shortLabel: 'Commercial AMEL',
    // The parsed FAA-S-ACS-7B file already includes AMEL tasks.
    publication: 'FAA-S-ACS-7B',
    aircraftClasses: ['AMEL'],
    integration: 'planned',
  },
  {
    key: 'flight_instructor_airplane',
    label: 'Flight Instructor — Airplane',
    shortLabel: 'CFI',
    publication: null,
    aircraftClasses: ['ASEL'],
    integration: 'planned',
    todo: 'Owner to confirm the governing ACS or PTS publication and revision before content work begins.',
  },
  {
    key: 'flight_instructor_instrument',
    label: 'Flight Instructor Instrument — Airplane',
    shortLabel: 'CFII',
    publication: null,
    aircraftClasses: ['ASEL'],
    integration: 'planned',
    todo: 'Owner to confirm the governing ACS or PTS publication and revision before content work begins.',
  },
  {
    key: 'multi_engine_instructor',
    label: 'Multi-Engine Instructor — Airplane',
    shortLabel: 'MEI',
    publication: null,
    aircraftClasses: ['AMEL'],
    integration: 'planned',
    todo: 'Owner to confirm the governing ACS or PTS publication and revision before content work begins.',
  },
]

export const ELEMENT_TYPES = {
  K: { code: 'K', label: 'Knowledge', plural: 'Knowledge' },
  R: { code: 'R', label: 'Risk Management', plural: 'Risk Management' },
  S: { code: 'S', label: 'Skill', plural: 'Skills' },
}

export function getProgram(key) {
  return PROGRAMS.find((p) => p.key === key) || null
}

export function getPublication(id) {
  return PUBLICATIONS[id] || null
}

/** Programs whose publication data can be loaded in the explorer. */
export function explorablePrograms() {
  return PROGRAMS.filter((p) => p.integration !== 'planned' && PUBLICATIONS[p.publication]?.dataFile)
}

/** The publication whose element codes use this prefix, if any. */
export function publicationForPrefix(prefix) {
  return Object.values(PUBLICATIONS).find((p) => p.codePrefix === prefix) || null
}
