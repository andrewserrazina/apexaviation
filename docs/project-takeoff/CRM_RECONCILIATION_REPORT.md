# CRM Reconciliation Report (P0-A2)

## What this report is

Per directive §P0-A2, this is a reconciliation *report*, not an import. **No historical record has been modified or imported in this pass.** Per the authorization boundary (directive §11), bulk historical lead imports and modification of live historical attribution records both require separate explicit approval beyond what this audit pass covers.

## What's checkable from this repository and live database, vs. what isn't

| Source the directive names | Checkable here? |
|---|---|
| Existing CRM records (`leads`) | ✅ Yes — 4 rows, fully inspected (see `CURRENT_STATE_AUDIT.md` §1) |
| Waitlist submissions (`leads` via `capture-waitlist-lead`) | ✅ Yes — same table; see §2 below for the gap this creates |
| Website contact form submissions | ✅ Partially — `contact.html`'s own form destination was not traced in this pass (out of scope for the 4 forks dispatched; flag for a follow-up pass if contact-form leads need reconciling) |
| Email-based inquiries | ❌ No — requires inbox access this session doesn't have |
| ManyChat lead capture | ❌ No — requires a ManyChat API credential or export this session doesn't have |
| Historical flight-training campaign records | ❌ No — requires ad-platform account access (see `CAMPAIGN_ATTRIBUTION_SPEC.md`'s RA01/RT01 finding) |
| Relevant internal analytics events | ✅ Yes — `analytics_events` (20,297 rows), `analytics_identity_map` (180 rows) |
| Existing lead import/reconciliation scripts | Searched — none found in `scripts/` or `portal/supabase/functions/` specific to this purpose |

## Reconciliation manifest (sources checkable now)

Per the directive's explicit prohibition — **readiness assessment leads (197 rows, 173 unique emails) are NOT classified as flight-school prospects in this report.** They are Apex Advantage digital-product funnel leads. The directive is explicit that national-product engagement is not evidence of local physical-training interest, and this report does not override that.

The only authoritative source of *named, confirmed* flight-training prospects today is the 4-row `leads` table itself, already fully described in `CURRENT_STATE_AUDIT.md` §1 (2 contacted, 1 won, 1 lost, all 4 missing `location_segment`).

`analytics_identity_map` (180 rows) is the one mechanism that could, in principle, link an anonymous flight-training-page visit to a later-authenticated profile — but no query doing this reconciliation exists yet, and building one is a data-analysis task, not a reconciliation-manifest task, since it would surface *visits*, not *named prospects with contact information*.

## Proposed manifest columns (for when external sources become accessible)

| Source | Original inquiry date | Existing CRM relationship | Training interest | Geographic evidence | Current disposition | Proposed follow-up | Duplicate risk | Confidence |
|---|---|---|---|---|---|---|---|---|

This table is intentionally empty — there is no reconciliation candidate to populate it with from sources available in this pass. It should be filled in once:
1. ManyChat export or API access is available, and
2. Email-inbox inquiries (if any exist outside the CRM) are identified by the user, and
3. The contact-form destination is traced (flagged above as a follow-up item).

## Explicit non-actions taken

- Did not infer any prospect's physical location from social-media engagement, email domain, or Apex Advantage participation alone, per directive instruction.
- Did not auto-import any readiness-assessment lead into `leads`.
- Did not modify any existing lead's `stage`, `pipeline_stage`, or other field.

## Recommendation

This workstream cannot proceed further without the user providing (or granting access to) ManyChat export/API, confirming whether historical email inquiries exist outside the CRM, and confirming whether the contact-form destination needs separate reconciliation. Flagging as a decision point in `CURRENT_STATE_AUDIT.md` §13.

## Update (Phase B, B4.3): reconciling against the new geographic qualification policy

Project Takeoff Phase B's B4.1 introduced `leads.geographic_qualification` (migration v171, **not yet applied to production** — see `RELEASE_AND_ROLLBACK_PLAN.md`), with the five-value policy documented in that migration's header comment. This section reconciles the historical state described above against that new field; it does not change anything about the sources/blockers identified above, which are unaffected by B4.1.

- **No retroactive auto-classification is possible or attempted.** The migration's `default 'unclassified'` means every existing row — the 4 rows in `leads` described in `CURRENT_STATE_AUDIT.md` §1 — will read `unclassified` the moment the migration is applied, same as any brand-new row. `capture-waitlist-lead`'s `classifyGeographicQualification()` only runs **at submission time**, keyed off that submission's page source (a value that is never persisted as its own column — only folded into the free-text `notes` field via `buildNotes()`). There is no structured, queryable record of which landing page an existing lead originally came from, so a bulk backfill query that reliably reproduces what the live classifier would have said is not possible without a human reading each lead's `notes` text individually — which is itself a manual judgment call, not an automated reconciliation, and squarely the kind of staff-performed classification the B4.1 policy already calls for in the CRM UI (`CRM.jsx`'s new geographic-qualification dropdown, B4.2).
- **Recommended one-time action once the migration is approved and applied:** a staff member reviews each of the (currently 4, likely more by the time this ships) existing leads' `notes` field in the CRM and sets `geographic_qualification` by hand where the evidence is clear — e.g. a `notes` value containing `"Taylor Flight Training Page"` is the same literal signal `classifyGeographicQualification()` already automates going forward, so backfilling that one case by hand is a direct, low-risk application of the same policy, not a new inference. Anything weaker (a Central Texas ZIP in `notes`, a stated relocation plan) should be classified the same way the policy already requires for live submissions: only on explicit evidence, never guessed from page visit or engagement alone.
- **No change to the reconciliation manifest's empty state.** The external-source blockers (ManyChat, email inbox, contact-form tracing) are unrelated to geographic qualification and remain exactly as described above — this update does not resolve or narrow them.
