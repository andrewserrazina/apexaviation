# Campaign Attribution Spec (P1-C1)

**Status: spec only. No paid advertising is activated or authorized by this document.**

## Precondition that must be resolved before this spec is finalized

`RA01` and `RT01` — the campaign codes the directive says must be preserved — **do not appear anywhere in this repository.** Grepped exhaustively across `site/`, `portal/`, and `supabase/`: zero matches for either literal string. This means one of two things is true, and the difference matters:

1. They are external ad-platform campaign names (Google Ads / Meta Ads Manager naming conventions) that were never meant to appear in code, only in UTM parameter *values* passed at click-time — in which case there is nothing to "preserve" in-repo, only in the external ad accounts themselves.
2. They don't currently exist as live, running campaigns at all.

**Action required from the user:** confirm directly from the Google Ads / Meta Ads Manager accounts whether `RA01`/`RT01` are active campaign names before this spec proceeds to implementation. This is not resolvable from the codebase.

## Proposed campaign identifiers (as given in the directive, not yet activated)

- `FT01 | Central Texas | Search`
- `FT02 | Founding Students | Leads`
- `FT03 | Local Retargeting`

## UTM convention, built on the existing capture mechanism

`site/analytics-events.js`'s `utmProps()`/`getUtm()` already capture `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term` plus click IDs and referrer, persisted via localStorage with first-touch/last-touch semantics (see `CURRENT_STATE_AUDIT.md` §6 and §3 for exactly how this mechanism works and does not work). **No new capture mechanism is needed** — the gap is that `leads` doesn't yet receive these values (see `CONVERSION_TRACKING_SPEC.md`, `EXECUTION_BACKLOG.md` LEADS-05).

Proposed `utm_campaign` values once FT01-03 are confirmed real:
```
utm_campaign=FT01   (Central Texas search campaigns)
utm_campaign=FT02   (Founding-student lead-gen campaigns)
utm_campaign=FT03   (Local retargeting)
```

Proposed landing-page routing: reuse the existing per-page `landing_page` slugs already established (`taylor`, `austin`, `home`, etc. — see `CONVERSION_TRACKING_SPEC.md`) rather than inventing new URL paths. No new pages are required for campaign routing; UTM parameters on existing URLs are sufficient and match the architecture already in place for the Apex Advantage side.

## Conversion-event integrity requirement

Per directive instruction, a "conversion" must reflect confirmed backend success, not a frontend click. Today's closest analog, `landing_page_lead_submitted`, fires on **Formspree success**, not on confirmed `leads` row creation (see `CONVERSION_TRACKING_SPEC.md`'s "Flight training lead successfully created" row — currently missing). **Any campaign attribution built on `landing_page_lead_submitted` today would be measuring Formspree submissions, not confirmed CRM leads** — this gap must close before FT01-03 campaign reporting can be trusted. This is the same LEADS-02 silent-failure gap documented in `EXECUTION_BACKLOG.md`.

**Update (Phase B, B1.2/B1.3): this gap is now closed.** `site/script.js`'s `submitWaitlistForm()` fires `landing_page_lead_submitted` immediately on click (an engagement signal, same as before), but the new `flight_training_lead_created` event fires **only after `capture-waitlist-lead` confirms the CRM write succeeded** — Formspree's own parallel, non-gating submission plays no part in whether this event fires. Any future FT01-03 campaign reporting should be built on `flight_training_lead_created`, not `landing_page_lead_submitted`, to measure confirmed leads rather than frontend clicks. This event is already in `site/analytics-events.js`'s `EVENT_ALLOWLIST` and already flows into `get_flight_training_funnel_stats()` (`MarketingFunnel.jsx`, B2.2) as the "Lead Confirmed Created" funnel step — no further plumbing is needed before FT01-03 can report against it once those campaigns actually run.

## Workstream 5 — external marketing dependencies (Phase B)

Per the Phase B directive, the following are confirmed to be **business-side-only** and are documented here, not built or assumed in this repository:

- **RA01 / RT01:** the directive confirms these do not need to exist in the repository, and this pass does not modify, recreate, or assume their current configuration. The precondition section above is resolved by this statement — no further codebase investigation is needed; if/when these campaigns route traffic to Apex's pages, they do so the same way any other campaign does, via UTM parameters on existing URLs, already fully supported by the mechanism described above.
- **Windsor / Google Search Console (GSC) access:** subscription, billing, and account access for these tools is the business owner's responsibility, not an engineering task. Nothing in this repository depends on either being connected.
- **FT01 / FT02:** conventions are prepared above (campaign naming, UTM values, landing-page routing, and the now-closed conversion-event integrity requirement) so that whenever these campaigns are created externally, they can route traffic to the existing pages and report against `flight_training_lead_created` with no additional engineering work.
- **FT03 (local retargeting):** explicitly deferred per the directive until sufficient local audience volume exists to retarget against. No action taken or proposed this pass.

## What this spec explicitly does not authorize

- No paid advertising spend, budget change, or campaign activation.
- No subscription purchase or billing change (Windsor, GSC Wizard, or otherwise).
- No credential exposure — none referenced in this document.
