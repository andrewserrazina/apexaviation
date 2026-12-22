import { readFileSync } from 'fs'
import { join } from 'path'

const mockInvoke = jest.fn()
jest.mock('../lib/supabase', () => ({ supabase: { functions: { invoke: (...args: unknown[]) => mockInvoke(...args) } } }))

import { fetchCheckrideCatalog, fetchCheckrideContent } from '../lib/api/checkridePrep'

const server = readFileSync(join(__dirname, '../../portal/supabase/functions/_shared/checkridePrep.ts'), 'utf8')
const client = readFileSync(join(__dirname, '../lib/api/checkridePrep.ts'), 'utf8')

beforeEach(() => mockInvoke.mockReset())

it('uses the same certificate keys as the server', () => {
  const serverKeys = server.match(/CERTIFICATE_KEYS = \[(.*?)\]/)![1].match(/'[a-z_]+'/g)!
  const clientKeys = client.match(/export type CertificateKey = (.*)/)![1].match(/'[a-z_]+'/g)!
  expect(clientKeys).toEqual(serverKeys)
})

it('calls the shared function the web portal calls', async () => {
  mockInvoke.mockResolvedValue({ data: { products: [] }, error: null })
  await expect(fetchCheckrideCatalog()).resolves.toEqual([])
  expect(mockInvoke).toHaveBeenCalledWith('checkride-prep', { body: { action: 'catalog' } })
})

it('rejects content returned for a different certificate', async () => {
  mockInvoke.mockResolvedValue({ data: { certificateKey: 'commercial_asel', preview: false, items: [] }, error: null })
  await expect(fetchCheckrideContent('instrument_airplane')).rejects.toThrow()
})
