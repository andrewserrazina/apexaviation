// Runs the whole send-lifecycle-emails handler against an in-memory
// database. The function is a Deno module with remote imports, so its
// types are stripped and its imports are supplied as arguments.
import * as vite from 'vite'
import { fetchAll, loadMemberData } from '../../supabase/functions/send-lifecycle-emails/memberData.ts'

const transform = vite.transformWithOxc ?? vite.transformWithEsbuild

const COLUMNS = {
  // Only the tables where selecting a column that does not exist has
  // already caused a bug.
  portal_question_progress: ['profile_id', 'question_id', 'viewed_count', 'answered_count', 'completed', 'favorited', 'first_viewed_at', 'last_viewed_at', 'updated_at'],
}

export function fakeSupabase(tables, { failTable, rowLimit = 1000 } = {}) {
  const requests = []
  const sent = []
  let nextId = 0

  function from(table) {
    const rows = (tables[table] ??= [])
    const filters = []
    const order = []
    let action = 'select'
    let payload, columns, range, limit, single

    const builder = {
      select(c) { columns = c; return builder },
      insert(p) { action = 'insert'; payload = p; return builder },
      update(p) { action = 'update'; payload = p; return builder },
      delete() { action = 'delete'; return builder },
      eq(c, v) { filters.push(r => r[c] === v); return builder },
      in(c, v) { filters.push(r => v.includes(r[c])); return builder },
      is(c, v) { filters.push(r => (r[c] ?? null) === v); return builder },
      not(c, op, v) { filters.push(r => (r[c] ?? null) !== v); return builder },
      gte(c, v) { filters.push(r => r[c] >= v); return builder },
      lte(c, v) { filters.push(r => r[c] <= v); return builder },
      lt(c, v) { filters.push(r => r[c] < v); return builder },
      gt(c, v) { filters.push(r => r[c] > v); return builder },
      ilike(c, v) { filters.push(r => String(r[c]).toLowerCase() === v.replace(/\\(.)/g, '$1').toLowerCase()); return builder },
      or(expr) {
        const tests = expr.split(',').map(part => {
          const [c, op, v] = part.split('.')
          return r => (op === 'gt' ? r[c] > Number(v) : String(r[c]) === v)
        })
        filters.push(r => tests.some(t => t(r)))
        return builder
      },
      order(c, o) { order.push([c, o?.ascending === false ? -1 : 1]); return builder },
      range(a, b) { range = [a, b]; return builder },
      limit(n) { limit = n; return builder },
      single() { single = true; return builder },
      maybeSingle() { single = true; return builder },
      then(resolve, reject) { return Promise.resolve(run()).then(resolve, reject) },
    }

    function run() {
      requests.push({ table, action })
      if (table === failTable) return { data: null, error: { message: 'boom' } }
      const unknown = COLUMNS[table] && action === 'select' && columns?.split(',').find(c => !COLUMNS[table].includes(c.trim()))
      if (unknown) return { data: null, error: { code: '42703', message: `column ${unknown} does not exist` } }

      if (action === 'insert') {
        const row = { id: `new-${++nextId}`, ...payload }
        if (table === 'portal_email_log') row.sent_at ??= new Date().toISOString()
        const duplicate =
          (table === 'portal_milestone_emails' && rows.some(r => r.profile_id === row.profile_id && r.milestone_key === row.milestone_key)) ||
          (table === 'portal_email_log' && row.email_type.startsWith('weak_area_') && rows.some(r => r.profile_id === row.profile_id && r.email_type === row.email_type))
        if (duplicate) return { data: null, error: { code: '23505', message: 'duplicate' } }
        rows.push(row)
        return { data: single ? row : [row], error: null }
      }

      let found = rows.filter(r => filters.every(f => f(r)))
      if (action === 'update') { found.forEach(r => Object.assign(r, payload)); return { data: found, error: null } }
      if (action === 'delete') { tables[table] = rows.filter(r => !found.includes(r)); return { data: found, error: null } }

      for (const [c, direction] of [...order].reverse()) found = [...found].sort((a, b) => (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * direction)
      if (range) found = found.slice(range[0], range[1] + 1)
      found = found.slice(0, Math.min(limit ?? rowLimit, rowLimit))
      return { data: single ? (found[0] ?? null) : found, error: null }
    }

    return builder
  }

  return {
    from,
    rpc: async name => {
      requests.push({ table: name, action: 'rpc' })
      if (name === 'claim_marketing_recipient_slot') return { data: true, error: null }
      if (name === 'get_checkride_prep_pricing') return { data: [{ tier: 'standard', amount_cents: 2900, founding_seats_remaining: 0, launch_expires_at: null }], error: null }
      return { data: null, error: null }
    },
    functions: { invoke: async (_name, { body }) => { sent.push({ to: body.to, subject: body.subject }); return { error: null } } },
    auth: { admin: { generateLink: async () => ({ data: { properties: { action_link: 'https://example.test/link' } }, error: null }) } },
    requests,
    sent,
    tables,
  }
}

export async function runLifecycle(source, supabase, env = {}) {
  const values = {
    SUPABASE_URL: 'https://example.test',
    SUPABASE_SERVICE_ROLE_KEY: 'test-key',
    LIFECYCLE_CRON_SECRET: 'cron',
    ...env,
  }
  const { code } = await transform(source.replace(/^import .*$/gm, ''), 'index.ts', { lang: 'ts' })
  let handler
  new Function('serve', 'createClient', 'Deno', 'fetchAll', 'loadMemberData', code)(
    h => { handler = h },
    () => supabase,
    { env: { get: name => values[name] } },
    fetchAll,
    loadMemberData,
  )
  const response = await handler(new Request('https://example.test', { method: 'POST', headers: { 'X-Lifecycle-Cron-Secret': 'cron' }, body: '{}' }))
  return response.json()
}
