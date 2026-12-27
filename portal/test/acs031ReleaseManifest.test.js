import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import {
  filterVersionLockedItems,
  loadApprovedPrivatePilotManifest,
  validateVersionLockedManifest,
} from '../supabase/functions/_shared/checkrideManifest'
import { decideAccess } from '../supabase/functions/_shared/checkridePrep'
import { PRIVATE_PILOT_RELEASE_MANIFEST } from '../supabase/functions/checkride-prep/privatePilotReleaseManifest'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const manifest = JSON.parse(readFileSync(path.join(REPO, 'docs/mem-031/CORRECTED_9_PLUS_ORIGINAL_277.json'), 'utf8'))
const approvedManifest = JSON.parse(readFileSync(path.join(REPO, 'docs/mem-034/CORRECTED_9_PLUS_ORIGINAL_277_RELEASE.json'), 'utf8'))
const row = (item_key, version, content_hash, extra = {}) => ({
  certificate_key: 'private_airplane', collection: 'questions', item_key, version, content_hash,
  status: 'approved', body: { question: item_key }, ...extra,
})

describe('APEX-ACS-031 candidate manifest', () => {
  it('is exactly 286 version-locked Private Pilot rows with nine corrections and pending CFI approval', () => {
    expect(validateVersionLockedManifest(manifest)).toEqual({ valid: true, errors: [] })
    expect(manifest.item_count).toBe(286)
    expect(manifest.corrected_count).toBe(9)
    expect(manifest.original_retained_count).toBe(277)
    expect(manifest.final_cfi_approval).toBe('pending')
    expect(manifest.items.every((item) => item.final_cfi_approval === 'pending')).toBe(true)
  })

  it('keeps original and proposed hashes while selecting corrected nine plus original 277', () => {
    const corrected = manifest.items.filter((item) => item.proposed_content_hash)
    const retained = manifest.items.filter((item) => !item.proposed_content_hash)
    expect(corrected).toHaveLength(9)
    expect(retained).toHaveLength(277)
    expect(corrected.every((item) => item.selected_content_hash === item.proposed_content_hash)).toBe(true)
    expect(retained.every((item) => item.selected_content_hash === item.original_content_hash)).toBe(true)
    expect(corrected.every((item) => item.original_content_hash !== item.proposed_content_hash)).toBe(true)
  })

  it('returns only exact item, version, hash and approved status matches', () => {
    const selected = manifest.items.slice(0, 2).map((item) => ({
      item_key: item.item_key, version: item.version, selected_content_hash: item.selected_content_hash,
    }))
    const rows = [
      row(selected[0].item_key, selected[0].version, selected[0].selected_content_hash),
      row(selected[0].item_key, selected[0].version + 1, selected[0].selected_content_hash),
      row(selected[1].item_key, selected[1].version, selected[1].selected_content_hash, { status: 'draft' }),
      row(selected[1].item_key, selected[1].version, selected[1].selected_content_hash),
      row('IRA-Q-1', 1, selected[0].selected_content_hash),
    ]
    expect(filterVersionLockedItems(rows, selected, 'private_airplane')).toHaveLength(2)
    expect(filterVersionLockedItems(rows, selected, 'private_airplane').map((item) => item.item_key)).toEqual(selected.map((item) => item.item_key))
  })

  it('keeps Private Pilot access server-authoritative and excludes unreleased other certificates', () => {
    expect(decideAccess({ certificateKey: 'private_airplane', isAdmin: false, isPublic: true, privatePilotUnlocked: true, activeEntitlements: [] }))
      .toEqual({ allowed: true, preview: false })
    for (const certificateKey of ['instrument_airplane', 'commercial_asel']) {
      expect(decideAccess({ certificateKey, isAdmin: false, isPublic: false, privatePilotUnlocked: true, activeEntitlements: [certificateKey] }))
        .toEqual({ allowed: false, reason: 'not_released' })
    }
  })

  it('loads a production-approved release manifest through the production path', () => {
    expect(loadApprovedPrivatePilotManifest(JSON.stringify(approvedManifest))).toEqual(approvedManifest)
    expect(new Set(approvedManifest.items.map((item) => item.item_uuid)).size).toBe(286)
    expect(approvedManifest.approval_provenance.approved_candidate_manifest_sha256).toBe(manifest.manifest_sha256)
    expect(approvedManifest.items.map((item) => [item.item_key, item.item_uuid, item.version, item.selected_content_hash]))
      .toEqual(manifest.items.map((item) => [item.item_key, item.item_uuid, item.version, item.selected_content_hash]))
  })

  it('rejects the pending candidate manifest through the production path', () => {
    expect(loadApprovedPrivatePilotManifest(JSON.stringify(manifest))).toBeNull()
  })

  it('bundles the approved release manifest as an immutable 286-item build dependency', () => {
    expect(PRIVATE_PILOT_RELEASE_MANIFEST).toEqual(approvedManifest)
    expect(PRIVATE_PILOT_RELEASE_MANIFEST.items).toHaveLength(286)
    expect(PRIVATE_PILOT_RELEASE_MANIFEST.manifest_sha256).toBe('41d96c28b97282cab59e4f1ab4590406e6d73849d84ed1c3f2f78e56423ef5dd')
  })

  it('rejects an approved manifest with a changed identity or selected hash', () => {
    const wrongIdentity = structuredClone(approvedManifest)
    wrongIdentity.items[0].item_uuid = '00000000-0000-0000-0000-000000000000'
    expect(loadApprovedPrivatePilotManifest(JSON.stringify(wrongIdentity))).toBeNull()

    const wrongHash = structuredClone(approvedManifest)
    wrongHash.items[0].selected_content_hash = '0'.repeat(64)
    expect(loadApprovedPrivatePilotManifest(JSON.stringify(wrongHash))).toBeNull()
  })

  it('rejects a structurally valid release manifest with an unapproved artifact digest or provenance', () => {
    const wrongDigest = structuredClone(approvedManifest)
    wrongDigest.manifest_sha256 = '0'.repeat(64)
    expect(loadApprovedPrivatePilotManifest(JSON.stringify(wrongDigest))).toBeNull()

    const wrongProvenance = structuredClone(approvedManifest)
    wrongProvenance.approval_provenance.approved_candidate_manifest_sha256 = '0'.repeat(64)
    expect(loadApprovedPrivatePilotManifest(JSON.stringify(wrongProvenance))).toBeNull()
  })
})
