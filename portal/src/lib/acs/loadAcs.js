// Lazy loaders so each publication and resource registry is its own chunk
// and is only downloaded when a student opens that program.
import { buildAcsModel } from './model'
import { buildResourceRegistry } from './resources'

const PUBLICATION_LOADERS = {
  private_airplane: () => import('../../../../content/checkride-prep/acs/private_airplane.json'),
  instrument_airplane: () => import('../../../../content/checkride-prep/acs/instrument_airplane.json'),
  commercial_asel: () => import('../../../../content/checkride-prep/acs/commercial_airplane.json'),
}

const RESOURCE_LOADERS = {
  private_airplane: () => import('../../../../content/acs-resources/private_airplane.json'),
}

// APEX-ACS-003 mapping ledger: blocked elements and candidate mappings awaiting an instructor.
const LEDGER_LOADERS = {
  private_airplane: () => import('../../../../content/acs-mappings/private_airplane.json'),
}

const cache = new Map()

export function canLoadProgram(programKey) {
  return programKey in PUBLICATION_LOADERS
}

export function loadProgram(programKey) {
  if (!canLoadProgram(programKey)) return Promise.reject(new Error(`No ACS publication is available for ${programKey}`))
  if (!cache.has(programKey)) {
    const promise = Promise.all([
      PUBLICATION_LOADERS[programKey](),
      RESOURCE_LOADERS[programKey] ? RESOURCE_LOADERS[programKey]() : Promise.resolve({ default: null }),
      LEDGER_LOADERS[programKey] ? LEDGER_LOADERS[programKey]() : Promise.resolve({ default: null }),
    ]).then(([pub, res, led]) => {
      const model = buildAcsModel(pub.default ?? pub, programKey)
      const resources = buildResourceRegistry(res.default ?? res, model)
      return { model, resources, ledger: led.default ?? led ?? null }
    })
    // A failed load must not poison the cache.
    promise.catch(() => cache.delete(programKey))
    cache.set(programKey, promise)
  }
  return cache.get(programKey)
}
