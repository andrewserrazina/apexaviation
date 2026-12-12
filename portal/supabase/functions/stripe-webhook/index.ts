// Stripe webhook handler for the Apex Advantage portal.
//
// Portal signup itself is free (see create-free-account), so this
// function no longer creates accounts. On checkout.session.completed it
// branches on `metadata.purpose`, set by create-checkout-session:
//
//   'unlock-checkride-prep' — flips profiles.checkride_prep_unlocked to
//     true for the signed-in member who paid, logs the purchase
//     (portal_access_purchases + invoices), and emails a confirmation.
//
//   'ground-school-registration' — creates the scheduled class enrollment
//     for the new admin-managed scheduler when scheduled_class_id is present,
//     falling back to the legacy ground_registrations path for older sessions.
//
//   'book-mock-oral' — creates a mock_oral_requests row and emails both
//     the student (confirmation) and Andrew (ADMIN_NOTIFICATION_EMAIL,
//     defaults to info@apexaviationtx.com) so the actual 1:1 time can be
//     coordinated -- there's no calendar/slot system for this, just a
//     paid request queue.
//
//   'book-mock-oral-v2' — Apex Advantage Mock Orals (the $129/2-hour
//     ACS-based product). Atomically claims the specific mock_oral_
//     availability slot (a single conditional UPDATE ... WHERE
//     status='open') and creates the mock_oral_bookings row -- this is
//     the entire double-booking safeguard. A lost race is refunded and
//     the student told plainly, same tone as Ground School hitting
//     capacity. See supabase-portal-schema-v97.sql.
//
//   'book-private-instruction' — Apex Advantage Private Instruction (flat
//     $55/hour 1-on-1 time, open to every certificate level, replaces
//     the discontinued group Ground School product). Same atomic-claim
//     double-booking safeguard as book-mock-oral-v2, against
//     private_instruction_availability/_bookings -- see
//     supabase-portal-schema-v161-private-instruction.sql.
//
//   'unlock-study-pack' — Apex Advantage Study Packs (generic engine,
//     Airspace Mastery is Pack #1, $19 lifetime). Inserts a
//     study_pack_entitlements row -- the sole grant path. See
//     supabase-portal-schema-v99.sql.
//
//   'join-membership' — the one purpose that's mode:'subscription', not
//     mode:'payment'. Writes member_subscriptions from the real Stripe
//     subscription object (retrieved directly, not inferred from the
//     checkout session) so the first row is correct without waiting on
//     a second webhook event.
//
//   'pay-invoice' — Apex Operations (the flight-school portal, not Apex
//     Advantage): marks the paid invoices row 'paid' and stamps its
//     stripe_session_id. The invoice row already exists (created by
//     staff in Billing.jsx) -- this purpose only ever updates it, never
//     inserts, and is a no-op on retry if it's already marked paid.
//
// Beyond checkout.session.completed, this also handles the Apex
// Advantage Membership subscription lifecycle:
//   'customer.subscription.updated' — renewals, plan changes, and the
//     member scheduling a cancellation (cancel_at_period_end).
//   'customer.subscription.deleted' — the subscription actually ends
//     (only ever fires once the paid-for period is over, or on an
//     immediate cancellation) -- marks status 'canceled' but never
//     touches current_period_end, so "access continues through what
//     was already paid for" falls naturally out of get_member_
//     capabilities() checking status, not a separate access cutoff.
//   'invoice.payment_failed' — marks the subscription 'past_due'.
//
// PAY01-D also routes through this same verified-signature endpoint,
// per PAY01-A discovery's explicit decision not to stand up a second
// webhook endpoint with a second signing secret just for the new flight-
// school payment flows:
//   'setup_intent.succeeded' — the only place a payment_methods row
//     (v179) is ever created. Gated the same way create-setup-intent is:
//     this handler itself does nothing financial (no charge, no
//     invoice), so it is NOT behind PAY01_PAYMENTS_ENABLED -- recording
//     that a payment method was saved is safe to do unconditionally;
//     actually charging anything with it (PAY01-E) is a separate,
//     separately-gated step.
//   'payment_intent.succeeded' — marks the linked invoice (by
//     metadata.invoice_id, set server-side by create-payment-intent,
//     never client-supplied) paid via record_invoice_payment() (v180),
//     the same atomic status <> 'paid' guard handlePayInvoice() already
//     uses for the legacy Checkout flow, and records a payments ledger
//     row with Stripe's own fee breakdown once the underlying charge's
//     balance_transaction is available.
//   'payment_intent.payment_failed' — records the failed attempt via
//     record_invoice_payment_failure() (v180); never touches the
//     invoice's status.
//
// Idempotency: every event is recorded in stripe_webhook_events first;
// a unique-constraint failure there means Stripe is retrying an event
// we already processed, so we skip straight to returning 200.
//
// SETUP (Supabase Dashboard → Edge Functions → stripe-webhook → Secrets):
//   STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET
// Then in Stripe Dashboard → Developers → Webhooks, add an endpoint at
//   https://<project-ref>.supabase.co/functions/v1/stripe-webhook
// listening for `checkout.session.completed`, `customer.subscription.
// updated`, `customer.subscription.deleted`, `invoice.payment_failed`,
// `setup_intent.succeeded`, `payment_intent.succeeded`, and
// `payment_intent.payment_failed` -- then copy its signing secret into
// STRIPE_WEBHOOK_SECRET above.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
// `?target=denonext`, not `?target=deno` -- see the matching comment in
// create-checkout-session/index.ts. Same crash, same fix, same function
// family (both call the Stripe SDK the same way).
import Stripe from 'https://esm.sh/stripe@14?target=denonext'

// Inlined (not imported from ../_shared/emailTemplate.ts) because the
// Supabase deploy path used for this function cannot resolve a relative
// import that reaches outside this function's own directory. Must be
// kept byte-identical to _shared/emailTemplate.ts's own emailTemplate()
// export -- create-free-account is the only function that still imports
// it normally (create-checkout-session and send-lifecycle-emails also
// carry their own forced-inline copies, same reason). See that file's
// own header comment for the design-system rationale (navy header /
// white body / solid-hex text / square CTA corners) and the note that no
// design-manual .docx exists anywhere in this repo.
function template(content: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#E5E7EB;font-family:Arial,Helvetica,sans-serif;color:#1F2937;">
  <div style="max-width:560px;margin:0 auto;background:#FFFFFF;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0B1F3A;">
      <tr><td align="center" style="padding:28px 16px;">
        <img src="https://apexaviationtx.com/apexwhite.png" alt="Apex Advantage" width="160" style="display:block;margin:0 auto 10px;height:auto;max-width:160px;">
        <div style="font-size:14px;font-weight:700;letter-spacing:2px;color:#FFFFFF;font-family:Arial,Helvetica,sans-serif;">APEX ADVANTAGE</div>
      </td></tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr><td style="padding:32px 24px 8px;">
        ${content}
      </td></tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr><td style="padding:20px 24px 28px;border-top:1px solid #E5E7EB;margin-top:12px;">
        <p style="font-size:12px;color:#4B5563;margin:16px 0 4px;text-align:center;font-family:Arial,Helvetica,sans-serif;">Apex Aviation &middot; Austin, TX</p>
        <p style="font-size:11px;color:#4B5563;margin:0 0 8px;text-align:center;font-family:Arial,Helvetica,sans-serif;">(512) 273-7510</p>
        <p style="font-size:11px;margin:0 0 8px;text-align:center;font-family:Arial,Helvetica,sans-serif;">
          <a href="https://apexaviationtx.com" style="color:#4B5563;text-decoration:underline;">apexaviationtx.com</a>
        </p>
        <p style="font-size:11px;margin:0;text-align:center;font-family:Arial,Helvetica,sans-serif;">
          <a href="https://apexaviationtx.com/email-preferences.html" style="color:#4B5563;text-decoration:underline;">Manage email preferences</a>
        </p>
      </td></tr>
    </table>
  </div>
</body></html>`
}

// Escapes ilike's own wildcard characters so a case-insensitive *exact*
// match on a Stripe-collected email actually only matches that literal
// email -- same helper and reasoning as create-checkout-session/index.ts's
// own escapeIlike(), duplicated here since these functions share no
// module today.
function escapeIlike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => '\\' + c)
}

// Same UTM convention as send-lifecycle-emails/index.ts's lifecycleCtaUrl()
// -- every purchase-confirmation CTA in this file links straight to
// portal.html with no attribution at all today (email-system audit,
// "audit every link/CTA/UTM"). Query string before the hash so the
// member still lands on the right section.
function purchaseCtaUrl(content: string, hash: string): string {
  return `https://apexaviationtx.com/portal.html?utm_source=email&utm_medium=email&utm_campaign=purchase&utm_content=${content}${hash}`
}

const STRIPE_SECRET_KEY = Deno.env.get('STRIPE_SECRET_KEY')!
const STRIPE_WEBHOOK_SECRET = Deno.env.get('STRIPE_WEBHOOK_SECRET')!
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const ADMIN_NOTIFICATION_EMAIL = Deno.env.get('ADMIN_NOTIFICATION_EMAIL') || 'info@apexaviationtx.com'

const stripe = new Stripe(STRIPE_SECRET_KEY, {
  apiVersion: '2023-10-16',
  httpClient: Stripe.createFetchHttpClient(),
})
const cryptoProvider = Stripe.createSubtleCryptoProvider()

// Revenue Funnel + Attribution Integrity sprint (Section 5) -- thrown
// instead of a plain Error for a condition that will NEVER succeed on
// retry (e.g. an unrecognized checkout `purpose`). The outer serve()
// handler uses this to decide the HTTP status it hands back to Stripe:
// a permanent error still gets recorded as status='failed' (visible for
// admin review, exactly like every other fulfillment failure) but
// returns 200 so Stripe stops retrying a request that cannot self-heal --
// versus a genuinely transient failure (network blip, momentary DB
// unavailability), which returns a real non-2xx so Stripe's own retry
// schedule gets a real chance to succeed.
class PermanentWebhookError extends Error {}

async function sendEmail(supabase: any, to: string, subject: string, html: string) {
  await supabase.functions.invoke('send-email', { body: { to, subject, html } })
}

async function handleUnlockCheckridePrep(supabase: any, session: Stripe.Checkout.Session) {
  const profileId = session.metadata?.profile_id as string
  const tier = (session.metadata?.tier as string) || 'standard'
  const amountCents = session.amount_total ?? 0
  const email = session.customer_details?.email || session.customer_email

  if (!profileId) throw new Error('No profile_id on checkout session metadata')

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('id', profileId)
    .maybeSingle()
  const fullName = profile?.full_name || 'there'

  const { data: unlockedProfile, error: unlockError } = await supabase
    .from('profiles')
    .update({ checkride_prep_unlocked: true })
    .eq('id', profileId)
    .select('id, checkride_prep_unlocked')
    .maybeSingle()

  if (unlockError || !unlockedProfile?.checkride_prep_unlocked) {
    // Stripe has already captured this payment (checkout.session.completed
    // only fires after a successful charge). Unlike a normal 500, this
    // won't self-heal on Stripe's automatic retry -- the profile row is
    // presumably gone or malformed, not transiently unavailable -- so
    // refund it and alert an admin immediately rather than leaving a
    // paid-but-unfulfilled order to be found by chance in function logs.
    if (session.payment_intent) {
      try {
        await stripe.refunds.create({ payment_intent: session.payment_intent as string })
      } catch (refundErr) {
        console.error('stripe-webhook: refund failed after unlock failure', refundErr)
      }
    }
    await sendEmail(supabase, ADMIN_NOTIFICATION_EMAIL, 'ACTION NEEDED: Checkride Prep unlock failed after payment',
      template(`
        <h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">A paid unlock failed to apply</h2>
        <p style="color:#1F2937;font-size:15px;line-height:1.7;">profile_id ${profileId} (${email ?? 'no email on session'}) paid for Checkride Prep, but the unlock could not be applied${unlockError ? ': ' + unlockError.message : ' (profile not found)'}. A refund has been attempted automatically. Check Stripe and the profiles table to confirm and follow up with the customer.</p>
      `))
    throw unlockError || new Error(`Checkride Prep unlock flag was not set for profile ${profileId}`)
  }

  const { error: purchaseError } = await supabase.from('portal_access_purchases').insert({
    profile_id: profileId,
    email,
    full_name: fullName,
    stripe_session_id: session.id,
    amount_cents: amountCents,
    tier,
  })
  if (purchaseError) {
    // Revenue Funnel + Attribution Integrity sprint (Section 5) --
    // stripe_session_id collision means this exact session was already
    // fully fulfilled by a prior run of this handler (the outer webhook
    // envelope now genuinely retries on a transient failure instead of
    // silently marking every event "processed" regardless of outcome --
    // see index.ts's serve() -- so this case is now reachable in
    // production, not just theoretical). The profile flag update above
    // is idempotent and already re-ran harmlessly; returning here (same
    // pattern as handleUnlockStudyPack's own stripe_session_id check
    // below) is what stops a retry from inserting a second invoices row,
    // a second premium_unlocked event, and resending the confirmation
    // email.
    if (purchaseError.code === '23505' && purchaseError.message?.includes('stripe_session_id')) {
      return
    }
    // Any other insert failure (e.g. an unrecognized tier value hitting
    // the tier CHECK constraint) must be loud, not silent, since this
    // table is the source of truth for revenue and for the founding-seat
    // counter -- but don't throw: the member is already unlocked and the
    // confirmation email below still needs to send.
    console.error(`stripe-webhook: portal_access_purchases insert failed for profile ${profileId}, tier ${tier}`, purchaseError)
  }

  const tierSuffix = tier === 'founding' ? ' (Founding Pilot Pricing)' : tier === 'launch' ? ' (New-Member Fast-Action Pricing)' : ''
  await supabase.from('invoices').insert({
    student_id: profileId,
    description: 'Apex Advantage Checkride Prep Unlock' + tierSuffix,
    amount_cents: amountCents,
    status: 'paid',
    product: 'checkride_prep',
    stripe_session_id: session.id,
  })

  // Conversion event for the Phase 5 admin analytics dashboard. Logged
  // here (server-side, webhook-driven) rather than client-side like the
  // portal.js milestone events -- this one must never depend on the
  // member reopening the portal at the right moment, since it's a
  // revenue event, not an engagement nudge. See ANALYTICS_EVENT_MAP.md.
  await supabase.from('portal_events').insert({
    profile_id: profileId,
    event_type: 'premium_unlocked',
    metadata: { tier, amount_cents: amountCents },
  })

  if (email) {
    await sendEmail(supabase, email, "You're unlocked — Apex Advantage Checkride Prep",
      template(`
        <h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">You're in, ${fullName.split(' ')[0]}!</h2>
        <p style="color:#1F2937;font-size:15px;line-height:1.7;">Your payment went through and the full Checkride Prep System is unlocked — DPE question library, scenario training, Checkride Mode, progress tracking, and everything else in the sidebar.</p>
        <a href="${purchaseCtaUrl('checkride_prep_unlock', '#checkride-prep')}" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">Start Studying →</a>
      `))
  }
}

// Apex Advantage Study Packs -- generic engine, Airspace Mastery is Pack
// #1. Entitlement is a real row in study_pack_entitlements, inserted
// only here (never by create-checkout-session or a success-URL client
// call) -- this is the sole grant path, matching every other purchase
// handler in this file. See supabase-portal-schema-v99.sql.
//
// Two distinct failure modes on insert, both real Postgres unique-
// violations (23505) but requiring different responses:
//   - stripe_session_id collision: this exact session was already
//     fulfilled (a true idempotent replay -- the outer event.id dedupe
//     above should already prevent this, but the table-level constraint
//     is the actual guarantee, not just a convenience). No refund; the
//     customer already has what they paid for.
//   - the (profile_id, pack_id) active-entitlement collision: a
//     DIFFERENT session paid for a pack this profile already owns (e.g.
//     two tabs racing past create-checkout-session's own "already owned"
//     check). This one really did charge twice for one lifetime
//     entitlement, so it's refunded, same tone as the Mock Oral
//     lost-race refund above.
async function handleUnlockStudyPack(supabase: any, session: Stripe.Checkout.Session) {
  const profileId = session.metadata?.profile_id as string
  const packId = session.metadata?.pack_id as string
  const amountCents = session.amount_total ?? 0
  const email = session.customer_details?.email || session.customer_email

  if (!profileId || !packId) throw new Error('No profile_id/pack_id on checkout session metadata')

  const { data: pack } = await supabase.from('study_packs').select('name').eq('id', packId).maybeSingle()
  const packName = pack?.name || 'your Study Pack'

  const { error: insertError } = await supabase.from('study_pack_entitlements').insert({
    profile_id: profileId,
    pack_id: packId,
    source: 'stripe_purchase',
    stripe_session_id: session.id,
    amount_cents: amountCents,
  })

  if (insertError) {
    if (insertError.code === '23505' && insertError.message?.includes('stripe_session_id')) {
      // Already fulfilled this exact session -- nothing to do.
      return
    }
    if (insertError.code === '23505' && insertError.message?.includes('study_pack_entitlements_active_unique')) {
      if (session.payment_intent) {
        try {
          await stripe.refunds.create({ payment_intent: session.payment_intent as string })
        } catch (refundErr) {
          console.error('stripe-webhook: refund failed after study pack double-purchase', refundErr)
        }
      }
      if (email) {
        await sendEmail(supabase, email, `You already own ${packName} — refunded`,
          template(`
            <h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">You're already covered</h2>
            <p style="color:#1F2937;font-size:15px;line-height:1.7;">Your account already had lifetime access to ${packName} before this payment came through, so you've been refunded in full. Head to My Study Packs in your portal to pick up where you left off.</p>
          `))
      }
      return
    }
    // Any other insert failure is a genuine fulfillment problem after a
    // captured payment -- refund and alert an admin, same pattern as
    // handleUnlockCheckridePrep above.
    if (session.payment_intent) {
      try {
        await stripe.refunds.create({ payment_intent: session.payment_intent as string })
      } catch (refundErr) {
        console.error('stripe-webhook: refund failed after study pack unlock failure', refundErr)
      }
    }
    await sendEmail(supabase, ADMIN_NOTIFICATION_EMAIL, 'ACTION NEEDED: Study Pack unlock failed after payment',
      template(`
        <h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">A paid unlock failed to apply</h2>
        <p style="color:#1F2937;font-size:15px;line-height:1.7;">profile_id ${profileId} (${email ?? 'no email on session'}) paid for ${packName}, but the entitlement could not be created: ${insertError.message}. A refund has been attempted automatically. Check Stripe and study_pack_entitlements to confirm and follow up with the customer.</p>
      `))
    throw insertError
  }

  // Financial Reporting Accuracy fix (v153) -- Study Pack revenue had no
  // server-side record anywhere except study_pack_entitlements.amount_cents
  // (visible only in the admin Study Packs panel's own per-pack total,
  // never in "Total Platform Revenue" or the Marketing & Funnel Revenue
  // dashboard, both of which read/aggregate from invoices). This mirrors
  // every other purchase handler in this file: one invoices row per real
  // sale, tagged with product + stripe_session_id so it can't double-count
  // on a retry (study_pack_entitlements' own stripe_session_id guard above
  // already prevents this code from being reached twice for the same
  // session, but the column exists for the same traceability every other
  // product's invoice row has).
  await supabase.from('invoices').insert({
    student_id: profileId,
    description: `Apex Advantage Study Pack — ${packName}`,
    amount_cents: amountCents,
    status: 'paid',
    product: 'study_pack',
    stripe_session_id: session.id,
  })

  if (email) {
    await sendEmail(supabase, email, `You're in — ${packName}`,
      template(`
        <h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Your payment went through!</h2>
        <p style="color:#1F2937;font-size:15px;line-height:1.7;">${packName} is unlocked for life on your Apex Advantage account -- lessons, Scenario Lab, Checkride Corner, and the Mastery Check are all ready whenever you are.</p>
        <a href="${purchaseCtaUrl('study_pack_unlock', '#study-packs')}" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">Start Studying →</a>
      `))
  }
}

// $400 Private Pilot Ground School full-course pack -- a separate,
// alternative product to the existing $25/class flow just below, not a
// replacement for it. Mirrors handleUnlockCheckridePrep's shape exactly
// (same refund-and-alert-admin fallback if the flag update somehow
// fails after Stripe has already captured payment), just against
// private_pilot_ground_school_pack_unlocked instead of
// checkride_prep_unlocked.
// Post-purchase upgrade: identical mechanics to handleUnlockGroundSchoolPack
// (same flag, same refund-on-failure fallback), but re-verifies server-side
// that this profile genuinely has a prior paid enrollment before granting
// the pack -- defense in depth alongside create-checkout-session's own
// check at session-creation time, matching this codebase's established
// two-layer pattern (see v63.sql's duplicate-registration guard for the
// same edge-function-plus-RPC precedent). By the time this webhook fires,
// Stripe has already captured the (discounted) payment, so a failure here
// is a fulfillment problem, not a gate -- refund and alert admin, same as
// the unlock handler below.
async function handleUpgradeGroundSchoolPack(supabase: any, session: Stripe.Checkout.Session) {
  const profileId = session.metadata?.profile_id as string
  const amountCents = session.amount_total ?? 0
  const email = session.customer_details?.email || session.customer_email

  if (!profileId) throw new Error('No profile_id on checkout session metadata')

  // Scoped to PPL the same way create-checkout-session's own check is --
  // enroll_in_ground_school_via_pack() (v57.sql) only ever unlocks the
  // PPL pack for a PPL class, so a paid enrollment in a future non-PPL
  // course shouldn't count as the "prior paid enrollment" this defense-
  // in-depth check exists to verify.
  const { data: paidEnrollments } = await supabase
    .from('scheduled_ground_class_enrollments')
    .select('id, scheduled_ground_class:scheduled_ground_classes(course_id)')
    .eq('profile_id', profileId)
    .eq('payment_status', 'paid')

  const pplPaidEnrollments = (paidEnrollments || []).filter((row: any) => row.scheduled_ground_class?.course_id === 'PPL')

  if (!pplPaidEnrollments.length) {
    await sendEmail(supabase, ADMIN_NOTIFICATION_EMAIL, 'ACTION NEEDED: Ground School upgrade paid with no prior enrollment on file',
      template(`
        <h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Review this manually</h2>
        <p style="color:#1F2937;font-size:15px;line-height:1.7;">profile_id ${profileId} (${email ?? 'no email on session'}) completed a Ground School upgrade payment, but has no paid class enrollment on file server-side. The pack was NOT granted automatically -- verify manually before unlocking, and consider a refund if this doesn't check out.</p>
      `))
    throw new Error(`Upgrade payment for profile ${profileId} has no verifiable prior paid enrollment`)
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, checkride_prep_unlocked')
    .eq('id', profileId)
    .maybeSingle()
  const fullName = profile?.full_name || 'there'
  // Same full-course Checkride Prep bonus as handleUnlockGroundSchoolPack --
  // an upgrade payment also results in full-course ownership, so it earns
  // the same free bonus. See that function's comment for the reasoning.
  const hadCheckridePrepAlready = !!profile?.checkride_prep_unlocked

  const { data: unlockedProfile, error: unlockError } = await supabase
    .from('profiles')
    .update({ private_pilot_ground_school_pack_unlocked: true, checkride_prep_unlocked: true })
    .eq('id', profileId)
    .select('id, private_pilot_ground_school_pack_unlocked, checkride_prep_unlocked')
    .maybeSingle()

  if (unlockError || !unlockedProfile?.private_pilot_ground_school_pack_unlocked || !unlockedProfile?.checkride_prep_unlocked) {
    if (session.payment_intent) {
      try {
        await stripe.refunds.create({ payment_intent: session.payment_intent as string })
      } catch (refundErr) {
        console.error('stripe-webhook: refund failed after ground school upgrade failure', refundErr)
      }
    }
    await sendEmail(supabase, ADMIN_NOTIFICATION_EMAIL, 'ACTION NEEDED: Ground School upgrade failed after payment',
      template(`
        <h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">A paid upgrade failed to apply</h2>
        <p style="color:#1F2937;font-size:15px;line-height:1.7;">profile_id ${profileId} (${email ?? 'no email on session'}) paid to upgrade to the Private Pilot Ground School pack, but the unlock could not be applied${unlockError ? ': ' + unlockError.message : ' (profile not found)'}. A refund has been attempted automatically. Check Stripe and the profiles table to confirm and follow up with the customer.</p>
      `))
    throw unlockError || new Error(`Ground School upgrade unlock flag was not set for profile ${profileId}`)
  }

  await supabase.from('invoices').insert({
    student_id: profileId,
    description: 'Apex Advantage Private Pilot Ground School — Upgrade to Full Course',
    amount_cents: amountCents,
    status: 'paid',
    product: 'ground_school_pack_upgrade',
    stripe_session_id: session.id,
  })

  await supabase.from('portal_events').insert({
    profile_id: profileId,
    event_type: 'ground_school_pack_upgraded',
    metadata: { amount_cents: amountCents, credited_cents: session.metadata?.credited_cents },
  })

  if (!hadCheckridePrepAlready) {
    await supabase.from('portal_events').insert({
      profile_id: profileId,
      event_type: 'checkride_prep_included_with_ground_school',
      metadata: { amount_cents: amountCents, source: 'ground_school_upgrade_purchase' },
    })
  }

  if (email) {
    const bonusLine = hadCheckridePrepAlready
      ? ''
      : `<p style="color:#1F2937;font-size:15px;line-height:1.7;">As a complete-course member, your Apex Advantage Checkride Prep Pack (normally $29) is included free — it's already unlocked on your account.</p>`
    await sendEmail(supabase, email, "You're upgraded — Private Pilot Ground School",
      template(`
        <h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">You're all in, ${fullName.split(' ')[0]}!</h2>
        <p style="color:#1F2937;font-size:15px;line-height:1.7;">Your upgrade payment went through — every Private Pilot ground school class is now unlocked on your account, no per-session charge. Register for any upcoming session from your portal.</p>
        <p style="color:#1F2937;font-size:15px;line-height:1.7;">As a complete-course member, you'll also have access to recordings of every class in your portal — including ones you can't make live.</p>
        ${bonusLine}
        <a href="${purchaseCtaUrl('ground_school_upgrade', '#ground-school')}" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">See Upcoming Classes →</a>
      `))
  }
}

async function handleUnlockGroundSchoolPack(supabase: any, session: Stripe.Checkout.Session) {
  const profileId = session.metadata?.profile_id as string
  const amountCents = session.amount_total ?? 0
  const email = session.customer_details?.email || session.customer_email

  if (!profileId) throw new Error('No profile_id on checkout session metadata')

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, checkride_prep_unlocked')
    .eq('id', profileId)
    .maybeSingle()
  const fullName = profile?.full_name || 'there'
  // Full-course bonus: a $400 purchase includes the $29 Checkride Prep
  // Pack free (individual $25/class purchases do not touch this flag at
  // all -- see handleGroundSchoolRegistration below). If the member
  // already owns Checkride Prep from a separate standalone purchase, this
  // just re-sets the same flag to true (a no-op) rather than creating a
  // second entitlement -- tracked here only to skip the bonus-specific
  // event/email copy below so we never imply a purchase or credit that
  // didn't happen.
  const hadCheckridePrepAlready = !!profile?.checkride_prep_unlocked

  const { data: unlockedProfile, error: unlockError } = await supabase
    .from('profiles')
    .update({ private_pilot_ground_school_pack_unlocked: true, checkride_prep_unlocked: true })
    .eq('id', profileId)
    .select('id, private_pilot_ground_school_pack_unlocked, checkride_prep_unlocked')
    .maybeSingle()

  if (unlockError || !unlockedProfile?.private_pilot_ground_school_pack_unlocked || !unlockedProfile?.checkride_prep_unlocked) {
    if (session.payment_intent) {
      try {
        await stripe.refunds.create({ payment_intent: session.payment_intent as string })
      } catch (refundErr) {
        console.error('stripe-webhook: refund failed after ground school pack unlock failure', refundErr)
      }
    }
    await sendEmail(supabase, ADMIN_NOTIFICATION_EMAIL, 'ACTION NEEDED: Ground School Pack unlock failed after payment',
      template(`
        <h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">A paid unlock failed to apply</h2>
        <p style="color:#1F2937;font-size:15px;line-height:1.7;">profile_id ${profileId} (${email ?? 'no email on session'}) paid for the Private Pilot Ground School pack, but the unlock could not be applied${unlockError ? ': ' + unlockError.message : ' (profile not found)'}. A refund has been attempted automatically. Check Stripe and the profiles table to confirm and follow up with the customer.</p>
      `))
    throw unlockError || new Error(`Ground School Pack unlock flag was not set for profile ${profileId}`)
  }

  await supabase.from('invoices').insert({
    student_id: profileId,
    description: 'Apex Advantage Private Pilot Ground School — Full Course',
    amount_cents: amountCents,
    status: 'paid',
    product: 'ground_school_pack',
    stripe_session_id: session.id,
  })

  await supabase.from('portal_events').insert({
    profile_id: profileId,
    event_type: 'ground_school_pack_purchased',
    metadata: { amount_cents: amountCents },
  })

  // Separate, distinctly-named event from 'premium_unlocked' (the standalone
  // $29 purchase) so the Marketing & Funnel dashboard can tell a paid
  // Checkride Prep unlock apart from one granted free as part of this
  // bundle. Not logged (and not mentioned in the email below) when the
  // member already had Checkride Prep -- nothing new was actually granted.
  if (!hadCheckridePrepAlready) {
    await supabase.from('portal_events').insert({
      profile_id: profileId,
      event_type: 'checkride_prep_included_with_ground_school',
      metadata: { amount_cents: amountCents, source: 'ground_school_full_course_purchase' },
    })
  }

  if (email) {
    const bonusLine = hadCheckridePrepAlready
      ? ''
      : `<p style="color:#1F2937;font-size:15px;line-height:1.7;">As a complete-course member, your Apex Advantage Checkride Prep Pack (normally $29) is included free — it's already unlocked on your account.</p>`
    await sendEmail(supabase, email, "You're unlocked — Private Pilot Ground School",
      template(`
        <h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">You're in, ${fullName.split(' ')[0]}!</h2>
        <p style="color:#1F2937;font-size:15px;line-height:1.7;">Your payment went through — every Private Pilot ground school class is now unlocked on your account. Register for any upcoming session from your portal, no per-session charge.</p>
        <p style="color:#1F2937;font-size:15px;line-height:1.7;">As a complete-course member, you'll also have access to recordings of every class in your portal — including ones you can't make live.</p>
        ${bonusLine}
        <a href="${purchaseCtaUrl('ground_school_pack', '#ground-school')}" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">See Upcoming Classes →</a>
      `))
  }
}

async function handleGroundSchoolRegistration(supabase: any, session: Stripe.Checkout.Session) {
  const sessionId = session.metadata?.session_id as string
  const scheduledClassId = session.metadata?.scheduled_class_id as string
  const fullName = (session.metadata?.full_name as string) || 'Student'
  const email = (session.metadata?.email as string) || session.customer_details?.email || session.customer_email
  const amountCents = session.amount_total ?? 0

  if (!sessionId && !scheduledClassId) throw new Error('No ground school id on checkout session metadata')
  if (!email) throw new Error('No email on checkout session')

  // Case-insensitive on purpose (bug sweep, Oct 2026) -- see escapeIlike()'s
  // own comment above; matches the fix in create-free-account/index.ts and
  // create-checkout-session/index.ts.
  const { data: matchingProfile } = await supabase
    .from('profiles')
    .select('id')
    .ilike('email', escapeIlike(email))
    .maybeSingle()

  if (scheduledClassId) {
    // Revenue Funnel + Attribution Integrity sprint (Section 5) -- without
    // this, a retry of an already-successful run would hit
    // confirm_scheduled_ground_class_enrollment's own stripe_session_id
    // unique constraint (scheduled_ground_class_enrollments, v57.sql),
    // which this handler currently treats as a genuine enrollment
    // failure -- refunding an already-correctly-enrolled student and
    // telling them the class filled up or their registration failed.
    const { data: existingEnrollment } = await supabase
      .from('scheduled_ground_class_enrollments')
      .select('id')
      .eq('stripe_session_id', session.id)
      .maybeSingle()
    if (existingEnrollment) return

    const { data: scheduledClass } = await supabase
      .from('scheduled_ground_classes')
      .select('id, title, lesson_title, class_date, start_time, timezone, meeting_url')
      .eq('id', scheduledClassId)
      .maybeSingle()

    // Explicit p_payment_status is required, not cosmetic: production has
    // (had, as of v110) two overloads of this RPC sharing these same six
    // parameter names/types, the other adding a seventh
    // (p_payment_status) with a DEFAULT of 'paid'. Calling with exactly
    // these six named parameters -- which this call did until this fix --
    // is genuinely ambiguous to Postgres's function resolver ("function
    // ... is not unique") regardless of role or grants, and was
    // confirmed live in production to be silently failing every paid
    // scheduled-class Ground School registration, which stripe-webhook's
    // catch block below then refunded. Passing p_payment_status here
    // makes the call unambiguous on its own even before v110 drops the
    // six-argument overload outright -- see
    // supabase-portal-schema-v110-ground-school-rpc-overload-fix.sql and
    // SPRINT_0_PHASE_2B_HOTFIX_REPORT.md for the full incident writeup.
    const { error: enrollError } = await supabase.rpc('confirm_scheduled_ground_class_enrollment', {
      p_scheduled_ground_class_id: scheduledClassId,
      p_full_name: fullName,
      p_email: email,
      p_profile_id: matchingProfile?.id ?? null,
      p_stripe_session_id: session.id,
      p_amount_cents: amountCents,
      p_payment_status: 'paid',
    })
    if (enrollError) {
      // confirm_scheduled_ground_class_enrollment (v57) raises several
      // distinct errors -- not just capacity. It also rejects when the
      // class was canceled/unpublished or its date already passed
      // between checkout and this webhook running. Stripe has already
      // captured the payment by this point (checkout.session.completed
      // only fires after a successful charge), so every one of these
      // still needs a refund -- but only the capacity message is
      // actually "the class filled up". Mislabeling the others as that
      // told students a false reason and hid the real one from admins
      // (e.g. a class getting canceled out from under an in-flight
      // payment).
      if (session.payment_intent) {
        try {
          await stripe.refunds.create({ payment_intent: session.payment_intent as string })
        } catch (refundErr) {
          console.error('stripe-webhook: refund failed after enrollment error', refundErr)
        }
      }
      const isCapacityError = /is full/i.test(enrollError.message || '')
      if (email) {
        if (isCapacityError) {
          await sendEmail(supabase, email, 'Class full — you have been refunded',
            template(`
              <h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Sorry, ${fullName.split(' ')[0]} — that class just filled up</h2>
              <p style="color:#1F2937;font-size:15px;line-height:1.7;">Someone grabbed the last seat right as your payment came through. You have not been enrolled, and your payment has been fully refunded. Head back to the Ground School page in your portal to pick another session.</p>
            `))
        } else {
          await sendEmail(supabase, email, "Couldn't complete your registration — you have been refunded",
            template(`
              <h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Sorry, ${fullName.split(' ')[0]} — we couldn't complete that registration</h2>
              <p style="color:#1F2937;font-size:15px;line-height:1.7;">You have not been enrolled, and your payment has been fully refunded. Head back to the Ground School page in your portal to pick another session, or reach out to us if you'd like help finding one.</p>
            `))
        }
      }
      if (!isCapacityError) {
        await sendEmail(supabase, ADMIN_NOTIFICATION_EMAIL, 'ACTION NEEDED: Ground school enrollment failed after payment (non-capacity)',
          template(`
            <h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">A paid ground school registration failed to apply</h2>
            <p style="color:#1F2937;font-size:15px;line-height:1.7;">${email ?? 'unknown email'} paid for scheduled_ground_class ${scheduledClassId}, but enrollment failed for a reason other than the class being full: "${enrollError.message}". A refund has been attempted automatically and the student was told their registration couldn't be completed (not that the class was full). Check whether the class was canceled/unpublished or its date passed while this payment was in flight, and follow up with the customer if needed.</p>
          `))
      }
      throw enrollError
    }

    await supabase.from('portal_events').insert({
      profile_id: matchingProfile?.id ?? null,
      event_type: 'ground_school_purchased',
      metadata: { scheduled_class_id: scheduledClassId, amount_cents: amountCents },
    })

    const when = scheduledClass
      ? new Date(`${scheduledClass.class_date}T${scheduledClass.start_time}`).toLocaleString('en-US', {
          weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit',
        })
      : ''
    const title = scheduledClass?.title || 'Ground School'
    // meeting_url is required by the DB for any class that reached
    // 'published' (supabase-portal-schema-v15.sql), but nothing in this
    // codebase ever emailed or displayed it to the student before this --
    // they'd have no way to know how to actually join the class they paid for.
    const joinLinkHtml = scheduledClass?.meeting_url
      ? `<a href="${scheduledClass.meeting_url}" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">Join the Class →</a>`
      : ''

    // GS -> Portal Growth Funnel, section 5 -- portal-activation section
    // added below the class confirmation, not replacing it. matchingProfile
    // (looked up above, before the enrollment insert) tells us whether this
    // is a genuinely new visitor or someone who already has a portal
    // account -- an existing member gets sent straight into the portal,
    // never back through signup. A new visitor gets the exact same
    // activation URL create-checkout-session's success_url already sends
    // them to (class_title/class_when/email/name prefill + the
    // registered=1 copy on portal-login.html), so clicking this email
    // later has identical behavior to finishing the redirect right after
    // paying. utm_source/medium/campaign here identify THIS email as the
    // attribution source for that signup, distinct from whatever ad
    // originally brought them to the landing page.
    const activationUrl = matchingProfile
      ? 'https://apexaviationtx.com/portal.html?utm_source=email&utm_medium=confirmation&utm_campaign=ground_school_registration&utm_content=existing_member#ground-school'
      : 'https://apexaviationtx.com/portal-login.html?view=signup&dest=ground-school&registered=1' +
        `&class_title=${encodeURIComponent(title)}&class_when=${encodeURIComponent(when)}` +
        `&email=${encodeURIComponent(email)}&name=${encodeURIComponent(fullName)}` +
        '&utm_source=email&utm_medium=confirmation&utm_campaign=ground_school_registration'
    const activationCtaText = matchingProfile ? 'Open Apex Advantage →' : 'Activate Your Free Student Portal →'

    await sendEmail(supabase, email, `You're registered — ${title}`,
      template(`
        <h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">You're confirmed, ${fullName.split(' ')[0]}!</h2>
        <p style="color:#1F2937;font-size:15px;line-height:1.7;">You're registered for <strong style="color:#0B1F3A">${title}</strong> on ${when}. See you there.</p>
        <p style="color:#4B5563;font-size:13px;line-height:1.7;">Live classes may be recorded so registered students can review them later in the portal.</p>
        ${joinLinkHtml}
        <hr style="border:none;border-top:1px solid #E5E7EB;margin:24px 0;" />
        <h3 style="color:#0B1F3A;margin:0 0 8px;font-size:17px;">Your Free Student Portal</h3>
        <p style="color:#1F2937;font-size:14px;line-height:1.7;">Your class is reserved. Use Apex Advantage to keep track of your Ground School training and continue studying between classes.</p>
        <p style="color:#1F2937;font-size:14px;line-height:1.7;margin:12px 0 4px;">Inside your free account:</p>
        <ul style="color:#1F2937;font-size:14px;line-height:1.9;margin:0 0 16px;padding-left:20px;">
          <li>Question of the Day</li>
          <li>Free DPE practice</li>
          <li>Your Ground School schedule</li>
          <li>Training recommendations</li>
          <li>Pilot resources</li>
        </ul>
        <a href="${activationUrl}" style="display:inline-block;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">${activationCtaText}</a>
      `))
    return
  }

  const { data: groundSession } = await supabase
    .from('ground_sessions')
    .select('title, scheduled_at, max_students')
    .eq('id', sessionId)
    .maybeSingle()

  // Revenue Funnel + Attribution Integrity sprint (Section 5) -- same
  // already-fulfilled replay guard as the scheduled-class branch above.
  // ground_registrations.stripe_session_id exists (v46.sql) though it
  // isn't itself declared unique; confirm_legacy_ground_registration
  // still isn't safe to blindly re-run (it would insert a second
  // registration row and could push someone else onto the waitlist a
  // second time), so this checks explicitly rather than relying on a
  // constraint violation.
  const { data: existingLegacyRegistration } = await supabase
    .from('ground_registrations')
    .select('id')
    .eq('stripe_session_id', session.id)
    .maybeSingle()
  if (existingLegacyRegistration) return

  // Row-locked RPC (see confirm_legacy_ground_registration, v46) so
  // concurrent payments near the last seat can't both read a stale
  // count and both get confirmed -- mirrors the newer scheduled-class
  // path's confirm_scheduled_ground_class_enrollment locking pattern.
  const { data: newRegistration, error: registrationError } = await supabase.rpc('confirm_legacy_ground_registration', {
    p_session_id: sessionId,
    p_full_name: fullName,
    p_email: email,
    p_profile_id: matchingProfile?.id ?? null,
    p_stripe_session_id: session.id,
    p_amount_cents: amountCents,
  })
  if (registrationError) throw registrationError

  const isWaitlisted = !!newRegistration?.is_waitlisted

  // Conversion event for the Phase 5 admin analytics dashboard -- see
  // the matching comment in handleUnlockCheckridePrep(). profile_id can
  // be null here (no matching profile for this email, e.g. a walk-in who
  // paid online without a portal account) -- still logged for aggregate
  // revenue/funnel counting even when it can't be attributed to a member.
  await supabase.from('portal_events').insert({
    profile_id: matchingProfile?.id ?? null,
    event_type: 'ground_school_purchased',
    metadata: { session_id: sessionId, amount_cents: amountCents, is_waitlisted: isWaitlisted },
  })

  const when = groundSession
    ? new Date(groundSession.scheduled_at).toLocaleString('en-US', {
        weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit',
      })
    : ''
  const title = groundSession?.title || 'Ground School'

  if (isWaitlisted) {
    await sendEmail(supabase, email, `Waitlisted — ${title}`,
      template(`
        <h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">You're on the waitlist</h2>
        <p style="color:#1F2937;font-size:15px;line-height:1.7;">${title} on ${when} filled up right as your payment came through. You're first on the waitlist — we'll email you the moment a spot opens, and refund you in full if one doesn't.</p>
      `))
  } else {
    await sendEmail(supabase, email, `You're registered — ${title}`,
      template(`
        <h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">You're confirmed, ${fullName.split(' ')[0]}!</h2>
        <p style="color:#1F2937;font-size:15px;line-height:1.7;">You're registered for <strong style="color:#0B1F3A">${title}</strong> on ${when}. See you there.</p>
      `))
  }
}

// Apex Operations -- the invoice row already exists (staff created it in
// Billing.jsx); this only ever updates it. The WHERE status <> 'paid'
// guard is the idempotency check: a Stripe retry of an already-
// processed event finds zero rows updated and does nothing further,
// rather than re-sending the in-app notification below.
async function handlePayInvoice(supabase: any, session: Stripe.Checkout.Session) {
  const invoiceId = session.metadata?.invoice_id as string
  if (!invoiceId) throw new Error('Missing invoice_id on checkout session')

  const { data: updated, error } = await supabase
    .from('invoices')
    .update({ status: 'paid', stripe_session_id: session.id })
    .eq('id', invoiceId)
    .neq('status', 'paid')
    .select('id, student_id, amount_cents')
    .maybeSingle()
  if (error) throw error
  if (!updated) return // already processed on a prior attempt, or invoice was deleted

  await supabase.from('notifications').insert({
    user_id: updated.student_id,
    title: 'Invoice Paid',
    body: `Your payment of $${(updated.amount_cents / 100).toFixed(2)} was received. Thanks!`,
    type: 'success',
    link: '/billing',
  })
}

async function handleMockOralBooking(supabase: any, session: Stripe.Checkout.Session) {
  const profileId = (session.metadata?.profile_id as string) || null
  const fullName = (session.metadata?.full_name as string) || 'Student'
  const email = (session.metadata?.email as string) || session.customer_details?.email || session.customer_email
  const amountCents = session.amount_total ?? 0

  if (!email) throw new Error('No email on checkout session')

  const { error: insertError } = await supabase.from('mock_oral_requests').insert({
    profile_id: profileId,
    full_name: fullName,
    email,
    stripe_session_id: session.id,
    amount_cents: amountCents,
  })
  if (insertError) {
    // Revenue Funnel + Attribution Integrity sprint (Section 5) -- same
    // "already fulfilled this exact session" replay guard as
    // handleUnlockCheckridePrep/handleUnlockStudyPack. mock_oral_requests.
    // stripe_session_id is UNIQUE (v28.sql); without this check, a retry
    // of an already-successful run would throw here every time (the
    // booking and both confirmation emails already went out on the first
    // run) and never actually resolve.
    if (insertError.code === '23505' && insertError.message?.includes('stripe_session_id')) return
    throw insertError
  }

  // Financial Reporting Accuracy fix (v153) -- same gap as Study Packs:
  // mock_oral_requests.amount_cents was never mirrored into invoices, so
  // this product's revenue was invisible to both "Total Platform Revenue"
  // (admin dashboard) and the Marketing & Funnel Revenue dashboard.
  await supabase.from('invoices').insert({
    student_id: profileId,
    description: '60-Minute Mock Oral',
    amount_cents: amountCents,
    status: 'paid',
    product: 'mock_oral',
    stripe_session_id: session.id,
  })

  await sendEmail(supabase, email, "You're booked — 60-Minute Mock Oral",
    template(`
      <h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Thanks, ${fullName.split(' ')[0]}!</h2>
      <p style="color:#1F2937;font-size:15px;line-height:1.7;">Your Mock Oral is paid for. Andrew will reach out shortly by email to schedule your 1:1 session at a time that works for you.</p>
    `))

  await sendEmail(supabase, ADMIN_NOTIFICATION_EMAIL, `New Mock Oral request — ${fullName}`,
    template(`
      <h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">New Mock Oral request</h2>
      <p style="color:#1F2937;font-size:15px;line-height:1.7;"><strong style="color:#0B1F3A">${fullName}</strong> (${email}) just paid for a 60-Minute Mock Oral. Schedule a time with them and update the request in the CRM under Mock Oral Requests.</p>
    `))
}

// Apex Advantage Mock Orals ($129/2-hour, distinct from the 60-minute
// request-queue product above). The atomic slot claim below is the
// entire double-booking safeguard for this product -- see
// supabase-portal-schema-v97.sql's header comment for the full
// reasoning. A claim failure here is the ordinary, expected outcome of
// two students racing for the same slot (like Ground School hitting
// capacity) -- refund and tell the student plainly, no admin alert.
// Any OTHER failure after a successful claim (e.g. the booking insert
// itself failing) is a genuine incident -- refund AND alert admin,
// matching handleGroundSchoolRegistration's non-capacity branch.
async function handleMockOralBookingV2(supabase: any, session: Stripe.Checkout.Session) {
  const profileId = (session.metadata?.profile_id as string) || null
  const productId = session.metadata?.product_id as string
  const availabilityId = session.metadata?.availability_id as string
  const fullName = (session.metadata?.full_name as string) || 'Student'
  const email = (session.metadata?.email as string) || session.customer_details?.email || session.customer_email
  const amountCents = session.amount_total ?? 0

  if (!email) throw new Error('No email on checkout session')
  if (!profileId || !productId || !availabilityId) throw new Error('Missing mock oral metadata on checkout session')

  // Revenue Funnel + Attribution Integrity sprint (Section 5) -- without
  // this, a retry of an already-successful run would find the slot no
  // longer 'open' (this handler itself claimed it) and wrongly conclude
  // "someone else took this slot," refunding a customer who is already
  // correctly booked and telling them their payment was returned. Checked
  // before touching the slot at all -- mock_oral_bookings.stripe_session_id
  // is UNIQUE (supabase-portal-schema-v97.sql).
  const { data: existingBooking } = await supabase.from('mock_oral_bookings').select('id').eq('stripe_session_id', session.id).maybeSingle()
  if (existingBooking) return

  async function refundAndNotifyFull() {
    if (session.payment_intent) {
      try {
        await stripe.refunds.create({ payment_intent: session.payment_intent as string })
      } catch (refundErr) {
        console.error('stripe-webhook: refund failed after mock oral slot claim loss', refundErr)
      }
    }
    await sendEmail(supabase, email, 'That time slot was just taken — you have been refunded',
      template(`
        <h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Sorry, ${fullName.split(' ')[0]} — that time was just booked</h2>
        <p style="color:#1F2937;font-size:15px;line-height:1.7;">Someone booked that exact time right as your payment came through. You have not been booked, and your payment has been fully refunded. Head back to the Mock Oral page to pick another time.</p>
      `))
  }

  // The single atomic operation this whole flow depends on: only
  // succeeds if the slot is still 'open' at this exact moment, and the
  // UPDATE's row lock means two simultaneous webhook deliveries for the
  // same slot can never both succeed.
  const { data: claimedSlot, error: claimError } = await supabase
    .from('mock_oral_availability')
    .update({ status: 'booked', updated_at: new Date().toISOString() })
    .eq('id', availabilityId)
    .eq('status', 'open')
    .select('id, instructor_id, class_date, start_time, timezone')
    .maybeSingle()

  if (claimError) {
    if (session.payment_intent) {
      try { await stripe.refunds.create({ payment_intent: session.payment_intent as string }) } catch (e) { console.error('stripe-webhook: refund failed after mock oral claim error', e) }
    }
    await sendEmail(supabase, ADMIN_NOTIFICATION_EMAIL, 'ACTION NEEDED: Mock Oral slot claim failed after payment',
      template(`<p style="color:#1F2937;font-size:15px;line-height:1.7;">${email} paid for Mock Oral product ${productId}, slot ${availabilityId}, but claiming the slot errored: ${claimError.message}. Refund attempted automatically. Check mock_oral_availability manually.</p>`))
    throw claimError
  }

  if (!claimedSlot) {
    await refundAndNotifyFull()
    return
  }

  const { data: profile } = await supabase.from('profiles').select('phone').eq('id', profileId).maybeSingle()
  const { error: bookingError } = await supabase.from('mock_oral_bookings').insert({
    product_id: productId,
    profile_id: profileId,
    instructor_id: claimedSlot.instructor_id,
    availability_id: claimedSlot.id,
    full_name: fullName,
    email,
    phone: profile?.phone || null,
    stripe_session_id: session.id,
    amount_cents: amountCents,
  })

  if (bookingError) {
    // The slot is already claimed but the booking row failed to write --
    // release the slot back to open so it isn't permanently stuck
    // 'booked' with nothing behind it, then refund and alert admin like
    // any other genuine fulfillment failure.
    await supabase.from('mock_oral_availability').update({ status: 'open', updated_at: new Date().toISOString() }).eq('id', claimedSlot.id)
    if (session.payment_intent) {
      try { await stripe.refunds.create({ payment_intent: session.payment_intent as string }) } catch (e) { console.error('stripe-webhook: refund failed after mock oral booking insert error', e) }
    }
    await sendEmail(supabase, ADMIN_NOTIFICATION_EMAIL, 'ACTION NEEDED: Mock Oral booking failed after payment',
      template(`<p style="color:#1F2937;font-size:15px;line-height:1.7;">${email} paid for Mock Oral product ${productId}, but the booking record failed to save: ${bookingError.message}. The slot has been released and a refund attempted automatically. Check manually and follow up with the customer.</p>`))
    throw bookingError
  }

  // Financial Reporting Accuracy fix (v153) -- same gap as the legacy Mock
  // Oral/Study Pack products: mock_oral_bookings.amount_cents was never
  // mirrored into invoices, so this product's revenue was invisible to
  // both "Total Platform Revenue" and the Marketing & Funnel dashboard.
  await supabase.from('invoices').insert({
    student_id: profileId,
    description: 'Apex Advantage Mock Oral (Private Pilot)',
    amount_cents: amountCents,
    status: 'paid',
    product: 'mock_oral_v2',
    stripe_session_id: session.id,
  })

  const when = new Date(`${claimedSlot.class_date}T${claimedSlot.start_time}`).toLocaleString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit',
  })
  const tzAbbr = ({ 'America/Chicago': 'CT', 'America/New_York': 'ET', 'America/Denver': 'MT', 'America/Los_Angeles': 'PT', 'UTC': 'UTC' } as Record<string, string>)[claimedSlot.timezone] || claimedSlot.timezone

  await sendEmail(supabase, email, 'Your Apex Advantage Mock Oral Is Booked',
    template(`
      <h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">You're booked, ${fullName.split(' ')[0]}!</h2>
      <p style="color:#1F2937;font-size:15px;line-height:1.7;">Your Private Pilot Mock Oral is confirmed for <strong style="color:#0B1F3A">${when} ${tzAbbr}</strong> — up to 2 hours, live 1:1 with an Apex Advantage instructor.</p>
      <p style="color:#1F2937;font-size:15px;line-height:1.7;">Next step: complete your intake questionnaire so your instructor can tailor the session to your aircraft and training.</p>
      <a href="${purchaseCtaUrl('mock_oral_booking', '#mock-oral')}" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">Complete Intake →</a>
      <hr style="border:none;border-top:1px solid #E5E7EB;margin:24px 0;" />
      <p style="color:#4B5563;font-size:13px;line-height:1.7;">Have ready if applicable: your student pilot certificate and medical, your aircraft's POH/AFM, a current sectional or EFB, and your Knowledge Test Report if you have one (you can also upload it during intake).</p>
    `))

  await sendEmail(supabase, ADMIN_NOTIFICATION_EMAIL, `New Mock Oral booking — ${fullName}`,
    template(`<p style="color:#1F2937;font-size:15px;line-height:1.7;"><strong style="color:#0B1F3A">${fullName}</strong> (${email}) booked a Mock Oral for ${when} ${tzAbbr}. ${claimedSlot.instructor_id ? 'Instructor already assigned.' : 'No instructor assigned to this slot yet — assign one from the Mock Oral admin dashboard.'}</p>`))
}

// purpose: 'book-private-instruction' (also reached by signup-and-book-
// private-instruction -- see create-checkout-session's comment on why
// that one-step signup variant keeps the same metadata.purpose). Same
// atomic-claim/refund-on-failure structure as handleMockOralBookingV2,
// minus product_id (Private Instruction is a single flat rate, not a
// catalog).
async function handlePrivateInstructionBooking(supabase: any, session: Stripe.Checkout.Session) {
  const profileId = (session.metadata?.profile_id as string) || null
  const availabilityId = session.metadata?.availability_id as string
  const fullName = (session.metadata?.full_name as string) || 'Student'
  const email = (session.metadata?.email as string) || session.customer_details?.email || session.customer_email
  const amountCents = session.amount_total ?? 0

  if (!email) throw new Error('No email on checkout session')
  if (!profileId || !availabilityId) throw new Error('Missing private instruction metadata on checkout session')

  // Same idempotency-on-retry guard as handleMockOralBookingV2 -- without
  // this, a retried delivery of an already-successful run would find the
  // slot no longer 'open' and wrongly refund an already-booked customer.
  const { data: existingBooking } = await supabase.from('private_instruction_bookings').select('id').eq('stripe_session_id', session.id).maybeSingle()
  if (existingBooking) return

  async function refundAndNotifyFull() {
    if (session.payment_intent) {
      try {
        await stripe.refunds.create({ payment_intent: session.payment_intent as string })
      } catch (refundErr) {
        console.error('stripe-webhook: refund failed after private instruction slot claim loss', refundErr)
      }
    }
    await sendEmail(supabase, email, 'That time slot was just taken — you have been refunded',
      template(`
        <h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Sorry, ${fullName.split(' ')[0]} — that time was just booked</h2>
        <p style="color:#1F2937;font-size:15px;line-height:1.7;">Someone booked that exact time right as your payment came through. You have not been booked, and your payment has been fully refunded. Head back to the Private Instruction page to pick another time.</p>
      `))
  }

  // The single atomic operation this whole flow depends on -- identical
  // reasoning to handleMockOralBookingV2.
  const { data: claimedSlot, error: claimError } = await supabase
    .from('private_instruction_availability')
    .update({ status: 'booked', updated_at: new Date().toISOString() })
    .eq('id', availabilityId)
    .eq('status', 'open')
    .select('id, instructor_id, class_date, start_time, timezone')
    .maybeSingle()

  if (claimError) {
    if (session.payment_intent) {
      try { await stripe.refunds.create({ payment_intent: session.payment_intent as string }) } catch (e) { console.error('stripe-webhook: refund failed after private instruction claim error', e) }
    }
    await sendEmail(supabase, ADMIN_NOTIFICATION_EMAIL, 'ACTION NEEDED: Private Instruction slot claim failed after payment',
      template(`<p style="color:#1F2937;font-size:15px;line-height:1.7;">${email} paid for a Private Instruction slot ${availabilityId}, but claiming the slot errored: ${claimError.message}. Refund attempted automatically. Check private_instruction_availability manually.</p>`))
    throw claimError
  }

  if (!claimedSlot) {
    await refundAndNotifyFull()
    return
  }

  const { data: profile } = await supabase.from('profiles').select('phone').eq('id', profileId).maybeSingle()
  const { error: bookingError } = await supabase.from('private_instruction_bookings').insert({
    profile_id: profileId,
    instructor_id: claimedSlot.instructor_id,
    availability_id: claimedSlot.id,
    full_name: fullName,
    email,
    phone: profile?.phone || null,
    stripe_session_id: session.id,
    amount_cents: amountCents,
  })

  if (bookingError) {
    await supabase.from('private_instruction_availability').update({ status: 'open', updated_at: new Date().toISOString() }).eq('id', claimedSlot.id)
    if (session.payment_intent) {
      try { await stripe.refunds.create({ payment_intent: session.payment_intent as string }) } catch (e) { console.error('stripe-webhook: refund failed after private instruction booking insert error', e) }
    }
    await sendEmail(supabase, ADMIN_NOTIFICATION_EMAIL, 'ACTION NEEDED: Private Instruction booking failed after payment',
      template(`<p style="color:#1F2937;font-size:15px;line-height:1.7;">${email} paid for a Private Instruction slot, but the booking record failed to save: ${bookingError.message}. The slot has been released and a refund attempted automatically. Check manually and follow up with the customer.</p>`))
    throw bookingError
  }

  await supabase.from('invoices').insert({
    student_id: profileId,
    description: 'Apex Advantage Private Instruction (1 hour)',
    amount_cents: amountCents,
    status: 'paid',
    product: 'private_instruction',
    stripe_session_id: session.id,
  })

  const when = new Date(`${claimedSlot.class_date}T${claimedSlot.start_time}`).toLocaleString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit',
  })
  const tzAbbr = ({ 'America/Chicago': 'CT', 'America/New_York': 'ET', 'America/Denver': 'MT', 'America/Los_Angeles': 'PT', 'UTC': 'UTC' } as Record<string, string>)[claimedSlot.timezone] || claimedSlot.timezone

  await sendEmail(supabase, email, 'Your Apex Advantage Private Instruction Is Booked',
    template(`
      <h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">You're booked, ${fullName.split(' ')[0]}!</h2>
      <p style="color:#1F2937;font-size:15px;line-height:1.7;">Your 1-on-1 Private Instruction session is confirmed for <strong style="color:#0B1F3A">${when} ${tzAbbr}</strong>.</p>
      <p style="color:#1F2937;font-size:15px;line-height:1.7;">Come with whatever you want to work on — ground school content, checkride or oral prep, a specific weak area, or anything else.</p>
      <a href="${purchaseCtaUrl('private_instruction_booking', '#private-instruction')}" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">View My Booking →</a>
    `))

  await sendEmail(supabase, ADMIN_NOTIFICATION_EMAIL, `New Private Instruction booking — ${fullName}`,
    template(`<p style="color:#1F2937;font-size:15px;line-height:1.7;"><strong style="color:#0B1F3A">${fullName}</strong> (${email}) booked Private Instruction for ${when} ${tzAbbr}. ${claimedSlot.instructor_id ? 'Instructor already assigned.' : 'No instructor assigned to this slot yet — assign one from the Private Instruction admin dashboard.'}</p>`))
}

// Stripe's real subscription statuses don't map 1:1 onto
// member_subscriptions.status's CHECK constraint (active, trialing,
// past_due, canceled, incomplete) -- every value Stripe can actually
// send is mapped here so an unrecognized status can never silently
// fail the constraint the way an unmapped 'launch' tier once did on
// portal_access_purchases (see v43's fix for that bug).
function mapStripeStatus(status: Stripe.Subscription.Status): string {
  if (status === 'incomplete_expired') return 'canceled'
  if (status === 'unpaid' || status === 'paused') return 'past_due'
  return status // active | trialing | past_due | canceled | incomplete
}

async function handleJoinMembership(supabase: any, session: Stripe.Checkout.Session) {
  const profileId = session.metadata?.profile_id as string
  const tier = (session.metadata?.tier as string) === 'annual' ? 'annual' : 'monthly'
  if (!profileId) throw new Error('No profile_id on checkout session metadata')
  if (!session.subscription) throw new Error('No subscription id on checkout session')

  const subscription = await stripe.subscriptions.retrieve(session.subscription as string)
  const price = subscription.items.data[0]?.price
  const amountCents = session.amount_total ?? price?.unit_amount ?? 0

  const { error: subError } = await supabase.from('member_subscriptions').upsert({
    profile_id: profileId,
    tier,
    status: mapStripeStatus(subscription.status),
    stripe_customer_id: subscription.customer as string,
    stripe_subscription_id: subscription.id,
    stripe_price_id: price?.id ?? null,
    current_period_start: new Date(subscription.current_period_start * 1000).toISOString(),
    current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
    cancel_at_period_end: subscription.cancel_at_period_end,
    last_webhook_event: 'checkout.session.completed',
    updated_at: new Date().toISOString(),
  }, { onConflict: 'stripe_subscription_id' })
  if (subError) console.error('stripe-webhook: member_subscriptions upsert failed', subError)

  // Financial Reporting Accuracy fix (v153) -- membership revenue (new
  // signup charge) had NO server-side dollar record anywhere -- not in
  // invoices, not in member_subscriptions (which only tracks status/
  // period dates, never an amount). Unlike every other purpose handler in
  // this file, member_subscriptions.upsert() above is keyed on
  // stripe_subscription_id, not stripe_session_id, and genuinely does not
  // protect against a retry of this same checkout.session.completed event
  // re-running this far -- so, uniquely among the invoices.insert() calls
  // in this file, this one needs its own stripe_session_id conflict check
  // rather than relying on an earlier table's guard to prevent ever
  // reaching it twice.
  const { error: invoiceError } = await supabase.from('invoices').insert({
    student_id: profileId,
    description: `Apex Advantage Membership — ${tier} (new)`,
    amount_cents: amountCents,
    status: 'paid',
    product: 'membership',
    stripe_session_id: session.id,
  })
  if (invoiceError && !(invoiceError.code === '23505' && invoiceError.message?.includes('stripe_session_id'))) {
    console.error('stripe-webhook: membership invoice insert failed', invoiceError)
  }

  const email = session.customer_details?.email || session.customer_email
  if (email) {
    await sendEmail(supabase, email, "You're in — Apex Advantage Membership",
      template(`
        <h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Welcome to Apex Advantage Membership!</h2>
        <p style="color:#1F2937;font-size:15px;line-height:1.7;">Your ${tier} membership is active. You can manage or cancel it anytime from Account Management in your portal.</p>
        <a href="${purchaseCtaUrl('membership_signup', '#account')}" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">View Your Account →</a>
      `))
  }
}

async function handleSubscriptionUpdated(supabase: any, subscription: Stripe.Subscription, eventType: string) {
  const { error } = await supabase.from('member_subscriptions').update({
    status: mapStripeStatus(subscription.status),
    current_period_start: new Date(subscription.current_period_start * 1000).toISOString(),
    current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
    cancel_at_period_end: subscription.cancel_at_period_end,
    canceled_at: subscription.canceled_at ? new Date(subscription.canceled_at * 1000).toISOString() : null,
    last_webhook_event: eventType,
    updated_at: new Date().toISOString(),
  }).eq('stripe_subscription_id', subscription.id)
  // A row not existing yet (event arrived before checkout.session.completed
  // was processed) isn't an error -- customer.subscription.updated also
  // fires for the subscription's own creation, which can race the
  // checkout session webhook. Nothing to update in that case; the
  // checkout.session.completed handler's upsert will create the row.
  if (error) console.error('stripe-webhook: subscription update failed', error)
}

async function handleSubscriptionDeleted(supabase: any, subscription: Stripe.Subscription, eventType: string) {
  // Access must continue through the period already paid for -- this
  // only marks the row canceled; it does not touch any entitlement flag
  // directly, since get_member_capabilities() checks status in
  // ('active','trialing','past_due') and current_period_end is left
  // intact for display ("Membership ended on <date>").
  const { error } = await supabase.from('member_subscriptions').update({
    status: 'canceled',
    canceled_at: new Date().toISOString(),
    last_webhook_event: eventType,
    updated_at: new Date().toISOString(),
  }).eq('stripe_subscription_id', subscription.id)
  if (error) console.error('stripe-webhook: subscription delete failed', error)
}

async function handleInvoicePaymentFailed(supabase: any, invoice: Stripe.Invoice, eventType: string) {
  if (!invoice.subscription) return // one-time-payment invoices aren't ours to track here
  const { error } = await supabase.from('member_subscriptions').update({
    status: 'past_due',
    last_webhook_event: eventType,
    updated_at: new Date().toISOString(),
  }).eq('stripe_subscription_id', invoice.subscription as string)
  if (error) console.error('stripe-webhook: invoice payment failed update failed', error)
}

// PAY01-D -- the only place a payment_methods row is ever created. A
// SetupIntent succeeding means Stripe has confirmed the card or bank
// account is attached to the Customer and usable off-session; this
// fetches that payment method's display details (brand/last4) and
// records it. profile_id comes from the SetupIntent's own metadata
// (set by create-setup-intent, server-side, never client-supplied) --
// never from anything the client could have tampered with.
async function handleSetupIntentSucceeded(supabase: any, setupIntent: Stripe.SetupIntent) {
  const profileId = setupIntent.metadata?.profile_id as string | undefined
  const paymentMethodId = typeof setupIntent.payment_method === 'string' ? setupIntent.payment_method : setupIntent.payment_method?.id
  if (!profileId || !paymentMethodId) {
    throw new Error(`setup_intent.succeeded missing profile_id metadata or payment_method on SetupIntent ${setupIntent.id}`)
  }

  const paymentMethod = await stripe.paymentMethods.retrieve(paymentMethodId)
  const type = paymentMethod.type === 'us_bank_account' ? 'us_bank_account' : 'card'
  const brand = paymentMethod.card?.brand ?? (type === 'us_bank_account' ? paymentMethod.us_bank_account?.bank_name ?? null : null)
  const last4 = paymentMethod.card?.last4 ?? paymentMethod.us_bank_account?.last4 ?? null

  // Idempotent on retry: stripe_payment_method_id is unique, so a
  // duplicate delivery of this same event simply updates the row it
  // already wrote rather than erroring or creating a second one.
  const { error } = await supabase.from('payment_methods').upsert({
    profile_id: profileId,
    stripe_payment_method_id: paymentMethodId,
    type,
    brand,
    last4,
    status: 'active',
  }, { onConflict: 'stripe_payment_method_id' })
  if (error) throw error

  // The member's first saved payment method becomes their default
  // automatically; a second one does not silently displace it -- that
  // is an explicit student action (not built yet; PAY01-G), not an
  // artifact of enrollment order.
  const { count } = await supabase
    .from('payment_methods')
    .select('id', { count: 'exact', head: true })
    .eq('profile_id', profileId)
    .eq('status', 'active')
  if (count === 1) {
    await supabase.from('payment_methods').update({ is_default: true }).eq('profile_id', profileId).eq('stripe_payment_method_id', paymentMethodId)
  }
}

// PAY01-E -- the only two places record_invoice_payment()/record_
// invoice_payment_failure() (v180) are called. Those two RPCs have no
// internal authorization check of their own and are explicitly REVOKEd
// from anon/authenticated (see v180's header comment for why that
// REVOKE, not a missing GRANT, is the real security boundary on this
// project) -- this webhook, running as the service-role client, is
// their only legitimate caller.
async function handlePaymentIntentSucceeded(supabase: any, paymentIntent: Stripe.PaymentIntent) {
  const invoiceId = paymentIntent.metadata?.invoice_id as string | undefined
  if (!invoiceId) return // not a PAY01 invoice payment (e.g. some other future PaymentIntent use) -- nothing for this handler to do

  // balance_transaction carries Stripe's own fee breakdown, but is only
  // present once the charge has actually settled -- expand it rather
  // than assume it's already attached to the event payload.
  let feeCents: number | null = null
  const chargeId = typeof paymentIntent.latest_charge === 'string' ? paymentIntent.latest_charge : paymentIntent.latest_charge?.id
  if (chargeId) {
    try {
      const charge = await stripe.charges.retrieve(chargeId, { expand: ['balance_transaction'] })
      const bt = charge.balance_transaction as Stripe.BalanceTransaction | null
      if (bt && typeof bt === 'object') feeCents = bt.fee
    } catch (err) {
      console.error('stripe-webhook: could not retrieve balance_transaction for fee reconciliation', err)
    }
  }

  const { error } = await supabase.rpc('record_invoice_payment', {
    p_invoice_id: invoiceId,
    p_stripe_payment_intent_id: paymentIntent.id,
    p_amount_cents: paymentIntent.amount_received,
    p_stripe_fee_cents: feeCents,
  })
  if (error) throw error
}

async function handlePaymentIntentFailed(supabase: any, paymentIntent: Stripe.PaymentIntent) {
  const invoiceId = paymentIntent.metadata?.invoice_id as string | undefined
  if (!invoiceId) return
  const { error } = await supabase.rpc('record_invoice_payment_failure', {
    p_invoice_id: invoiceId,
    p_stripe_payment_intent_id: paymentIntent.id,
    p_amount_cents: paymentIntent.amount,
    p_failure_reason: paymentIntent.last_payment_error?.message ?? 'unknown',
  })
  if (error) throw error
}

// Revenue Funnel + Attribution Integrity sprint (Section 5) -- safety
// ceiling well past Stripe's own ~3-day automatic retry schedule. Exists
// only to stop a wedged event from retrying forever if it's ever manually
// resent (Stripe Dashboard "Resend") indefinitely; Stripe's own retries
// give up long before this is reached in practice.
const MAX_FULFILLMENT_ATTEMPTS = 10

serve(async (req) => {
  const signature = req.headers.get('Stripe-Signature')
  const body = await req.text()

  let event: Stripe.Event
  try {
    event = await stripe.webhooks.constructEventAsync(body, signature!, STRIPE_WEBHOOK_SECRET, undefined, cryptoProvider)
  } catch (err) {
    return new Response(`Webhook signature verification failed: ${err}`, { status: 400 })
  }

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY)

  // Idempotency + retry (Section 5). Previously: insert event_id once,
  // unconditionally return 200 no matter what happened next -- so a
  // genuine fulfillment failure (a transient DB/email-provider error
  // AFTER Stripe had already captured payment) was recorded as
  // "processed" forever, Stripe never retried, and the only trace was a
  // Supabase function log nobody was watching: the customer paid, but
  // nothing downstream (entitlement flip, portal_access_purchases row)
  // ever happened, and there was no way left to make it happen short of
  // manual intervention. Now: a row's status becomes 'processed' only
  // once its handler actually returns without throwing. Anything else
  // (received/processing/failed) stays eligible to run the handler again
  // on the next delivery of the SAME event id -- which Stripe sends
  // unchanged on both its own automatic retries and a manual "Resend"
  // from the Dashboard.
  let attemptCount = 1
  const { error: insertErr } = await supabase
    .from('stripe_webhook_events')
    .insert({ event_id: event.id, event_type: event.type, status: 'processing', attempt_count: 1 })
  if (insertErr) {
    const { data: existing, error: lookupErr } = await supabase
      .from('stripe_webhook_events')
      .select('status, attempt_count')
      .eq('event_id', event.id)
      .maybeSingle()
    if (lookupErr || !existing) {
      console.error('stripe-webhook: could not resolve existing event row after insert conflict', insertErr, lookupErr)
      return new Response(JSON.stringify({ received: true, error: 'event lookup failed' }), { status: 500 })
    }
    if (existing.status === 'processed') {
      return new Response(JSON.stringify({ received: true, duplicate: true }), { status: 200 })
    }
    if (existing.status === 'processing') {
      // A concurrent delivery of this exact event is already in flight
      // (Stripe can send near-simultaneous retries) -- don't run the
      // handler twice in parallel. Ask Stripe to try again shortly.
      return new Response(JSON.stringify({ received: true, in_progress: true }), { status: 409 })
    }
    if (existing.attempt_count >= MAX_FULFILLMENT_ATTEMPTS) {
      console.error(`stripe-webhook: event ${event.id} exceeded ${MAX_FULFILLMENT_ATTEMPTS} fulfillment attempts -- giving up, needs manual review`)
      return new Response(JSON.stringify({ received: true, gave_up: true }), { status: 200 })
    }
    // Claim this retry -- only succeeds if the row is still in a
    // not-yet-processed, not-currently-processing state (guards the same
    // concurrent-delivery race as above, just arriving in the opposite
    // order).
    attemptCount = existing.attempt_count + 1
    const { data: claimed, error: claimErr } = await supabase
      .from('stripe_webhook_events')
      .update({ status: 'processing', attempt_count: attemptCount })
      .eq('event_id', event.id)
      .in('status', ['received', 'failed'])
      .select('event_id')
      .maybeSingle()
    if (claimErr || !claimed) {
      return new Response(JSON.stringify({ received: true, in_progress: true }), { status: 409 })
    }
  }

  const SUBSCRIPTION_EVENTS = ['customer.subscription.updated', 'customer.subscription.deleted', 'invoice.payment_failed']
  const PAY01_EVENTS = ['setup_intent.succeeded', 'payment_intent.succeeded', 'payment_intent.payment_failed']
  if (event.type !== 'checkout.session.completed' && !SUBSCRIPTION_EVENTS.includes(event.type) && !PAY01_EVENTS.includes(event.type)) {
    await supabase.from('stripe_webhook_events').update({ status: 'processed', processed_at: new Date().toISOString() }).eq('event_id', event.id)
    return new Response(JSON.stringify({ received: true, ignored: event.type }), { status: 200 })
  }

  const session = event.type === 'checkout.session.completed' ? (event.data.object as Stripe.Checkout.Session) : null

  try {
    if (event.type === 'customer.subscription.updated') {
      await handleSubscriptionUpdated(supabase, event.data.object as Stripe.Subscription, event.type)
    } else if (event.type === 'customer.subscription.deleted') {
      await handleSubscriptionDeleted(supabase, event.data.object as Stripe.Subscription, event.type)
    } else if (event.type === 'invoice.payment_failed') {
      await handleInvoicePaymentFailed(supabase, event.data.object as Stripe.Invoice, event.type)
    } else if (event.type === 'setup_intent.succeeded') {
      await handleSetupIntentSucceeded(supabase, event.data.object as Stripe.SetupIntent)
    } else if (event.type === 'payment_intent.succeeded') {
      await handlePaymentIntentSucceeded(supabase, event.data.object as Stripe.PaymentIntent)
    } else if (event.type === 'payment_intent.payment_failed') {
      await handlePaymentIntentFailed(supabase, event.data.object as Stripe.PaymentIntent)
    } else if (session) {
      const purpose = session.metadata?.purpose

      // Marks this session as completed for the abandoned-checkout
      // recovery job (send-lifecycle-emails' processAbandonedCheckouts) --
      // done generically for every purpose, before the purpose-specific
      // handling below, since it's the same bookkeeping regardless of what
      // the session was for. Best-effort: a row that predates this
      // feature (or a logging failure in create-checkout-session) simply
      // won't exist here, which is fine -- there's nothing to mark. Safe
      // to repeat on a retry (same value every time).
      //
      // Abandoned Checkout Recovery Repair (v152): .select() on this same
      // update tells us, for free, whether the session that just paid is
      // the one the recovery emails were trying to win back -- this
      // completing checkout's own utm_campaign is 'abandoned_checkout'
      // only when its row was created by a fresh checkout session started
      // from a recovery-email click (see abandonedCheckoutCtaUrl() /
      // lifecycleCtaUrl() in send-lifecycle-emails/index.ts and
      // create-checkout-session's logCheckoutAttempt(), which persists
      // whatever UTM the client had in local storage at THAT click). A
      // click on the email alone (checkout_recovery_1_clicked/_2_clicked,
      // tracked client-side in portal-stable.js) is not this event --
      // checkout_recovered only fires once Stripe confirms the charge.
      const { data: completedAttempt } = await supabase
        .from('checkout_session_attempts')
        .update({ completed_at: new Date().toISOString() })
        .eq('stripe_session_id', session.id)
        .select('purpose, profile_id, utm_campaign, utm_content')
        .maybeSingle()

      if (completedAttempt?.utm_campaign === 'abandoned_checkout') {
        await supabase.from('analytics_events').insert({
          event_name: 'checkout_recovered',
          profile_id: completedAttempt.profile_id || null,
          properties: { purpose: completedAttempt.purpose, recovery_content: completedAttempt.utm_content || null },
        })
      }

      if (purpose === 'unlock-checkride-prep') {
        await handleUnlockCheckridePrep(supabase, session)
      } else if (purpose === 'ground-school-registration') {
        await handleGroundSchoolRegistration(supabase, session)
      } else if (purpose === 'book-mock-oral') {
        await handleMockOralBooking(supabase, session)
      } else if (purpose === 'book-mock-oral-v2') {
        await handleMockOralBookingV2(supabase, session)
      } else if (purpose === 'book-private-instruction') {
        await handlePrivateInstructionBooking(supabase, session)
      } else if (purpose === 'unlock-study-pack') {
        await handleUnlockStudyPack(supabase, session)
      } else if (purpose === 'join-membership') {
        await handleJoinMembership(supabase, session)
      } else if (purpose === 'unlock-ground-school-pack') {
        await handleUnlockGroundSchoolPack(supabase, session)
      } else if (purpose === 'upgrade-ground-school-pack') {
        await handleUpgradeGroundSchoolPack(supabase, session)
      } else if (purpose === 'pay-invoice') {
        await handlePayInvoice(supabase, session)
      } else {
        // Not retryable -- no future delivery of this same event will
        // ever carry a different, recognized purpose. See
        // PermanentWebhookError.
        throw new PermanentWebhookError(`Unknown checkout purpose: ${purpose}`)
      }

      // Successful fulfillment, explicitly distinguishable from merely
      // having received the webhook (Section 7's checkout-session
      // reconciliation needs this exact signal, separate from
      // completed_at above which only ever meant "Stripe said this
      // session completed").
      await supabase
        .from('checkout_session_attempts')
        .update({ fulfillment_status: 'succeeded', fulfillment_error: null, fulfillment_at: new Date().toISOString() })
        .eq('stripe_session_id', session.id)
    }

    await supabase.from('stripe_webhook_events').update({ status: 'processed', processed_at: new Date().toISOString(), last_error: null }).eq('event_id', event.id)
    return new Response(JSON.stringify({ received: true }), { status: 200 })
  } catch (err) {
    const isPermanent = err instanceof PermanentWebhookError
    console.error('stripe-webhook processing error', { event_id: event.id, event_type: event.type, attempt: attemptCount, permanent: isPermanent, err })

    await supabase.from('stripe_webhook_events').update({ status: 'failed', last_error: String(err) }).eq('event_id', event.id)
    if (session) {
      await supabase
        .from('checkout_session_attempts')
        .update({ fulfillment_status: 'failed', fulfillment_error: String(err), fulfillment_at: new Date().toISOString() })
        .eq('stripe_session_id', session.id)
    }

    if (isPermanent) {
      // Won't self-heal on retry -- every handler above already refunds
      // and alerts an admin on its own genuine fulfillment failures, so
      // this case is specifically "we don't even recognize what this
      // checkout session was for," which no retry will ever fix.
      // Returning 200 stops Stripe from retrying a request that would
      // fail identically forever; the event stays visibly 'failed' in
      // stripe_webhook_events for admin review either way.
      return new Response(JSON.stringify({ received: true, error: String(err) }), { status: 200 })
    }
    // Genuinely retryable (transient DB/network/email-provider error) --
    // a real non-2xx tells Stripe to actually retry this delivery, which
    // is the entire point of this redesign: a real chance for a paid-but-
    // unfulfilled order to self-heal instead of being silently lost.
    return new Response(JSON.stringify({ received: true, error: String(err), retryable: true }), { status: 500 })
  }
})
