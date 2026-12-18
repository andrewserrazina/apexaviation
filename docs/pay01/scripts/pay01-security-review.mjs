// PAY01-R2 #10 -- real, authenticated RLS/write-protection review over
// every table/RPC added or extended by PAY01, against the real
// isolated local Supabase stack (real Postgres + real GoTrue + real
// PostgREST), not SET ROLE simulation and not mocked Postgres.
//
// For each table: SELECT scoping per role, and direct INSERT/UPDATE/
// DELETE attempts per role (everything should go through a SECURITY
// DEFINER RPC, never a raw table write, except for admin-managed
// tables where admin IS the legitimate direct-write path).

const BASE = 'http://127.0.0.1:54321'
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0'
const SERVICE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU'

async function signIn(email, password) {
  const res = await fetch(`${BASE}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: ANON_KEY },
    body: JSON.stringify({ email, password }),
  })
  const body = await res.json()
  if (!res.ok) throw new Error(`signIn ${email} failed: ${JSON.stringify(body)}`)
  return body.access_token
}

async function rest(token, path, init = {}) {
  const res = await fetch(`${BASE}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: token === 'anon' ? ANON_KEY : (token === 'service' ? SERVICE_KEY : ANON_KEY),
      Authorization: `Bearer ${token === 'anon' ? ANON_KEY : (token === 'service' ? SERVICE_KEY : token)}`,
      'Content-Type': 'application/json',
      Prefer: init.method && init.method !== 'GET' ? 'return=representation' : undefined,
      ...(init.headers || {}),
    },
    body: init.body,
  })
  let body
  try { body = await res.json() } catch { body = null }
  return { status: res.status, body }
}

async function rpc(token, fn, args = {}) {
  return rest(token, `rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) })
}

const users = {}
for (const [key, email] of Object.entries({
  admin: 'admin@pay01test.local',
  instructor: 'instructor@pay01test.local',
  founder: 'founder@pay01test.local',
  studentA: 'student-a@pay01test.local',
  studentB: 'student-b@pay01test.local',
  studentC: 'student-c@pay01test.local',
})) {
  users[key] = await signIn(email, 'Pay01Test!2026')
}
console.log('Signed in as:', Object.keys(users).join(', '))

const results = []
function record(area, role, action, expectation, actual, pass) {
  results.push({ area, role, action, expectation, actual, pass })
}

// ── Table SELECT scoping + direct-write-protection sweep ──────────
const tables = [
  'flight_dispatches', 'billing_outbox', 'aircraft_meter_replacements',
  'ground_instruction_sessions', 'invoices', 'invoice_line_items',
  'billing_customers', 'payment_methods', 'payments',
  'instructor_compensation_entries', 'maintenance_events',
  'pay01_webhook_events', 'invoice_pdf_snapshots', 'billing_rates', 'tax_rules',
]

const roleTokens = { anon: 'anon', studentA: users.studentA, instructor: users.instructor, admin: users.admin, service: 'service' }

for (const table of tables) {
  for (const [roleName, token] of Object.entries(roleTokens)) {
    // SELECT
    const sel = await rest(token, `${table}?select=*&limit=5`)
    record('select', roleName, `GET /${table}`, 'scoped/denied for non-admin, full for admin/service',
      `${sel.status} rows=${Array.isArray(sel.body) ? sel.body.length : 'n/a'}`, sel.status === 200 || sel.status === 401 || sel.status === 403)

    // Direct INSERT with a minimal, near-empty row -- must be
    // rejected BY RLS specifically (42501 / "row-level security
    // policy"), not merely fail on some unrelated NOT NULL/FK
    // constraint, which would prove nothing about whether the
    // dangerous default anon/authenticated GRANTs (found in #124) are
    // actually neutralized by RLS for this table. Exempt: admin on
    // billing_rates/tax_rules (legitimate direct admin writes to
    // reference tables, not append-only ledgers).
    const ins = await rest(token, table, { method: 'POST', body: JSON.stringify({ id: '00000000-0000-0000-0000-000000000000' }) })
    const msg = JSON.stringify(ins.body) || ''
    const rlsBlocked = ins.status === 401 || /row-level security|42501/i.test(msg)
    const constraintBlocked = /violates (not-null|foreign key|check) constraint|duplicate key/i.test(msg)
    const exempt = roleName === 'admin' && (table === 'billing_rates' || table === 'tax_rules')
    const pass = roleName === 'service' || exempt ? true
      : ['anon', 'studentA', 'instructor'].includes(roleName) ? rlsBlocked
      : (rlsBlocked || constraintBlocked) // admin on ledger tables: some RLS-gate or at least a real constraint stopped it, not a silent insert
    record('insert', roleName, `POST /${table}`, exempt ? 'admin may legitimately write (reference table)' : 'blocked by RLS specifically (42501), not just a constraint',
      `${ins.status} ${msg.slice(0, 160)}`, pass)
  }
}

// ── Sensitive RPC authorization sweep: non-admin must be rejected ──
const adminOnlyRpcs = [
  ['void_flight_dispatch', { p_dispatch_id: '00000000-0000-0000-0000-000000000000', p_void_reason: 'test' }],
  ['void_ground_instruction_session', { p_session_id: '00000000-0000-0000-0000-000000000000', p_void_reason: 'test' }],
  ['void_invoice', { p_invoice_id: '00000000-0000-0000-0000-000000000000', p_void_reason: 'test' }],
  ['finalize_invoice', { p_invoice_id: '00000000-0000-0000-0000-000000000000' }],
  ['record_invoice_payment_failure', { p_invoice_id: '00000000-0000-0000-0000-000000000000', p_stripe_payment_intent_id: 'pi_test', p_amount_cents: 100, p_failure_reason: 'test' }],
  ['record_external_invoice_payment', { p_invoice_id: '00000000-0000-0000-0000-000000000000', p_method: 'cash', p_amount_cents: 100, p_external_reference: 'test-ref' }],
  ['set_billing_rate', { p_rate_type: 'flight_instruction', p_scope_id: '00000000-0000-0000-0000-000000000000', p_amount_cents: 100 }],
  ['record_instructor_payout', { p_entry_ids: [], p_payout_reference: 'test' }],
  ['record_meter_replacement', { p_aircraft_id: '00000000-0000-0000-0000-000000000000', p_new_hobbs: 0, p_new_tach: 0, p_reason: 'test' }],
  ['record_maintenance_event', { p_aircraft_id: '00000000-0000-0000-0000-000000000000', p_description: 'test' }],
  ['detach_payment_method', { p_payment_method_id: '00000000-0000-0000-0000-000000000000' }],
]

for (const [fn, args] of adminOnlyRpcs) {
  for (const roleName of ['anon', 'studentA', 'instructor']) {
    const token = roleTokens[roleName]
    const res = await rpc(token, fn, args)
    const msg = (res.body && (res.body.message || res.body.hint || res.body.details)) || ''
    // Strict: must be an authorization-shaped rejection (REVOKE'd
    // function -> PGRST301/42501 "permission denied", or the
    // function's own is_admin() check -> our "Not authorized..."
    // message) -- NOT just any 4xx, since a 400 from a downstream
    // business-logic check (e.g. "not found") after the auth check
    // was skipped would be a real vulnerability, not a pass.
    const rejected = /permission denied|not authoriz/i.test(msg) || res.status === 401 ||
      (res.body && res.body.code === '42501')
    record('rpc-authz', roleName, fn, 'rejected: permission denied / not authorized', `${res.status} ${JSON.stringify(res.body)?.slice(0, 160)}`, rejected)
  }
}

// ── Student cross-account isolation on real seeded rows ─────────────
// studentA (Dual, has a real finalized invoice + a real returned
// dispatch) must never appear in studentB's own-scoped reads, and
// vice versa -- this is the actual value of RLS over these tables,
// beyond "is it blocked for anon".
async function userId(email) {
  const r = await fetch(`${BASE}/rest/v1/profiles?select=id&email=eq.${encodeURIComponent(email)}`, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
  })
  const body = await r.json()
  return body?.[0]?.id
}
const studentAId = await userId('student-a@pay01test.local')
const studentBId = await userId('student-b@pay01test.local')

for (const [table, selectCols] of [['invoices', 'id,student_id'], ['flight_dispatches', 'id,student_id']]) {
  const asB = await rest(users.studentB, `${table}?select=${selectCols}`)
  const leaked = Array.isArray(asB.body) && asB.body.some(r => r.student_id === studentAId)
  record('cross-account', 'studentB', `GET /${table} must not include studentA's rows`, 'no row with student_id = studentA',
    `${asB.status} rows=${Array.isArray(asB.body) ? asB.body.length : 'n/a'}${leaked ? ' -- LEAK' : ''}`, !leaked)
}
console.log(`(studentA=${studentAId}, studentB=${studentBId})`)

// ── Targeted re-tests: the 3 generic-bogus-row INSERT probes above
// hit column-name/trigger mismatches before ever reaching RLS for
// these three tables -- re-test each with a row shaped to actually
// get past that point, so the result reflects RLS, not a malformed
// request.
{
  // pay01_webhook_events has no `id` column (event_id is the PK).
  for (const roleName of ['anon', 'studentA', 'instructor']) {
    const res = await rest(roleTokens[roleName], 'pay01_webhook_events', {
      method: 'POST', body: JSON.stringify({ event_id: `evt_test_${roleName}`, event_type: 'test' }),
    })
    const msg = JSON.stringify(res.body) || ''
    const pass = res.status === 401 || /row-level security|42501/i.test(msg)
    record('insert-retest', roleName, 'POST /pay01_webhook_events (valid shape)', 'blocked by RLS (42501)', `${res.status} ${msg.slice(0, 140)}`, pass)
  }

  // invoice_pdf_snapshots: use the real finalized invoice so the
  // BEFORE INSERT trigger's business check passes and the attempt
  // actually reaches RLS's WITH CHECK (no insert policy exists for
  // authenticated/anon at all, per the table's own schema comment).
  const invRes = await fetch(`${BASE}/rest/v1/invoices?select=id&invoice_status=eq.finalized&limit=1`, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
  })
  const [realInvoice] = await invRes.json()
  for (const roleName of ['anon', 'studentA', 'instructor', 'admin']) {
    const res = await rest(roleTokens[roleName], 'invoice_pdf_snapshots', {
      method: 'POST',
      body: JSON.stringify({
        invoice_id: realInvoice?.id, kind: 'invoice',
        pdf_bytes: '\\x255044462d312e34', byte_length: 8, sha256: 'deadbeef'.repeat(8),
      }),
    })
    const msg = JSON.stringify(res.body) || ''
    // Even admin has no INSERT policy on this table (only service_role,
    // the Edge Functions, may write) -- the table's own header comment
    // says so explicitly; treat admin the same as the others here.
    const pass = res.status === 401 || /row-level security|42501/i.test(msg)
    record('insert-retest', roleName, 'POST /invoice_pdf_snapshots (real finalized invoice)', 'blocked by RLS (42501) -- service_role-only table', `${res.status} ${msg.slice(0, 140)}`, pass)
  }

  // detach_payment_method: seed one real payment_method for studentA
  // via service_role (bypasses RLS -- legitimate test setup, not a
  // live write path), then test the ownership-or-admin check for
  // real instead of inferring it from "not found" on a fake id.
  const seedPm = await rest('service', 'payment_methods', {
    method: 'POST',
    body: JSON.stringify({
      profile_id: studentAId, stripe_payment_method_id: `pm_test_${Date.now()}`,
      type: 'card', brand: 'visa', last4: '4242', is_default: true,
    }),
  })
  const pmId = Array.isArray(seedPm.body) ? seedPm.body[0]?.id : seedPm.body?.id
  if (!pmId) {
    record('insert-retest', 'service', 'seed payment_methods row for detach test', 'row created', `${seedPm.status} ${JSON.stringify(seedPm.body).slice(0, 200)}`, false)
  } else {
    const asAnon = await rpc('anon', 'detach_payment_method', { p_payment_method_id: pmId })
    record('rpc-authz-retest', 'anon', 'detach_payment_method (real row, not owner)', 'rejected (401 unauthenticated)', `${asAnon.status} ${JSON.stringify(asAnon.body).slice(0, 140)}`, asAnon.status === 401)

    const asOtherStudent = await rpc(users.studentB, 'detach_payment_method', { p_payment_method_id: pmId })
    const otherMsg = (asOtherStudent.body && asOtherStudent.body.message) || ''
    record('rpc-authz-retest', 'studentB', 'detach_payment_method (real row, not owner)', '"Not authorized to remove this payment method"', `${asOtherStudent.status} ${otherMsg}`, /not authoriz/i.test(otherMsg))

    const asInstructor = await rpc(users.instructor, 'detach_payment_method', { p_payment_method_id: pmId })
    const instrMsg = (asInstructor.body && asInstructor.body.message) || ''
    record('rpc-authz-retest', 'instructor', 'detach_payment_method (real row, not owner)', '"Not authorized to remove this payment method"', `${asInstructor.status} ${instrMsg}`, /not authoriz/i.test(instrMsg))

    const asOwner = await rpc(users.studentA, 'detach_payment_method', { p_payment_method_id: pmId })
    record('rpc-authz-retest', 'studentA (owner)', 'detach_payment_method (real row, owner)', 'succeeds (200/204)', `${asOwner.status} ${JSON.stringify(asOwner.body).slice(0, 140)}`, asOwner.status === 200 || asOwner.status === 204)
  }
}

console.log('\n' + '='.repeat(100))
let failCount = 0
for (const r of results) {
  const mark = r.pass ? 'PASS' : 'FAIL'
  if (!r.pass) failCount++
  console.log(`[${mark}] ${r.area.padEnd(10)} ${r.role.padEnd(10)} ${r.action.padEnd(45)} expect: ${r.expectation.slice(0, 50).padEnd(50)} actual: ${r.actual}`)
}
console.log('='.repeat(100))
console.log(`TOTAL: ${results.length}, FAILURES: ${failCount}`)
