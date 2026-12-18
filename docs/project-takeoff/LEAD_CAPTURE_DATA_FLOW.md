# Lead Capture Data Flow (P0-A1)

Full detail and evidence in `CURRENT_STATE_AUDIT.md` §2. This file is the standalone data-flow reference.

## Flow diagram

```
Visitor
  │
  ▼
Landing page CTA (home / Taylor / Austin / Hutto-Taylor / other city pages)
  │
  ▼
<form id="waitlistForm"> (site/index.html:598-625, and equivalents per page)
  fields: email + service-type select
  (homepage: NO name fields — confirmed defect, see LEADS-01)
  │
  ▼
Client-side submit handler (site/script.js:147-188)
  │
  ├──▶ PRIMARY: submitToFormspree() (script.js:53-91)
  │       POST https://formspree.io/f/xzdqylpz
  │       │
  │       ├── success ──▶ triggers step below
  │       └── failure ──▶ user sees error, nothing else fires
  │
  └──▶ SECONDARY (only on Formspree success, fire-and-forget):
          captureWaitlistLead() (script.js:116-145)
            │
            ▼
          POST capture-waitlist-lead Edge Function
          (portal/supabase/functions/capture-waitlist-lead/index.ts)
            │
            ├── validate email format (400 on failure)
            ├── dedupe by email, case-insensitive (lines 122-132)
            │     └── match found ──▶ update existing lead, no duplicate row
            ├── classify location_segment from chosen service
            ├── build free-text notes
            │
            ▼
          INSERT/UPDATE public.leads
            stage: 'inquiry', referral_source: 'Website'
            │
            ▼
          [END — nothing downstream]
            ✗ no customer confirmation from this path (Formspree's own
              autoresponder, external/dashboard-configured, is the only
              confirmation that exists)
            ✗ no admin notification
            ✗ no UTM/campaign attribution written
```

## Confirmed facts (not inference)

- One shared capture path (`captureWaitlistLead`) serves multiple landing pages — not parallel/duplicate systems. Good.
- Real email-based dedup exists server-side.
- A **silent failure gap** exists: if the secondary (CRM) call fails after Formspree already succeeded, the only trace is a `console.warn` in the visitor's own browser console — nothing server-side or admin-visible records it. The visitor believes they joined the waitlist (and did, via Formspree); staff may never see them in the CRM.
- `leads` receives no UTM/campaign/click-id data from this path today (see `CONVERSION_TRACKING_SPEC.md` and `EXECUTION_BACKLOG.md` task LEADS-05).

## Known field gap

Homepage form transmits `firstName`/`lastName` as permanently empty strings (no such inputs exist in the markup), so `capture-waitlist-lead/index.ts:134` falls back to `full_name = email` for every homepage-sourced lead. Not yet fixed (see `EXECUTION_BACKLOG.md` LEADS-01) — requires checking the other landing pages' exact field names and Formspree's configured field mapping first, to avoid a mismatch that silently breaks the primary (Formspree) submission.

## Test coverage status

`portal/test/captureWaitlistLead.test.js` — covers only the two pure helper functions (`classifyLocationSegment`, `buildNotes`). No test exercises the actual HTTP handler, the dedup SQL, or the insert path end-to-end.
