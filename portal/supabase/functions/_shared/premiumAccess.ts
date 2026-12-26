// Centralized premium-access verification for the Apex Advantage portal.
//
// Never trust client-side state for whether a member has paid — every
// Edge Function that serves or mutates premium (Checkride Prep) data
// must verify access through this module: the caller's authenticated
// Supabase session, cross-checked against the profiles.checkride_prep_unlocked
// database record. There is no third factor to check against Stripe
// directly at request time — the webhook is the only writer of that
// flag, so the flag itself is the source of truth already reconciled
// against Stripe's own checkout.session.completed event.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { loadResolvedAccess, membershipEnabledFromEnv } from './entitlementsLoader.ts'
import { membershipGrantsAccess, type ResolvedAccess } from './entitlements.ts'

export class PremiumAccessError extends Error {
  status: number
  constructor(message: string, status = 403) {
    super(message)
    this.status = status
  }
}

export interface AccessResult {
  userId: string
  email: string | null
  unlocked: boolean
}

// Verifies the bearer token identifies a real, current session and
// returns whether that user has paid for Checkride Prep access. Throws
// PremiumAccessError (401) if the token is missing/invalid — callers
// that need to distinguish "not logged in" from "logged in but not
// unlocked" should catch and inspect requireUnlocked separately.
export async function hasPremiumAccess(
  supabase: ReturnType<typeof createClient>,
  authHeader: string | null
): Promise<AccessResult> {
  const token = (authHeader || '').replace('Bearer ', '').trim()
  if (!token) throw new PremiumAccessError('Missing Authorization header', 401)

  const { data: userData, error: userErr } = await supabase.auth.getUser(token)
  if (userErr || !userData?.user) throw new PremiumAccessError('Invalid or expired session', 401)

  // APEX-MEM-001: one resolver (entitlements.ts) takes the union of the
  // standalone purchase/flag and, only when the release gate is on, an active
  // All-Access membership. With the gate off (default) this reads exactly
  // what it did before. Admin role alone has never unlocked this check, so it
  // is excluded here to keep behaviour identical.
  const access = await loadResolvedAccess(supabase, userData.user.id, {
    membershipEnabled: membershipEnabledFromEnv(Deno.env.get('MEMBERSHIP_ALL_ACCESS_ENABLED')),
  })
  const viaSources = access.sources.get('private_checkride_pack')
  const unlocked = !!viaSources && [...viaSources].some((source) => source !== 'admin')

  return {
    userId: userData.user.id,
    email: userData.user.email ?? null,
    unlocked,
  }
}

// Same as hasPremiumAccess, but throws a 403 PremiumAccessError if the
// verified member hasn't unlocked Checkride Prep. Use this at the top of
// any function that must never return premium data to a non-payer.
export async function requirePremiumAccess(
  supabase: ReturnType<typeof createClient>,
  authHeader: string | null
): Promise<AccessResult> {
  const result = await hasPremiumAccess(supabase, authHeader)
  if (!result.unlocked) throw new PremiumAccessError('Checkride Prep is not unlocked on this account', 403)
  return result
}

export interface CapabilityResult {
  userId: string
  email: string | null
}

// For features gated by the broader capability model (get_member_capabilities(),
// supabase-portal-schema-v51.sql) rather than the single checkride_prep_unlocked
// flag above -- e.g. Membership-exclusive features like Ask Andrew. Verifies the
// bearer token identifies a real session, then checks that session's own
// capability set server-side; never trusts a client-supplied profile id or a
// client-supplied claim of entitlement.
export async function requireCapability(
  supabase: ReturnType<typeof createClient>,
  authHeader: string | null,
  capability: string,
  deniedMessage: string
): Promise<CapabilityResult> {
  const token = (authHeader || '').replace('Bearer ', '').trim()
  if (!token) throw new PremiumAccessError('Missing Authorization header', 401)

  const { data: userData, error: userErr } = await supabase.auth.getUser(token)
  if (userErr || !userData?.user) throw new PremiumAccessError('Invalid or expired session', 401)

  const access = await loadResolvedAccess(supabase, userData.user.id, {
    membershipEnabled: membershipEnabledFromEnv(Deno.env.get('MEMBERSHIP_ALL_ACCESS_ENABLED')),
  })
  const viaSources = access.sources.get(capability)
  // Admin preview is intentionally not a commercial entitlement. A role can
  // preview unreleased catalog rows, but it cannot impersonate a member here.
  const has = !!viaSources && [...viaSources].some((source) => source !== 'admin')
  if (!has) throw new PremiumAccessError(deniedMessage, 403)

  return { userId: userData.user.id, email: userData.user.email ?? null }
}

/** Capability-catalog namespace for Study Packs. Unknown keys are denied. */
export function studyPackCatalogKey(packId: string): string {
  return `study_pack:${packId}`
}

/** Version-scoped catalog key; approval never carries forward to a new version. */
export function studyPackVersionCatalogKey(packId: string, version: string): string {
  return `study_pack:${packId}:version:${version}`
}

/** Pure decision used by both web and mobile Study Pack content paths. */
export function resolveStudyPackAccess(
  access: ResolvedAccess,
  historicalEntitlement: boolean,
  packId?: string,
  publishedVersion?: string,
): boolean {
  if (historicalEntitlement) return true
  if (!packId || !publishedVersion || !membershipGrantsAccess(access.membership)) return false
  return access.canAccessMemberResource(studyPackVersionCatalogKey(packId, publishedVersion))
}

/**
 * Study Packs have two intentionally separate authorities: the existing
 * per-pack entitlement RPC preserves historical purchases, while the shared
 * resolver supplies membership access. Neither path trusts a client flag or
 * a caller-supplied profile id.
 */
export async function requireStudyPackAccess(
  supabase: ReturnType<typeof createClient>,
  authHeader: string | null,
  packId: string,
): Promise<CapabilityResult> {
  const token = (authHeader || '').replace('Bearer ', '').trim()
  if (!token) throw new PremiumAccessError('Missing Authorization header', 401)

  const { data: userData, error: userErr } = await supabase.auth.getUser(token)
  if (userErr || !userData?.user) throw new PremiumAccessError('Invalid or expired session', 401)

  // Read only publication metadata before any entitlement decision. This
  // preserves the published-content requirement for both historical and
  // membership authorities without selecting premium content.
  const { data: pack, error: packError } = await supabase
    .from('study_packs')
    .select('id, published_version')
    .eq('id', packId)
    .maybeSingle()
  if (packError) throw packError
  const publishedVersion = typeof pack?.published_version === 'string' ? pack.published_version : null
  if (!pack || !publishedVersion) throw new PremiumAccessError('This Study Pack has no published content yet', 404)

  const { data: version, error: versionError } = await supabase
    .from('study_pack_versions')
    .select('version, status')
    .eq('pack_id', packId)
    .eq('version', publishedVersion)
    .maybeSingle()
  if (versionError) throw versionError
  if (!version || version.version !== publishedVersion || version.status !== 'published') {
    throw new PremiumAccessError('This Study Pack has no published content yet', 404)
  }

  const { data: historicalEntitlement, error: entitlementError } = await supabase.rpc('has_study_pack_entitlement', {
    p_profile_id: userData.user.id,
    p_pack_id: packId,
  })
  if (entitlementError) throw entitlementError
  // Historical ownership is an independent authority. Do not make an owner
  // depend on membership tables or catalog configuration.
  if (historicalEntitlement === true) {
    return { userId: userData.user.id, email: userData.user.email ?? null }
  }

  const access = await loadResolvedAccess(supabase, userData.user.id, {
    membershipEnabled: membershipEnabledFromEnv(typeof Deno === 'undefined' ? undefined : Deno.env.get('MEMBERSHIP_ALL_ACCESS_ENABLED')),
  })
  if (!resolveStudyPackAccess(access, false, packId, publishedVersion)) {
    throw new PremiumAccessError('This Study Pack is not unlocked on this account', 403)
  }

  return { userId: userData.user.id, email: userData.user.email ?? null }
}

// For Ground School module companion content (module_companion_content,
// module_quiz_questions) -- entitlement here is per-module, not the
// single flat checkride_prep_unlocked flag: a member either bought the
// full private_pilot_ground_school_pack_unlocked, or paid individually
// for this specific module's scheduled class (scheduled_ground_class_
// enrollments, payment_status in ('paid','ground_school_pack'), joined
// through scheduled_ground_classes.lesson_id -- the same real curriculum
// module id used everywhere else, e.g. 'PPL-M01'). Mirrors the client's
// own hasModuleAccess() (site/portal-stable.js) exactly, but this is the
// actual security boundary -- that client check is UI convenience only.
export async function requireModuleAccess(
  supabase: ReturnType<typeof createClient>,
  authHeader: string | null,
  moduleId: string
): Promise<CapabilityResult> {
  const token = (authHeader || '').replace('Bearer ', '').trim()
  if (!token) throw new PremiumAccessError('Missing Authorization header', 401)

  const { data: userData, error: userErr } = await supabase.auth.getUser(token)
  if (userErr || !userData?.user) throw new PremiumAccessError('Invalid or expired session', 401)

  const [{ data: profile }, { data: enrollmentRows }] = await Promise.all([
    supabase
      .from('profiles')
      .select('private_pilot_ground_school_pack_unlocked')
      .eq('id', userData.user.id)
      .maybeSingle(),
    supabase
      .from('scheduled_ground_class_enrollments')
      .select('id, payment_status, scheduled_ground_classes!inner(lesson_id)')
      .eq('profile_id', userData.user.id)
      .eq('scheduled_ground_classes.lesson_id', moduleId)
      .in('payment_status', ['paid', 'ground_school_pack'])
      .limit(1),
  ])

  const unlocked = !!profile?.private_pilot_ground_school_pack_unlocked || !!enrollmentRows?.length
  if (!unlocked) throw new PremiumAccessError('This Ground School module is not unlocked on this account', 403)

  return { userId: userData.user.id, email: userData.user.email ?? null }
}
