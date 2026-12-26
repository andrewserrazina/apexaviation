// Client-side scheduling guardrails. The database/RPC remains authoritative;
// this helper only prevents known unavailable aircraft from being offered.

export const EXPLICITLY_UNAVAILABLE_TAILS = new Set(['N3939K'])

export function isAircraftDispatchSelectable(aircraft) {
  if (!aircraft || aircraft.status !== 'available') return false
  const tail = String(aircraft.tail_number ?? '').trim().toUpperCase()
  return !EXPLICITLY_UNAVAILABLE_TAILS.has(tail)
}
