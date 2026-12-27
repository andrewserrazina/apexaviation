import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import readline from 'node:readline'
import { createClient } from '@supabase/supabase-js'

const root = path.resolve(process.cwd(), '..')
const manifestPath = path.join(root, 'docs/mem-034/CORRECTED_9_PLUS_ORIGINAL_277_RELEASE.json')
const manifestBytes = await fs.readFile(manifestPath)
const manifestSha = crypto.createHash('sha256').update(manifestBytes).digest('hex')
const expectedManifestSha = '1e642053710d5cd79adefa7be792787fc068ac6c07ec123c5d5b0241b4621b7d'
if (manifestSha !== expectedManifestSha) throw new Error(`manifest SHA mismatch: ${manifestSha}`)
const manifest = JSON.parse(manifestBytes)
if (manifest.items?.length !== 286) throw new Error('manifest must contain exactly 286 items')
const itemIds = manifest.items.map((item) => item.item_uuid)
if (new Set(itemIds).size !== 286) throw new Error('manifest UUIDs are not unique')

function ask(question, { hidden = false } = {}) {
  if (!hidden) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
    return new Promise((resolve) => rl.question(question, (answer) => { rl.close(); resolve(answer.trim()) }))
  }
  return new Promise((resolve, reject) => {
    const stdin = process.stdin
    const stdout = process.stdout
    stdout.write(question)
    let value = ''
    const onData = (chunk) => {
      for (const char of chunk.toString()) {
        if (char === '\r' || char === '\n') {
          stdin.setRawMode(false)
          stdin.pause()
          stdin.removeListener('data', onData)
          stdout.write('\n')
          resolve(value)
          return
        }
        if (char === '\u0003') { stdin.setRawMode(false); stdin.pause(); reject(new Error('authentication cancelled')); return }
        if (char === '\u007f') { value = value.slice(0, -1); continue }
        value += char
      }
    }
    stdin.resume()
    stdin.setRawMode(true)
    stdin.on('data', onData)
  })
}

const url = process.env.VITE_SUPABASE_URL || await ask('Supabase URL: ')
const anonKey = process.env.VITE_SUPABASE_ANON_KEY || await ask('Supabase publishable/anon key: ')
const email = await ask('Apex administrator email: ')
const password = await ask('Apex administrator password: ', { hidden: true })
const supabase = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })

const { data: auth, error: authError } = await supabase.auth.signInWithPassword({ email, password })
if (authError || !auth.session || !auth.user) throw new Error(`authenticated sign-in failed: ${authError?.message || 'no session returned'}`)
console.log(`Authenticated administrator session established for user ${auth.user.id}`)

const notes = 'APEX-ACS-034 approved release promotion'
for (const [index, itemId] of itemIds.entries()) {
  const first = await supabase.rpc('review_checkride_content', { p_item_id: itemId, p_decision: 'in_review', p_notes: notes })
  if (first.error) throw new Error(`in_review failed for item ${index + 1} (${itemId}): ${first.error.message}`)
  const second = await supabase.rpc('review_checkride_content', { p_item_id: itemId, p_decision: 'approved', p_notes: notes })
  if (second.error) throw new Error(`approved failed for item ${index + 1} (${itemId}): ${second.error.message}`)
  if ((index + 1) % 25 === 0 || index === itemIds.length - 1) console.log(`RPC approvals: ${index + 1}/286`)
}

const { data: rows, error: rowsError } = await supabase
  .from('checkride_content_items')
  .select('id,item_key,version,content_hash,status,reviewed_by,reviewed_at')
  .in('id', itemIds)
if (rowsError) throw new Error(`content readback failed: ${rowsError.message}`)
const byId = new Map((rows || []).map((row) => [row.id, row]))
const bad = manifest.items.filter((item) => {
  const row = byId.get(item.item_uuid)
  return !row || row.item_key !== item.item_key || row.version !== item.version || row.content_hash !== item.selected_content_hash || row.status !== 'approved' || !row.reviewed_by || !row.reviewed_at
})
if (bad.length) throw new Error(`content integrity readback failed for ${bad.length} item(s)`)

const { data: events, error: eventsError } = await supabase
  .from('checkride_content_review_events')
  .select('item_id,from_status,to_status,actor_id,notes,created_at')
  .in('item_id', itemIds)
  .in('to_status', ['in_review', 'approved'])
if (eventsError) throw new Error(`review audit readback failed: ${eventsError.message}`)
const eventKeys = new Set((events || []).map((event) => `${event.item_id}:${event.to_status}`))
const missingEvents = itemIds.flatMap((id) => ['in_review', 'approved'].filter((status) => !eventKeys.has(`${id}:${status}`)))
if (missingEvents.length || (events || []).length !== 572) throw new Error(`review audit readback failed: expected 572 events, received ${(events || []).length}, missing ${missingEvents.length}`)
const actorIds = new Set((events || []).map((event) => event.actor_id).filter(Boolean))
if (actorIds.size !== 1 || !actorIds.has(auth.user.id)) throw new Error('review audit actor mismatch')

console.log(JSON.stringify({ approved_items: rows.length, review_events: events.length, review_actor: auth.user.id }))
await supabase.auth.signOut({ scope: 'local' })
