// Captures marketing-site waitlist signups (home.html, flight-training-
// taylor.html, flight-training-austin.html, and the Apex Advantage
// Private Instruction "no open times" fallback form) as real rows in
// the CRM's leads table. This insert is the AUTHORITATIVE persistence
// path (Project Takeoff Phase B, B1.3) -- the frontend only shows its
// customer-facing success state once this call succeeds, and the
// `flight_training_lead_created` conversion event only fires on a
// confirmed response from here. The waitlist form still also submits
// to Formspree independently and in parallel, as a second destination
// Formspree's own autoresponder/inbox record continues to rely on --
// Formspree's own success or failure no longer gates anything in the
// CRM/UI, only this function's does. See script.js's submitWaitlistForm().
//
// Public, unauthenticated form -- runs with the service role key
// server-side (same pattern as create-free-account) since the `leads`
// table's RLS only allows admin/instructor access, not anonymous
// inserts.
//
// Retry strategy: this function makes a single attempt per invocation.
// Resilience against a transient failure (network blip, cold start,
// momentary DB hiccup) is the CALLER's responsibility -- script.js
// retries the whole request a bounded number of times with backoff.
// A retried request for the same email is naturally idempotent: the
// dedup-by-email check below finds the just-inserted row and returns
// {ok:true, duplicate:true} rather than creating a second lead or
// re-sending the admin notification. This function does not need its
// own internal retry loop as a result -- kept deliberately simple.
//
// On a genuine insert failure (after this function's one attempt),
// a best-effort row is written to waitlist_submission_failures
// (supabase-portal-schema-v169) so the submission is never silently
// lost even if every client-side retry also fails -- see that
// migration's own header comment. That write is itself best-effort
// (wrapped so its own failure can't mask the original error back to
// the client).
//
// Env vars required (auto-provided by Supabase):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
// Optional:
//   ADMIN_NOTIFICATION_EMAIL (defaults to info@apexaviationtx.com,
//   same convention as stripe-webhook/index.ts)

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const ADMIN_NOTIFICATION_EMAIL = Deno.env.get('ADMIN_NOTIFICATION_EMAIL') || 'info@apexaviationtx.com'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// Escapes ilike's own wildcard characters so the dedup check below only
// ever matches the literal email -- same helper and reasoning as
// create-checkout-session/index.ts's own escapeIlike(), duplicated here
// since these functions share no module today. Without this, an email
// containing a literal % or _ (rare but RFC-valid) is treated as a
// wildcard and can false-positive match an unrelated lead, silently
// dropping this submission as a "duplicate" that was never inserted.
function escapeIlike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => '\\' + c)
}

// Canonical email identity is lower(trim(email)) everywhere this function
// validates, deduplicates, and persists a lead. Existing rows are not
// rewritten; the application compares their normalized value in memory.
function normalizeEmail(value: string): string {
  return value.trim().toLowerCase()
}

// The exact service checkbox values home.html's waitlist form submits
// (site/home.html's #waitlistForm) -- kept here, not trusted from the
// client, so a lead's location_segment can't be spoofed or drift out
// of sync with what's actually selected. A service value that matches
// neither set (an old cached page still submitting a retired label, or
// a future new one not yet added here) simply doesn't count toward
// either side, rather than throwing -- this never blocks the lead from
// being captured.
const IN_PERSON_SERVICES = new Set(['Private Pilot Training', 'Instrument Rating', 'Commercial Pilot', 'IPC / BFR / Currency', 'Flight Time Building'])
const VIRTUAL_SERVICES = new Set(['Private Instruction', 'Checkride Prep System', 'Mock Oral Exam'])

function classifyLocationSegment(services: string[]): 'austin_in_person' | 'virtual' | 'both' | null {
  const wantsInPerson = services.some((s) => IN_PERSON_SERVICES.has(s))
  const wantsVirtual = services.some((s) => VIRTUAL_SERVICES.has(s))
  if (wantsInPerson && wantsVirtual) return 'both'
  if (wantsInPerson) return 'austin_in_person'
  if (wantsVirtual) return 'virtual'
  return null
}

// Project Takeoff Phase B, B4.1: geographic qualification policy (see
// supabase-portal-schema-v171's header comment for the full policy and
// why this is the ONE value this function auto-sets, with every other
// category left for staff to set in the CRM after an actual
// conversation). A submission whose page source is the Taylor-specific
// landing page is the literal, directly-stated "explicit interest in
// training at Taylor" signal the policy names -- not an inference from
// browsing behavior, so safe to automate; everything else requires
// human judgment this function cannot responsibly guess at.
function classifyGeographicQualification(pageSource: string): 'local_training_interest' | 'unclassified' {
  return pageSource.includes('Taylor') ? 'local_training_interest' : 'unclassified'
}

// Extracted into its own function (rather than left inline in serve())
// so it's independently testable -- see captureWaitlistLead.test.js.
// Every field past pageSource is optional, appended only when present,
// so this produces the exact same notes string as before for any
// caller (home.html's waitlist form) that doesn't send the newer
// Hutto/Taylor-landing-page fields at all.
function buildNotes(
  pageSource: string,
  zip: string,
  services: string[],
  trainingGoal: string,
  targetStartMonth: string,
  ratesWork: string,
  lessonWindow1: string,
  lessonWindow2: string,
): string {
  const noteParts = [pageSource]
  if (zip) noteParts.push(`Zip: ${zip}`)
  if (services.length) noteParts.push(`Interested in: ${services.join(', ')}`)
  if (trainingGoal) noteParts.push(`Training goal: ${trainingGoal}`)
  if (targetStartMonth) noteParts.push(`Target start: ${targetStartMonth}`)
  if (ratesWork) noteParts.push(`Proposed rates work for them: ${ratesWork}`)
  if (lessonWindow1 || lessonWindow2) {
    noteParts.push(`Preferred lesson windows: ${[lessonWindow1, lessonWindow2].filter(Boolean).join(' / ')}`)
  }
  return noteParts.join('. ')
}

// Project Takeoff B1.2: a prior submission (e.g. home.html before this
// release, which had no name fields at all) may have been captured
// with full_name falling back to the email address itself -- a
// low-quality placeholder, not a real customer-provided name. If this
// later, duplicate-by-email submission brings a real name, the
// existing record should be upgraded. The reverse must never happen:
// a real existing name is never overwritten by a blank/email-shaped
// candidate, per the directive's explicit "do not overwrite a valid
// existing customer name with an email address, blank value or
// lower-quality submission."
//
// "Looks like an email" (rather than an exact match on this specific
// lead's own email) is the test, not identity with existingEmail,
// because a placeholder name is always set to THAT lead's own email
// as a fallback -- but checking the shape rather than requalifying
// equality keeps this correct even if a lead's email is ever corrected
// after the fact while its name was never revisited.
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
function shouldUpgradeName(existingFullName: string | null, candidateFullName: string): boolean {
  const existing = (existingFullName || '').trim()
  const candidate = candidateFullName.trim()
  if (!candidate || EMAIL_SHAPE.test(candidate)) return false // never upgrade TO a low-quality name
  if (!existing) return true
  return EMAIL_SHAPE.test(existing) // only upgrade FROM a placeholder
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY)
  // Populated once the request body is parsed, read again in the catch
  // block below so a genuine failure can still be logged with whatever
  // context was available -- never throws itself if parsing failed.
  let recoveryContext: { email: string; fullName: string; pageSource: string; payload: unknown } | null = null

  try {
    const body = await req.json()
    const email = typeof body.email === 'string' ? normalizeEmail(body.email) : ''
    const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : ''
    const lastName = typeof body.lastName === 'string' ? body.lastName.trim() : ''
    const providedFullName = typeof body.fullName === 'string' ? body.fullName.trim() : ''
    const zip = typeof body.zip === 'string' ? body.zip.trim() : ''
    const preferredArea = typeof body.preferredArea === 'string' ? body.preferredArea.trim() : ''
    const firstTouchAttribution = body.first_touch_attribution && typeof body.first_touch_attribution === 'object' ? body.first_touch_attribution : {}
    const conversionTouchAttribution = body.conversion_touch_attribution && typeof body.conversion_touch_attribution === 'object' ? body.conversion_touch_attribution : {}
    const services = Array.isArray(body.services) ? body.services.filter((s: unknown) => typeof s === 'string') : []
    // 'Website' matches CRM.jsx's own REFERRAL_SOURCES dropdown exactly --
    // the specific page lives in notes instead, so this doesn't create a
    // value the CRM's own lead-creation form can't also produce.
    const pageSource = typeof body.source === 'string' && body.source ? body.source : 'Website waitlist form'
    // Added for the Hutto/Taylor landing page's more detailed waitlist
    // ask (flight-training-hutto-taylor.html) -- all optional so the
    // original home.html waitlist form, which never sends these, keeps
    // working unchanged.
    const trainingGoal = typeof body.trainingGoal === 'string' ? body.trainingGoal.trim() : ''
    const targetStartMonth = typeof body.targetStartMonth === 'string' ? body.targetStartMonth.trim() : ''
    const ratesWork = typeof body.ratesWork === 'string' ? body.ratesWork.trim() : ''
    const lessonWindow1 = typeof body.lessonWindow1 === 'string' ? body.lessonWindow1.trim() : ''
    const lessonWindow2 = typeof body.lessonWindow2 === 'string' ? body.lessonWindow2.trim() : ''

    const fullName = providedFullName || [firstName, lastName].filter(Boolean).join(' ') || email
    recoveryContext = { email, fullName, pageSource, payload: body }

    if (!email || !EMAIL_SHAPE.test(email)) {
      return new Response(JSON.stringify({ error: 'A valid email is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Don't create a second lead row for the same email re-submitting
    // the waitlist form -- silently succeed either way so the visitor
    // never sees an error for something that isn't their problem. If
    // this submission brings a real name where only a placeholder
    // existed, upgrade it (see shouldUpgradeName() above); never send
    // a second admin notification for an already-known lead.
    const { data: existingRows } = await supabase
      .from('leads')
      .select('id, email, full_name, geographic_qualification')
      // The broad literal match admits legacy rows with surrounding
      // whitespace; normalizeEmail() below is the authoritative equality
      // check and rejects substring false positives.
      .ilike('email', `%${escapeIlike(email)}%`)
      .limit(100)
    const existing = (existingRows || []).find((lead) => normalizeEmail(lead.email || '') === email)

    const geoQualification = classifyGeographicQualification(pageSource)

    if (existing) {
      const updates: Record<string, string> = {}
      if (shouldUpgradeName(existing.full_name, fullName)) updates.full_name = fullName
      // Only upgrade FROM 'unclassified' -- never overwrite a staff-set
      // local/future_local/nonlocal classification with this weaker,
      // auto-derived signal. See supabase-portal-schema-v171.
      if (geoQualification !== 'unclassified' && (existing.geographic_qualification ?? 'unclassified') === 'unclassified') {
        updates.geographic_qualification = geoQualification
      }
      if (Object.keys(updates).length > 0) {
        await supabase.from('leads').update(updates).eq('id', existing.id)
      }
      return new Response(JSON.stringify({ ok: true, duplicate: true, lead_id: existing.id }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const notes = buildNotes(pageSource, zip, services, trainingGoal, targetStartMonth, ratesWork, lessonWindow1, lessonWindow2)
    const enrichedNotes = preferredArea ? `${notes}. Preferred Central Texas area: ${preferredArea}` : notes
    const locationSegment = classifyLocationSegment(services)

    const { data: inserted, error: insertError } = await supabase
      .from('leads')
      .insert({
        full_name: fullName,
        email: email,
        stage: 'inquiry',
        referral_source: 'Website',
        geographic_qualification: geoQualification,
        notes: enrichedNotes,
        location_segment: locationSegment,
        first_touch_attribution: firstTouchAttribution,
        conversion_touch_attribution: conversionTouchAttribution,
      })
      .select('id')
      .single()
    if (insertError) {
      // A concurrent retry can pass the initial read before the first
      // request commits. If the database rejects that race through its
      // normalized-email uniqueness guard, return the same idempotent
      // success shape as the ordinary duplicate branch.
      if (insertError.code === '23505') {
        const { data: racedExistingRows } = await supabase
          .from('leads')
          .select('id, email')
          .ilike('email', `%${escapeIlike(email)}%`)
          .limit(100)
        const racedExisting = (racedExistingRows || []).find((lead) => normalizeEmail(lead.email || '') === email)
        if (racedExisting) {
          return new Response(JSON.stringify({ ok: true, duplicate: true, lead_id: racedExisting.id }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          })
        }
      }
      throw insertError
    }

    // Admin notification -- fires only for a genuinely NEW lead (never
    // for the `existing` duplicate branch above), and only after the
    // insert is confirmed, per the directive's "notifications must be
    // triggered by confirmed lead creation rather than a frontend form
    // submission event." Best-effort: a notification failure must
    // never invalidate or appear to undo the lead that was already
    // successfully persisted, so this is isolated in its own try/catch
    // and never re-thrown.
    try {
      // No per-lead detail route exists in the CRM today (only a flat
      // /crm list), and this codebase's only proven portal entry-point
      // convention elsewhere (stripe-webhook, send-lifecycle-emails,
      // send-referral-nudge) is https://apexaviationtx.com/portal.html
      // -- never a bare /portal or /crm path. Link to that known-good
      // entry point rather than guessing at an unverified deep link;
      // inserted.id is still useful for support/reconciliation.
      const crmLink = 'https://apexaviationtx.com/portal.html'
      await supabase.functions.invoke('send-email', {
        body: {
          to: ADMIN_NOTIFICATION_EMAIL,
          subject: `New flight training lead — ${fullName}`,
          html: `<p>${fullName} (${email}) submitted the flight training waitlist.</p>` +
            `<p><strong>Source:</strong> ${pageSource}<br/>` +
            `<strong>Training interest:</strong> ${services.length ? services.join(', ') : 'not specified'}<br/>` +
            (zip ? `<strong>Zip/city:</strong> ${zip}<br/>` : '') +
            `<strong>Submitted:</strong> ${new Date().toISOString()}</p>` +
            `<p><a href="${crmLink}">View in CRM</a></p>`,
        },
      })
    } catch (notifyErr) {
      console.error('capture-waitlist-lead: admin notification failed (lead was still saved)', notifyErr)
    }

    return new Response(JSON.stringify({ ok: true, lead_id: inserted.id }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    // Best-effort recovery log -- see supabase-portal-schema-v169's
    // header comment. Wrapped so a failure writing THIS row can never
    // mask the real error back to the client/caller.
    try {
      if (recoveryContext && recoveryContext.email) {
        await supabase.from('waitlist_submission_failures').insert({
          email: recoveryContext.email,
          full_name: recoveryContext.fullName,
          page_source: recoveryContext.pageSource,
          payload: recoveryContext.payload,
          error_message: String(err),
        })
      }
    } catch (logErr) {
      console.error('capture-waitlist-lead: failed to log submission failure', logErr)
    }

    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
