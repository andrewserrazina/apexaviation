// Typed client for the certificate-scoped checkride-prep Edge Function,
// the same one the web portal uses, plus the student's own progress rows
// (row-level security limits those to the signed-in, entitled account). The
// server returns no products to students until one is released.
import { supabase } from '../supabase'
import type { SelfRating } from '../../../portal/supabase/functions/_shared/checkridePrep'
import { invokeMobileFunction } from './client'
import { serverError } from './errors'
import { assertShape } from './validate'

export type CertificateKey = 'private_airplane' | 'instrument_airplane' | 'commercial_asel'

export interface CheckrideProduct {
  certificateKey: CertificateKey
  title: string
  acsDocument: string
  unlocked: boolean
  preview: boolean
}

export interface CheckrideItem {
  collection: string
  key: string
  version: number
  body: Record<string, unknown>
}

export interface CheckrideContent {
  certificateKey: CertificateKey
  preview: boolean
  items: CheckrideItem[]
  // Absent until the function version that sends it is deployed.
  acsOutline?: AcsOutlineArea[]
}

export interface AcsOutlineArea {
  area: string
  title: string
  tasks: { task: string; title: string }[]
}

export async function fetchCheckrideCatalog(): Promise<CheckrideProduct[]> {
  const data = await invokeMobileFunction<{ products: CheckrideProduct[] }, { action: 'catalog' }>('checkride-prep', { action: 'catalog' })
  assertShape(Array.isArray(data?.products), 'fetchCheckrideCatalog', data)
  return data.products
}

export async function fetchCheckrideContent(certificateKey: CertificateKey): Promise<CheckrideContent> {
  const data = await invokeMobileFunction<CheckrideContent, { action: 'content'; certificateKey: CertificateKey }>(
    'checkride-prep',
    { action: 'content', certificateKey },
  )
  assertShape(data?.certificateKey === certificateKey && Array.isArray(data?.items), 'fetchCheckrideContent', data)
  return data
}

export interface CheckrideProgress {
  item_key: string
  self_rating: SelfRating
  times_practiced: number
}

export async function fetchCheckrideProgress(profileId: string, certificateKey: CertificateKey): Promise<CheckrideProgress[]> {
  const { data, error } = await supabase
    .from('checkride_item_progress')
    .select('item_key, self_rating, times_practiced')
    .eq('profile_id', profileId)
    .eq('certificate_key', certificateKey)
  if (error) throw serverError(error, 500, null)
  return (data ?? []) as CheckrideProgress[]
}

export async function saveCheckrideRating(profileId: string, certificateKey: CertificateKey, row: CheckrideProgress): Promise<void> {
  const { error } = await supabase
    .from('checkride_item_progress')
    .upsert({ profile_id: profileId, certificate_key: certificateKey, ...row, updated_at: new Date().toISOString() })
  if (error) throw serverError(error, 500, null)
}
