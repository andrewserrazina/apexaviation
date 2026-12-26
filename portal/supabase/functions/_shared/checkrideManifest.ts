// Pure, fail-closed helpers for an immutable release manifest.
// The edge function may use these helpers after an approved manifest is supplied.

export interface VersionLockedItem {
  item_key: string
  item_uuid?: string
  version: number
  selected_content_hash: string
  original_content_hash: string
  proposed_content_hash?: string | null
  final_cfi_approval: 'pending' | 'approved'
}

export interface VersionLockedManifest {
  schema: string
  manifest_id: string
  scope: { certificate_key: string; product: string; acs_document: string }
  version: number
  item_count: number
  corrected_count: number
  original_retained_count: number
  final_cfi_approval: 'pending' | 'approved'
  items: VersionLockedItem[]
}

export function validateVersionLockedManifest(manifest: VersionLockedManifest): { valid: boolean; errors: string[] } {
  const errors: string[] = []
  if (manifest.schema !== 'apex-acs-031/version-locked-candidate-manifest/v1') errors.push('unexpected schema')
  if (manifest.manifest_id !== 'CORRECTED_9_PLUS_ORIGINAL_277') errors.push('unexpected manifest id')
  if (manifest.scope?.certificate_key !== 'private_airplane') errors.push('manifest is not Private Pilot scoped')
  if (manifest.scope?.acs_document !== 'FAA-S-ACS-6C') errors.push('unexpected ACS document')
  if (manifest.version !== 1) errors.push('unexpected manifest version')
  if (!Array.isArray(manifest.items) || manifest.items.length !== 286) errors.push('manifest must contain 286 items')
  if (manifest.item_count !== 286) errors.push('item_count must be 286')
  if (manifest.corrected_count !== 9 || manifest.original_retained_count !== 277) errors.push('manifest counts do not match 9 plus 277')
  if (manifest.final_cfi_approval !== 'pending') errors.push('final CFI approval must remain pending')
  const keys = new Set<string>()
  for (const item of manifest.items ?? []) {
    if (keys.has(item.item_key)) errors.push(`duplicate item key: ${item.item_key}`)
    keys.add(item.item_key)
    if (!Number.isInteger(item.version) || item.version < 1) errors.push(`invalid version: ${item.item_key}`)
    if (!/^[a-f0-9]{64}$/.test(item.selected_content_hash)) errors.push(`invalid selected hash: ${item.item_key}`)
    if (!/^[a-f0-9]{64}$/.test(item.original_content_hash)) errors.push(`invalid original hash: ${item.item_key}`)
    if (item.proposed_content_hash !== null && item.proposed_content_hash !== undefined && !/^[a-f0-9]{64}$/.test(item.proposed_content_hash)) errors.push(`invalid proposed hash: ${item.item_key}`)
    if (item.final_cfi_approval !== 'pending') errors.push(`item approval is not pending: ${item.item_key}`)
    if (item.proposed_content_hash && item.selected_content_hash !== item.proposed_content_hash) errors.push(`correction not selected: ${item.item_key}`)
    if (!item.proposed_content_hash && item.selected_content_hash !== item.original_content_hash) errors.push(`original not retained: ${item.item_key}`)
  }
  return { valid: errors.length === 0, errors }
}

export interface VersionLockedRow {
  certificate_key: string
  item_key: string
  version: number
  content_hash: string
  status: string
}

export function filterVersionLockedItems<T extends VersionLockedRow>(rows: T[], manifestItems: Pick<VersionLockedItem, 'item_key' | 'version' | 'selected_content_hash'>[], certificateKey: string): T[] {
  const expected = new Map(manifestItems.map((item) => [item.item_key, item]))
  return rows
    .filter((row) => {
      const item = expected.get(row.item_key)
      return row.certificate_key === certificateKey && row.status === 'approved' && !!item && row.version === item.version && row.content_hash === item.selected_content_hash
    })
    .sort((a, b) => a.item_key.localeCompare(b.item_key, 'en', { numeric: true }))
}
