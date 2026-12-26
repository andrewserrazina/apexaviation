import { describe, expect, it } from 'vitest'
import { isAircraftDispatchSelectable } from './aircraftAvailability'

describe('isAircraftDispatchSelectable', () => {
  it('treats N3939K as unavailable even if its stored status is stale', () => {
    expect(isAircraftDispatchSelectable({ tail_number: 'N3939K', status: 'available' })).toBe(false)
    expect(isAircraftDispatchSelectable({ tail_number: ' n3939k ', status: 'available' })).toBe(false)
  })

  it('does not infer launch readiness from a non-available status', () => {
    expect(isAircraftDispatchSelectable({ tail_number: 'N12345', status: 'maintenance' })).toBe(false)
    expect(isAircraftDispatchSelectable({ tail_number: 'N12345', status: 'unavailable' })).toBe(false)
  })

  it('allows only ordinary available aircraft through the UI guard', () => {
    expect(isAircraftDispatchSelectable({ tail_number: 'N12345', status: 'available' })).toBe(true)
    expect(isAircraftDispatchSelectable(null)).toBe(false)
  })
})
