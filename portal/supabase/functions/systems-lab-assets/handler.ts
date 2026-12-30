// MEM-036: authorization and delivery for premium Systems Lab assets. No Deno or network imports, so vitest can
// load it. `assets` is the explicit allowlist: bundle key -> base64 bytes, built from the released registry.
import { loadResolvedAccess, type EntitlementsClient } from '../_shared/entitlementsLoader.ts'
import { SYSTEMS_LAB_RESOURCE_KEY } from '../_shared/entitlements.ts'

interface Deps {
  supabase: EntitlementsClient & { auth: { getUser: (token: string) => Promise<{ data: { user: { id: string } | null }; error: unknown }> } }
  assets: Readonly<Record<string, string>>
  membershipEnabled: boolean
}

const TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8', glb: 'model/gltf-binary',
}

const BASE_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Cache-Control': 'private, no-store',
  Vary: 'Authorization',
  'X-Content-Type-Options': 'nosniff',
}

const refuse = (status: number) => new Response(null, { status, headers: BASE_HEADERS })

export async function handleAssetRequest(req: Request, { supabase, assets, membershipEnabled }: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return refuse(204)
  if (req.method !== 'GET') return refuse(405)
  try {
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer /, '').trim()
    if (!token) return refuse(401)
    const { data, error } = await supabase.auth.getUser(token)
    if (error || !data?.user) return refuse(401)

    // Authorize before looking the file up, so a refused caller learns nothing about what exists.
    const access = await loadResolvedAccess(supabase, data.user.id, { membershipEnabled })
    if (!access.canAccessResource(SYSTEMS_LAB_RESOURCE_KEY)) return refuse(403)

    const key = new URL(req.url).pathname.split('/systems-lab-assets/')[1] ?? ''
    if (!Object.hasOwn(assets, key)) return refuse(404)
    const bytes = Uint8Array.from(atob(assets[key]), (c) => c.charCodeAt(0))
    return new Response(bytes, {
      headers: { ...BASE_HEADERS, 'Content-Type': TYPES[key.split('.').pop()!] ?? 'application/octet-stream' },
    })
  } catch (err) {
    console.error('systems-lab-assets error', err)
    return refuse(500)
  }
}
