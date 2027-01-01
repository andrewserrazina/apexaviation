import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { handleSendEmail } from './handler.ts'

const url = Deno.env.get('SUPABASE_URL')!
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

function secretKeys(): string[] {
  try {
    return Object.values(JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}')) as string[]
  } catch {
    return []
  }
}

const deps = {
  supabase: createClient(url, serviceKey),
  serverKeys: [serviceKey, ...secretKeys()].filter(Boolean),
  // Succeeds only for a key the platform itself treats as an admin key.
  isServerKey: async (key: string) => {
    const probe = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
    const { error } = await probe.auth.admin.listUsers({ page: 1, perPage: 1 })
    return !error
  },
  resendApiKey: Deno.env.get('RESEND_API_KEY') ?? '',
  from: Deno.env.get('FROM_EMAIL') ?? 'Apex Advantage <noreply@apexaviationtx.com>',
  fetch: (input: string | URL | Request, init?: RequestInit) => fetch(input, init),
}

serve((req) => handleSendEmail(req, deps))
