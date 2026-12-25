import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { loadResolvedAccess, membershipEnabledFromEnv } from '../_shared/entitlementsLoader.ts'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

class HttpError extends Error {
  status: number
  code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

async function loadAccess(supabase: ReturnType<typeof createClient>, authHeader: string | null) {
  const token = (authHeader || '').replace('Bearer ', '').trim()
  if (!token) throw new HttpError(401, 'unauthenticated', 'Missing Authorization header')
  const { data: userData, error: authError } = await supabase.auth.getUser(token)
  if (authError || !userData?.user) throw new HttpError(401, 'unauthenticated', 'Invalid or expired session')
  const userId = userData.user.id

  const [profile, resolvedAccess, groundEnrollments, certificateEntitlements] = await Promise.all([
    supabase.from('profiles').select('role, checkride_prep_unlocked, private_pilot_ground_school_pack_unlocked').eq('id', userId).maybeSingle(),
    loadResolvedAccess(supabase, userId, {
      membershipEnabled: membershipEnabledFromEnv(Deno.env.get('MEMBERSHIP_ALL_ACCESS_ENABLED')),
    }),
    supabase
      .from('scheduled_ground_class_enrollments')
      .select('scheduled_ground_classes!inner(lesson_id)')
      .eq('profile_id', userId)
      .in('payment_status', ['paid', 'ground_school_pack']),
    supabase.from('checkride_entitlements').select('certificate_key').eq('profile_id', userId).is('revoked_at', null),
  ])
  for (const result of [profile, groundEnrollments, certificateEntitlements]) {
    if (result.error) throw result.error
  }

  const isAdmin = profile.data?.role === 'admin'
  const moduleIds = (groundEnrollments.data || [])
    .map((row: { scheduled_ground_classes?: { lesson_id?: string } | null }) => row.scheduled_ground_classes?.lesson_id)
    .filter((id): id is string => typeof id === 'string' && id.length > 0)

  return {
    userId,
    role: profile.data?.role || null,
    serverAccessKnown: true,
    checkridePrep: {
      unlocked: isAdmin || resolvedAccess.has('private_checkride_pack'),
      // These are certificate-scoped grants. A standalone Private Pilot
      // purchase does not silently grant another certificate's entitlement.
      certificateKeys: (certificateEntitlements.data || []).map((row: { certificate_key: string }) => row.certificate_key),
    },
    groundSchool: {
      packUnlocked: isAdmin || !!profile.data?.private_pilot_ground_school_pack_unlocked,
      moduleIds: [...new Set(moduleIds)],
    },
    membership: {
      // Membership remains default-off; the loader only reads membership facts
      // when MEMBERSHIP_ALL_ACCESS_ENABLED is exactly "true".
      active: isAdmin || resolvedAccess.membership === 'active' ||
        resolvedAccess.membership === 'canceling' || resolvedAccess.membership === 'grace',
    },
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY)
  try {
    const body = await req.json().catch(() => ({}))
    const access = await loadAccess(supabase, req.headers.get('Authorization'))
    const resource = body?.resource
    if (resource !== undefined && !['checkride_prep', 'ground_school', 'membership'].includes(resource)) {
      throw new HttpError(404, 'not_found', 'Unknown access resource')
    }
    if (resource === 'ground_school' && body?.moduleId !== undefined &&
      (typeof body.moduleId !== 'string' || !access.groundSchool.moduleIds.includes(body.moduleId))) {
      throw new HttpError(404, 'not_found', 'Unknown or unavailable Ground School module')
    }
    return json({ access })
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500
    const code = error instanceof HttpError ? error.code : 'access_unavailable'
    const message = error instanceof Error ? error.message : 'Access unavailable'
    return json({ error: code, message }, status)
  }
})
