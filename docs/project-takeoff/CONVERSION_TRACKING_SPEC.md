# Conversion Tracking Spec (P0-A3 / P0-A4)

Evidence in `CURRENT_STATE_AUDIT.md` §3 and §6.

## Event taxonomy: existing vs. needed

| Conceptual event (directive) | Existing equivalent | Status |
|---|---|---|
| Flight training landing page viewed | `landing_page_viewed` + `{landing_page:'<slug>'}` | **Exists**, now wired into 21 of ~28 city pages + all relevant non-city marketing pages (12 added this pass, see `EXECUTION_BACKLOG.md` ANALYTICS-01). 5 city pages were already wired pre-existing. |
| Flight training CTA clicked | `home_cta_click` / `austin_cta_click` | Partial — only 2 of ~28 city pages have a dedicated click event; no generic `flight_training_cta_clicked`. **Gap.** |
| Founding student waitlist viewed | — | **Missing.** No "form rendered/visible" event exists anywhere. |
| Founding student form started | — | **Missing.** No "first field focused" event. |
| Founding student form submitted | `landing_page_lead_submitted` | **Exists**, fires from the shared waitlist form on city pages + homepage. |
| Flight training lead successfully created | — | **Missing.** Today's `landing_page_lead_submitted` fires client-side on Formspree success, not on confirmed `leads` row creation — see the LEADS-02 silent-failure gap in `EXECUTION_BACKLOG.md`. A true "lead created" event needs to fire server-side (or client-side only after the secondary call's own success, which it currently ignores). |
| Consultation requested / booked / completed | — | **Missing entirely.** No consultation concept exists yet (see `SCHED-01`). |
| Discovery flight interest / scheduled | — | **Missing entirely.** No discovery-flight concept exists on the site or in the schema. |
| Enrollment commitment / completed | — | **Missing entirely.** |

## Root-caused and fixed: landing-page classification

See `CURRENT_STATE_AUDIT.md` §3 for the full root-cause writeup. Summary: the classification was never a UTM/attribution-gating bug — it was simply never wired into most pages. Fixed for 12 pages this pass (commit `8639e2c`, not yet merged/deployed). Historical backfill of already-null rows is a separate, lower-priority, approval-gated item (`ANALYTICS-02`).

## Attribution fields: existing vs. needed

| Field | `checkout_session_attempts` | `leads` |
|---|---|---|
| `utm_source/medium/campaign/content/term` | ✅ | ❌ (`source_campaign`/`source_content` only — coarser) |
| `click_ids` (jsonb) | ✅ | ❌ |
| `referrer` | ✅ | ❌ |
| `location_segment` | n/a | ✅ (but currently always NULL on live leads — see audit §1) |

**Recommendation:** extend `leads` additively to match `checkout_session_attempts`'s attribution shape (`EXECUTION_BACKLOG.md` LEADS-05), and wire `capture-waitlist-lead` to populate from the same client-side `utmProps()`/`getUtm()`/`getClickIds()`/`getReferrer()` helpers `site/analytics-events.js` already exposes for other flows — no new client-side capture logic needed, only plumbing it into the one Edge Function that currently ignores it.

## Deduplication

Already implemented at the database layer for leads (email-based). Analytics-event-level deduplication (visitor firing the same event twice on reload/back-button) was not separately audited in this pass — flagged as an open question, not a confirmed gap.

## PII discipline

No name/email/phone was found being sent to GA4 or Meta Pixel in the pages reviewed — consistent with the directive's requirement. Not exhaustively re-verified across all 53 pages in this pass.

## RA01/RT01 and the proposed FT01/FT02/FT03

**Zero matches anywhere in the repository** for the literal strings `RA01` or `RT01`. These are either external ad-platform campaign names (Google Ads/Meta Ads console, not reflected in code at all) or do not currently exist as implemented. This means there is nothing in-repo for `FT01`/`FT02`/`FT03` to actually collide with — but it also means "preserve RA01 and RT01" (directive §P1-C1) cannot be verified as currently working from this codebase alone. **Confirm directly from the ad platforms before finalizing the campaign attribution spec** — see `CAMPAIGN_ATTRIBUTION_SPEC.md`.
