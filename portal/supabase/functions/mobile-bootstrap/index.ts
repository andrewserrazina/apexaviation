// Mobile bootstrap -- the ONE call the Expo app makes right after sign-in
// to learn who the learner is, what they've unlocked, and what to show on
// the home screen. This is the mobile-facing contract layer Sprint 0
// Phase C calls for: the phone never queries `profiles` (or any other
// internal table) directly and never decides its own entitlement state --
// every field below is resolved server-side, from the same tables the web
// portal already uses, and reshaped into a stable external DTO.
//
// Explicitly excluded from this response (never queried, never returned):
// staff-only profile fields (role, is_staff/is_admin), instructor pay
// rates, admin flags, any Stripe session/payment-intent id, signup_utm_*/
// attribution fields, service-role metadata. profiles.role is the one
// exception -- see the `role` field in `user` below, included ONLY so the
// app can distinguish an admin/instructor test account for app-role
// handling; it is never used to gate mobile content beyond that (that's
// still every underlying table/RPC's own RLS and entitlement logic).
//
// Env vars required (Supabase Edge Function secrets):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (both auto-provided)

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { loadResolvedAccess, membershipEnabledFromEnv } from '../_shared/entitlementsLoader.ts'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

// Pre-merge integrity patch -- mirrors mobile-readiness's constant of the
// same name. progress.readiness_summary below must never surface a
// prior-version snapshot as current just because it happens to be the
// newest row for this profile; filtering on this explicitly (rather than
// `order by created_at desc limit 1` alone) means a learner whose only
// snapshot predates this version simply gets readiness_summary: null --
// an already-handled state (the same one a brand-new learner sees) --
// until their next natural evidence-writing action produces a
// current-version snapshot.
const CURRENT_READINESS_ALGORITHM_VERSION = 'v3'

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY)

  try {
    const authHeader = req.headers.get('Authorization') || ''
    const token = authHeader.replace('Bearer ', '').trim()
    if (!token) return json({ error: 'Missing Authorization header' }, 401)

    const { data: userData, error: userErr } = await supabase.auth.getUser(token)
    if (userErr || !userData?.user) return json({ error: 'Invalid or expired session' }, 401)
    const userId = userData.user.id
    const resolvedAccess = await loadResolvedAccess(supabase, userId, {
      membershipEnabled: membershipEnabledFromEnv(Deno.env.get('MEMBERSHIP_ALL_ACCESS_ENABLED')),
    })

    // REV2.10: "today's drill" must mean the learner's actual current
    // local study date, resolved via member_local_date() -- the same
    // single source of truth run_streak_maintenance() and
    // get_or_create_daily_drill() already use -- not "whatever drill row
    // sorts first." `order by drill_date desc limit 1` (Rev1's approach)
    // could silently hand back yesterday's or last week's drill and label
    // it "today's." Resolving the date first and filtering on an exact
    // match means a learner with no drill generated yet for today
    // correctly gets todays_drill: null instead of a stale one.
    const { data: todayDateRow } = await supabase.rpc('member_local_date', { p_profile_id: userId })
    const todayDate = (todayDateRow as unknown as string) || null

    // REV3.15: the client must never infer certificate_type/aircraft_class/
    // acs_version itself -- get_member_training_context() (v112 REV3.4) is
    // the one resolution path every other Phase C consumer (readiness,
    // Daily Drill) already uses internally; bootstrap just surfaces it.
    const { data: trainingContextRow } = await supabase.rpc('get_member_training_context', { p_profile_id: userId })
    const trainingContext = Array.isArray(trainingContextRow) ? trainingContextRow[0] : trainingContextRow

    const [
      { data: profile },
      { data: entitlements },
      { data: latestReadiness },
      { data: todaysDrill },
      { data: streakRow },
      { data: acsVersionRow },
    ] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, full_name, email, role, checkride_prep_unlocked, private_pilot_ground_school_pack_unlocked, current_rank, total_xp')
        .eq('id', userId)
        .maybeSingle(),
      // `.is('revoked_at', null)` is not optional here -- study_pack_entitlements
      // is a soft-delete table, and both of the other two readers of it
      // (mobile-library's catalog `owned` flag and has_study_pack_entitlement(),
      // the RPC that actually gates content) already filter on it. Without
      // this filter bootstrap would report a revoked pack as still owned,
      // so the app would render "Owned" for a pack whose content the
      // server then refuses to serve.
      supabase.from('study_pack_entitlements').select('pack_id').eq('profile_id', userId).is('revoked_at', null),
      supabase
        .from('readiness_snapshots')
        .select('overall_score, coverage_score, knowledge_score, risk_management_score, confidence_score, evidence_level, weak_tasks, reason_codes, algorithm_version, created_at')
        .eq('profile_id', userId)
        .eq('algorithm_version', CURRENT_READINESS_ALGORITHM_VERSION)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      todayDate
        ? supabase
            .from('daily_drills')
            .select('id, drill_date, status, estimated_minutes, target_acs_tasks')
            .eq('profile_id', userId)
            .eq('drill_date', todayDate)
            .eq('algorithm_version', 'v1')
            .maybeSingle()
        : Promise.resolve({ data: null }),
      supabase.rpc('get_member_streak', { p_profile_id: userId }),
      trainingContext?.acs_version_id
        ? supabase.from('acs_versions').select('version_code').eq('id', trainingContext.acs_version_id).maybeSingle()
        : Promise.resolve({ data: null }),
    ])

    if (!profile) return json({ error: 'Profile not found' }, 404)

    // portal_checkride_date is a separate table in the existing schema
    // (see Phase 1B's Mobile Data Reuse Matrix) -- read it directly here
    // rather than joining it onto profiles, matching how the web portal
    // already treats it as its own record.
    const { data: checkrideDateRow } = await supabase
      .from('portal_checkride_date')
      .select('checkride_date')
      .eq('profile_id', userId)
      .maybeSingle()

    const streak = Array.isArray(streakRow) ? streakRow[0] : streakRow

    // Enrich weak_areas/target_acs_tasks with their human-readable names.
    // readiness_snapshots.weak_tasks and daily_drills.target_acs_tasks
    // are stored as plain {area_code, task_code, acs_task_id} (+
    // evidence_score for weak_tasks) at computation time, with no
    // title -- the only place a mobile learner previously saw a task's
    // real name was ACS Explorer's separate 'tasks' action
    // (get_member_acs_task_breakdown(), mobile-readiness/index.ts),
    // which left Home's Weak Areas card and Today's Drill's focus-area
    // chips showing a bare code like "I.C" with nothing to explain what
    // it is. Looking titles up by the exact ids already known here
    // (rather than re-deriving them from that broader scoped RPC) keeps
    // this to one small, indexed query against acs_tasks regardless of
    // how many of the two lists are non-empty, and never fails the
    // whole bootstrap response if it comes back empty -- a missing
    // title just means the client falls back to showing the code alone,
    // exactly like before.
    const weakTaskRefs: { acs_task_id: string }[] = latestReadiness?.weak_tasks ?? []
    const targetTaskRefs: { acs_task_id: string }[] = todaysDrill?.target_acs_tasks ?? []
    const acsTaskIds = Array.from(new Set([...weakTaskRefs, ...targetTaskRefs].map((t) => t.acs_task_id)))

    let acsTaskTitlesById = new Map<string, { area_title: string; task_title: string }>()
    if (acsTaskIds.length > 0) {
      const { data: acsTaskRows } = await supabase.from('acs_tasks').select('id, area_title, task_title').in('id', acsTaskIds)
      acsTaskTitlesById = new Map(
        (acsTaskRows || []).map((r: { id: string; area_title: string; task_title: string }) => [r.id, { area_title: r.area_title, task_title: r.task_title }])
      )
    }

    function withTaskTitle<T extends { acs_task_id: string }>(task: T): T & { area_title: string | null; task_title: string | null } {
      const names = acsTaskTitlesById.get(task.acs_task_id)
      return { ...task, area_title: names?.area_title ?? null, task_title: names?.task_title ?? null }
    }

    const premium = resolvedAccess.has('private_checkride_pack')

    const bootstrap = {
      user: {
        id: profile.id,
        full_name: profile.full_name,
        email: profile.email,
        role: profile.role, // app-role handling only (e.g. show an instructor-specific screen) -- never a content gate on its own
      },
      training: {
        certificate_type: trainingContext?.certificate_type ?? null,
        aircraft_class: trainingContext?.aircraft_class ?? null,
        acs_version: acsVersionRow?.version_code ?? null,
        checkride_date: checkrideDateRow?.checkride_date ?? null,
      },
      access: {
        checkride_prep: resolvedAccess.has('private_checkride_pack'),
        systems_lab_access: resolvedAccess.canAccessResource('systems_lab'),
        membership: resolvedAccess.membership,
        ground_school_pack: !!profile.private_pilot_ground_school_pack_unlocked,
        study_pack_entitlements: (entitlements || []).map((e: { pack_id: string }) => e.pack_id),
      },
      progress: {
        xp: profile.total_xp ?? 0,
        current_rank: profile.current_rank ?? null,
        current_streak: streak?.current_streak ?? 0,
        longest_streak: streak?.longest_streak ?? 0,
        readiness_summary: premium && latestReadiness
          ? {
              overall_score: latestReadiness.overall_score,
              evidence_level: latestReadiness.evidence_level,
              algorithm_version: latestReadiness.algorithm_version,
              reason_codes: latestReadiness.reason_codes,
              computed_at: latestReadiness.created_at,
            }
          : null,
      },
      home: {
        todays_drill: premium && todaysDrill
          ? {
              id: todaysDrill.id,
              status: todaysDrill.status,
              estimated_minutes: todaysDrill.estimated_minutes,
              target_acs_tasks: targetTaskRefs.map(withTaskTitle),
            }
          : null,
        weak_areas: premium ? weakTaskRefs.map(withTaskTitle) : [],
      },
    }

    return json(bootstrap)
  } catch (err) {
    console.error('mobile-bootstrap error', err)
    return json({ error: 'Internal error' }, 500)
  }
})
