// PAY01-R2 §9 isolated-environment acceptance test -- real bug found via
// an actual Playwright click-through against a real local Supabase
// stack: dispatching straight from a reservation row (Dispatch Center's
// "Today's Reservations Needing Attention" list) pre-filled the
// aircraft, student, instructor and lesson link, but left Starting
// Hobbs/Tach blank. Both are required number inputs, so the form could
// never actually be submitted that way -- only picking the aircraft
// from the dropdown (which fires dispatchAircraftSelected) populated
// them. Source-assertion test (not a full component-render test,
// consistent with this repo's approach to logic that's awkward to
// exercise without a real browser/DOM) guarding the fix: openDispatchModal
// must resolve the prefilled aircraft's current readings itself.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const source = readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/pages/DispatchCenter.jsx'),
  'utf8'
)

describe('DispatchCenter.jsx: openDispatchModal prefills starting readings for a pre-selected aircraft', () => {
  it('looks up the prefilled aircraft in aircraftList before building the initial form state', () => {
    const fnBody = source.match(/function openDispatchModal\(prefill = \{\}\) \{([\s\S]*?)\n  \}/)
    expect(fnBody).toBeTruthy()
    expect(fnBody[1]).toMatch(/aircraftList\.find\(a => a\.id === prefill\.aircraft_id\)/)
  })

  it('seeds starting_hobbs/starting_tach from that aircraft, not from an empty string', () => {
    const fnBody = source.match(/function openDispatchModal\(prefill = \{\}\) \{([\s\S]*?)\n  \}/)
    expect(fnBody[1]).toMatch(/starting_hobbs: ac\?\.current_hobbs != null \? String\(ac\.current_hobbs\) : ''/)
    expect(fnBody[1]).toMatch(/starting_tach: ac\?\.current_tach != null \? String\(ac\.current_tach\) : ''/)
  })
})
