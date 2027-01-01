import { describe, it, expect, vi, beforeEach } from 'vitest'

// Chainable/thenable query-builder stub matching supabase-js's shape --
// same pattern AuthContext.test.jsx already uses for this codebase's
// supabase mock. Every filter method returns the same object so calls
// can be chained in any order/count. Built as a real Promise (rather
// than a plain object with a hand-written `then`) so the chain itself
// resolves correctly when awaited directly, without tripping the
// no-thenable lint rule. `onInsert` (optional) records whatever row(s)
// .insert() is called with, so a test can assert on exactly what would
// have been written.
function chainable(result, onInsert) {
  const obj = Promise.resolve(result)
  obj.select = () => obj
  obj.eq = () => obj
  obj.in = () => obj
  obj.not = () => obj
  obj.neq = () => obj
  obj.insert = (row) => { onInsert?.(row); return obj }
  obj.update = (row) => { onInsert?.(row); return obj }
  obj.single = () => Promise.resolve(result)
  return obj
}

const invokeMock = vi.fn()
const rpcMock = vi.fn()
let tableResults = {}
let insertedRows = {}

vi.mock('./supabase', () => ({
  supabase: {
    functions: { invoke: (...args) => invokeMock(...args) },
    from: (table) => chainable(tableResults[table], (row) => { insertedRows[table] = row }),
    rpc: (...args) => rpcMock(...args),
  },
}))

// Imported after the mock so email.js's own `import { supabase } from
// './supabase'` resolves to the mocked module above.
const { sendAdminEmail, sendSegmentedBroadcast } = await import('./email')

const ELIGIBLE_A = { id: 'p1', email: 'a@example.com' }
const ELIGIBLE_B = { id: 'p2', email: 'b@example.com' }

beforeEach(() => {
  invokeMock.mockReset()
  // send-broadcast: ready config, then a successful send.
  invokeMock.mockImplementation((name, { body }) => Promise.resolve(
    body.action === 'config' ? { data: { ready: true, missing: [] }, error: null } : { data: { status: 'sent' }, error: null },
  ))
  insertedRows = {}
  tableResults = {
    profiles: { data: [ELIGIBLE_A], error: null },
    admin_broadcasts: { data: { id: 'broadcast-1' }, error: null },
    admin_broadcast_recipients: { data: null, error: null },
  }
})

const sends = () => invokeMock.mock.calls.map(c => c[1].body).filter(b => b.action === 'send')

describe('sendAdminEmail marketing eligibility', () => {
  it('sends only to profiles the server-side query returns as eligible, even if the caller passed more candidates', async () => {
    // Caller (Simple mode or the Students.jsx per-student action) passes
    // two candidate ids, but the profiles re-query -- the real
    // eligibility source of truth -- only returns one (the other is
    // opted out or missing an email, simulated by the mock only
    // returning ELIGIBLE_A regardless of what candidateIds were).
    const result = await sendAdminEmail({
      recipients: [ELIGIBLE_A, { id: 'opted-out-id', email: 'attacker-supplied@example.com' }],
      subject: 'Test', message: 'Hello', senderId: 'admin-1',
    })

    expect(sends()).toEqual([expect.objectContaining({ action: 'send', profileId: 'p1' })])
    expect(invokeMock.mock.calls.every(c => c[0] === 'send-broadcast')).toBe(true)
    expect(result.sent).toBe(1)
    expect(result.skipped).toBe(1)
  })

  it('never sends to the email string a caller supplies for an id the eligibility query does not return', async () => {
    // Even though the caller's candidate object carries a fabricated
    // email, only the DB-fetched eligible row's own email is ever used.
    await sendAdminEmail({
      recipients: [{ id: 'p1', email: 'attacker-controlled@example.com' }],
      subject: 'Test', message: 'Hello', senderId: 'admin-1',
    })
    // The browser sends no address at all: the function reads it from the profile.
    expect(sends().map(b => b.profileId)).toEqual(['p1'])
    expect(JSON.stringify(sends())).not.toContain('attacker-controlled@example.com')
  })

  it('throws and sends nothing when every candidate is opted out or has no email', async () => {
    tableResults.profiles = { data: [], error: null }
    await expect(sendAdminEmail({
      recipients: [{ id: 'opted-out' }],
      subject: 'Test', message: 'Hello', senderId: 'admin-1',
    })).rejects.toThrow(/opted out|no email/i)
    expect(invokeMock).not.toHaveBeenCalled()
  })

  it('records recipient_count as the eligible count, not the original candidate count', async () => {
    tableResults.profiles = { data: [ELIGIBLE_A], error: null }

    await sendAdminEmail({
      recipients: [ELIGIBLE_A, { id: 'opted-out' }],
      subject: 'Test', message: 'Hello', senderId: 'admin-1',
    })

    expect(insertedRows.admin_broadcasts.recipient_count).toBe(1)
    expect(insertedRows.admin_broadcast_recipients).toHaveLength(1)
    expect(insertedRows.admin_broadcast_recipients[0].email).toBe('a@example.com')
  })

  it('sends every remaining eligible recipient when multiple pass eligibility', async () => {
    tableResults.profiles = { data: [ELIGIBLE_A, ELIGIBLE_B], error: null }
    const result = await sendAdminEmail({
      recipients: [ELIGIBLE_A, ELIGIBLE_B],
      subject: 'Test', message: 'Hello', senderId: 'admin-1',
    })
    expect(result.sent).toBe(2)
    expect(result.skipped).toBe(0)
  }, 10000)
})

describe('broadcast delivery protections', () => {
  const ready = { data: { ready: true, missing: [] }, error: null }

  it('sends nothing and writes no history when sending is not configured', async () => {
    invokeMock.mockResolvedValue({ data: { ready: false, missing: ['MARKETING_MAILING_ADDRESS'] }, error: null })
    rpcMock.mockReset()
    await expect(sendAdminEmail({ recipients: [ELIGIBLE_A], subject: 's', message: 'm', senderId: 'a' })).rejects.toThrow(/MARKETING_MAILING_ADDRESS/)
    await expect(sendSegmentedBroadcast({ segmentDefinition: {}, subject: 's', message: 'm' })).rejects.toThrow(/not configured/)
    expect(sends()).toEqual([])
    expect(rpcMock).not.toHaveBeenCalled()
    expect(insertedRows).toEqual({})
  })

  it('records a cooldown skip as not delivered and reports it', async () => {
    invokeMock.mockImplementation((name, { body }) => Promise.resolve(
      body.action === 'config' ? ready : { data: { status: 'skipped', reason: 'cooldown' }, error: null },
    ))
    const result = await sendAdminEmail({ recipients: [ELIGIBLE_A], subject: 's', message: 'm', senderId: 'a' })
    expect(result).toMatchObject({ sent: 0, failed: 0, cooldown: 1 })
    expect(insertedRows.admin_broadcast_recipients[0].delivered).toBe(false)
  })

  it('does not email the same address twice when two profiles share it', async () => {
    tableResults.profiles = { data: [ELIGIBLE_A, { id: 'p9', email: 'A@example.com' }], error: null }
    await sendAdminEmail({ recipients: [ELIGIBLE_A, { id: 'p9' }], subject: 's', message: 'm', senderId: 'a' })
    expect(sends()).toHaveLength(1)
  })

  it('does not retry a refusal, and sends the snapshot rows by profile id', async () => {
    rpcMock.mockReset()
    rpcMock.mockResolvedValue({ data: [{ broadcast_id: 'b', recipient_id: 'r1', profile_id: 'p1', email: 'a@example.com' }], error: null })
    invokeMock.mockImplementation((name, { body }) => Promise.resolve(
      body.action === 'config' ? ready : { data: null, error: { message: 'no', context: { status: 403, json: async () => ({ error: 'Administrator access required' }) } } },
    ))
    const result = await sendSegmentedBroadcast({ segmentDefinition: {}, subject: 's', message: 'm' })
    expect(sends()).toEqual([expect.objectContaining({ profileId: 'p1' })])
    expect(result).toMatchObject({ sent: 0, failed: 1, eligibleCount: 1 })
  })
})
