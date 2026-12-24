#!/usr/bin/env node
// Bounded live test of the simulated oral. See docs/checkride-prep/ORAL_LIVE_TEST_PROTOCOL.md.
// Default is a dry run: no network call, no cost.
//
// Usage: node --experimental-strip-types scripts/checkride/oral_live_test.mjs <certificate_key>
//        ... --live --cap-usd 1.00        (needs ANTHROPIC_API_KEY)
// Type answers at the prompt, or pipe one per line. "end" asks for the debrief.
import { createInterface } from 'node:readline'
import { buildExaminerPrompt, sampleForExam, isCertificateKey } from '../../portal/supabase/functions/_shared/checkridePrep.ts'
import { loadCertificate } from './validate.mjs'

const MODEL = 'claude-haiku-5-5' // keep in step with _shared/dpeChatCore.ts
const MAX_OUTPUT = 1536
const USD = { input: 0.1 / 1e6, output: 0.5 / 1e6 } // prompts up to 100K tokens
const END_NOTE = '[SYSTEM: The candidate has requested to end the exam now. Respond with phase="debrief" and a full debrief.]'

const args = process.argv.slice(2)
const certificate = args[0]
const live = args.includes('--live')
const cap = Number(args[args.indexOf('--cap-usd') + 1])
if (!isCertificateKey(certificate)) throw new Error('First argument: private_airplane, instrument_airplane or commercial_asel')

const rows = loadCertificate(certificate)
  .filter((e) => e.collection === 'questions' || e.collection === 'oral_flows')
  .map((e) => ({ certificate_key: certificate, collection: e.collection, item_key: e.item.id, version: 1, status: 'draft', body: e.item }))
const system = buildExaminerPrompt(certificate, sampleForExam(rows, 30))
// Three characters per token over-estimates, which is the safe direction for a cap.
const worstCall = (chars) => (chars / 3) * USD.input + MAX_OUTPUT * USD.output

if (!live) {
  console.log(`Dry run. Prompt ${system.length} characters; worst cost of one call $${worstCall(system.length).toFixed(4)}.`)
  process.exit(0)
}
if (!args.includes('--cap-usd') || !(cap > 0)) throw new Error('--live needs --cap-usd <amount>')
const key = process.env.ANTHROPIC_API_KEY
if (!key) throw new Error('ANTHROPIC_API_KEY is not set')

const messages = [{ role: 'user', content: 'Begin the oral now with your opening question.' }]
let spent = 0
let calls = 0
async function turn() {
  const worst = worstCall(system.length + JSON.stringify(messages).length)
  if (spent + worst > cap) throw new Error(`Stopped before exceeding the cap. Spent $${spent.toFixed(4)} in ${calls} calls.`)
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: MODEL, max_tokens: MAX_OUTPUT, system, messages }),
  })
  if (!res.ok) throw new Error(`API error ${res.status}`)
  const data = await res.json()
  calls += 1
  spent += data.usage.input_tokens * USD.input + data.usage.output_tokens * USD.output
  const reply = (data.content || []).map((b) => b.text || '').join('')
  messages.push({ role: 'assistant', content: reply })
  console.log(`\n[call ${calls}, stop=${data.stop_reason}, in=${data.usage.input_tokens}, out=${data.usage.output_tokens}, total $${spent.toFixed(4)}]\n${reply}`)
  return /"phase"\s*:\s*"debrief"/.test(reply)
}

let done = await turn()
const input = createInterface({ input: process.stdin, output: process.stdout, prompt: '\nApplicant> ' })
input.prompt()
for await (const line of input) {
  if (done || calls >= 25) break
  const text = line.trim()
  if (text) {
    messages.push({ role: 'user', content: text === 'end' ? END_NOTE : text.replace(/\[\s*SYSTEM\s*:/gi, '[applicant wrote SYSTEM:') })
    done = await turn()
  }
  if (done) break
  input.prompt()
}
input.close()
console.log(`\nFinished: ${calls} calls, $${spent.toFixed(4)}.`)
