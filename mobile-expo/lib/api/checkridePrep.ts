// Typed client for the certificate-scoped checkride-prep Edge Function,
// the same one the web portal uses. No screen calls this yet: the new
// products are unreleased.
import { invokeMobileFunction } from './client'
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
