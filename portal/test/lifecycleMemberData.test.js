// @vitest-environment node
//
// The lifecycle job was killed by the platform's CPU limit because it
// asked the database several questions about every member. It now loads
// each table once.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { fetchAll, loadMemberData } from '../supabase/functions/send-lifecycle-emails/memberData.ts'
import { fakeSupabase, runLifecycle } from './helpers/lifecycleHarness.js'

const SOURCE = readFileSync(fileURLToPath(new URL('../supabase/functions/send-lifecycle-emails/index.ts', import.meta.url)), 'utf8')
const daysAgo = n => new Date(Date.now() - n * 86400000).toISOString()

function members(count, overrides = {}) {
  return Array.from({ length: count }, (_, i) => ({
    id: `m${String(i).padStart(4, '0')}`,
    email: `m${i}@example.com`,
    full_name: 'Test Member',
    checkride_prep_unlocked: false,
    created_at: daysAgo(100),
    portal_last_active_at: daysAgo(1),
    email_marketing_opt_out: false,
    ...overrides,
  }))
}

describe('fetchAll()', () => {
  const rows = Array.from({ length: 25 }, (_, i) => ({ id: i }))

  it('returns every row when the server returns fewer per request than asked for', async () => {
    const supabase = fakeSupabase({ things: rows }, { rowLimit: 10 })
    expect(await fetchAll(supabase, 'things', 'id', ['id'])).toHaveLength(25)
  })

  it('throws instead of returning a partial result', async () => {
    const supabase = fakeSupabase({ things: rows }, { failTable: 'things' })
    await expect(fetchAll(supabase, 'things', 'id', ['id'])).rejects.toThrow('loading things failed: boom')
  })
})

describe('loadMemberData()', () => {
  const types = { events: ['a'], emails: ['b'] }

  it('keeps the latest send and refuses to answer about history it did not load', async () => {
    const data = await loadMemberData(fakeSupabase({
      portal_email_log: [
        { id: 1, profile_id: 'p', email_type: 'b', sent_at: daysAgo(3) },
        { id: 2, profile_id: 'p', email_type: 'b', sent_at: daysAgo(9) },
      ],
    }), types)
    expect(data.daysSinceEmail('p', 'b')).toBeCloseTo(3, 1)
    expect(data.daysSinceEmail('other', 'b')).toBe(Infinity)
    expect(() => data.daysSinceEmail('p', 'nope')).toThrow('not loaded')
    expect(() => data.hasEvent('p', 'nope')).toThrow('not loaded')
  })
})

describe('the whole job', () => {
  it('reads the database a fixed number of times however many members there are', async () => {
    const readsFor = async count => {
      // Signed up long ago and recently active: nothing is due.
      const profiles = members(count)
      const portal_events = profiles.flatMap(p => [1, 3, 7, 14, 30, 6, 12, 21].map(day => ({ id: `${p.id}-${day}`, profile_id: p.id, event_type: `checkride_upsell_day${day}` })))
        .concat(profiles.map(p => ({ id: `${p.id}-a`, profile_id: p.id, event_type: 'seven_day_active_user' })))
      const supabase = fakeSupabase({ profiles, portal_events })
      const results = await runLifecycle(SOURCE, supabase)
      expect(results.errors).toEqual([])
      expect(supabase.sent).toEqual([])
      return supabase.requests.filter(r => r.table !== 'portal_events').length
    }
    expect(await readsFor(300)).toBe(await readsFor(5))
  })

  it('sends the first-question email, which the old query for a missing column never did', async () => {
    const supabase = fakeSupabase({
      profiles: members(1),
      portal_events: [{ id: 'e', profile_id: 'm0000', event_type: 'checkride_upsell_day14' }],
      portal_question_progress: [{ profile_id: 'm0000', question_id: 'q', completed: true, answered_count: 1, updated_at: daysAgo(1) }],
    })
    await runLifecycle(SOURCE, supabase)
    expect(supabase.sent.map(s => s.subject)).toContain('You completed your first question')
  })

  it('runs no per-member campaign when the history cannot be loaded, but still finishes', async () => {
    const supabase = fakeSupabase({ profiles: members(3, { portal_last_active_at: daysAgo(10) }) }, { failTable: 'portal_email_log' })
    const results = await runLifecycle(SOURCE, supabase)
    expect(supabase.sent).toEqual([])
    expect(results.errors[0]).toMatch(/member_data: .*portal_email_log/)
    expect(supabase.requests.map(r => r.table)).toContain('refresh_mission_progress')
  })
})
