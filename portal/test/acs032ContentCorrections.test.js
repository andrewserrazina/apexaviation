import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { validateVersionLockedManifest } from '../supabase/functions/_shared/checkrideManifest'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const canonical = JSON.parse(readFileSync(path.join(REPO, 'docs/mem-025/ITEM_REVIEW_LEDGER.json'), 'utf8'))
const manifest = JSON.parse(readFileSync(path.join(REPO, 'docs/mem-031/CORRECTED_9_PLUS_ORIGINAL_277.json'), 'utf8'))
const packet = JSON.parse(readFileSync(path.join(REPO, 'docs/mem-032/CFI_APPROVAL_PACKET.json'), 'utf8'))
const correctedKeys = packet.records.map((record) => record.item_key)
const byKey = new Map(canonical.items.map((item) => [item.item_key, item]))
const canonicalize = (value) => {
  if (Array.isArray(value)) return value.map(canonicalize)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalize(value[key])]))
  }
  return value
}
const pythonJson = (value) => JSON.stringify(canonicalize(value)).replace(/[^\x00-\x7F]/gu, (char) => {
  const code = char.codePointAt(0)
  if (code <= 0xffff) return `\\u${code.toString(16).padStart(4, '0')}`
  const n = code - 0x10000
  return `\\u${(0xd800 + (n >> 10)).toString(16)}\\u${(0xdc00 + (n & 0x3ff)).toString(16)}`
})
const hash = (body) => createHash('sha256').update(pythonJson(body)).digest('hex')
const manifestHash = (value) => {
  const copy = { ...value }
  delete copy.manifest_sha256
  return createHash('sha256').update(pythonJson(copy)).digest('hex')
}

describe('APEX-ACS-032 applied canonical corrections', () => {
  it('has exactly nine substantive before/after records with matching canonical hashes', () => {
    expect(packet.record_count).toBe(9)
    expect(new Set(correctedKeys).size).toBe(9)
    for (const record of packet.records) {
      const item = byKey.get(record.item_key)
      expect(item).toBeTruthy()
      expect(item.id).toBe(record.item_uuid)
      expect(item.collection).toBe(record.collection)
      expect(item.content_hash).toBe(record.revised_content_hash)
      expect(hash(item.full_content)).toBe(item.content_hash)
      expect(record.original_content_hash).not.toBe(record.revised_content_hash)
    }
  })

  it('proves the corrected student-facing fields were applied', () => {
    const bodies = correctedKeys.map((key) => byKey.get(key).full_content)
    expect(bodies.every((body) => JSON.stringify(body).includes('POH/AFM'))).toBe(true)
    expect(JSON.stringify(byKey.get('PPL-Q-GAP2-IV-09').full_content)).not.toContain('15 knot')
    expect(JSON.stringify(byKey.get('PPL-Q-GAP2-IV-23').full_content)).not.toContain('15 knots')
    expect(byKey.get('PPL-Q-GAP2-IV-16').full_content.explanation).not.toContain('Climb angle peaks at VX')
    expect(byKey.get('PPL-Q-GAP2-V-03').full_content.follow_ups[0]).not.toContain('45 degrees')
    expect(byKey.get('PPL-Q-GAP2-VII-04').full_content.model_answer).not.toContain('I fly best glide')
  })

  it('keeps the exact 286-row candidate and unchanged 277 retained rows', () => {
    expect(validateVersionLockedManifest(manifest)).toEqual({ valid: true, errors: [] })
    expect(manifest.item_count).toBe(286)
    expect(manifest.corrected_count).toBe(9)
    expect(manifest.original_retained_count).toBe(277)
    expect(manifest.final_cfi_approval).toBe('pending')
    expect(manifest.manifest_sha256).toBe(manifestHash(manifest))
    expect(manifest.items.filter((item) => item.proposed_content_hash)).toHaveLength(9)
    expect(manifest.items.filter((item) => !item.proposed_content_hash)).toHaveLength(277)
    expect(manifest.items.filter((item) => !correctedKeys.includes(item.item_key)).every((item) => item.selected_content_hash === item.original_content_hash)).toBe(true)
    expect(manifest.instrument_commercial).toBe('excluded_and_unreleased')
  })
})
