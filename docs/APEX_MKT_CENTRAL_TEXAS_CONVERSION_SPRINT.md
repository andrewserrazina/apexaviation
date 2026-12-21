# APEX-MKT Central Texas Conversion Sprint

## Scope
- Added the branded Central Texas flight-training waitlist page for planned March 2027 launch planning, with Taylor Municipal Airport (T74) preferred but explicitly unconfirmed.
- Kept the national Apex Advantage funnel and existing checkout/registration routes intact.
- Routed local training CTAs to the Central Texas waitlist and added mobile full-width CTA treatment.
- Reduced the Central Texas form to name, email, and preferred area.
- Kept CRM persistence authoritative: the success state and conversion measurement follow a confirmed `capture-waitlist-lead` response. Existing email deduplication remains, with a normalized-email uniqueness migration guard for concurrent submissions.
- Added first-touch and conversion-touch attribution JSON fields without PII and deterministic persisted-lead event identity.
- Preserved the verified `/marketing-funnel` local reporting section and `get_flight_training_funnel_stats` path.
- Removed unconfirmed aircraft rental pricing from the local pages; retained the qualified planned `$75/hour for instruction` language.

## Verification
- Targeted and relevant tests: `11` files, `872` tests passed.
- Full portal suite: `83` files, `2,099` tests passed.
- Browser desktop check: page loaded at 764px viewport; exactly three visible form fields; CTA row rendered.
- Browser 390px check: exactly three visible form fields, 51px submit button, and no horizontal overflow.
- Browser mocked success check: CRM response returned `lead-test-1`; success state displayed; `flight_training_lead_created` emitted after persistence with `client_event_id`; analytics properties contained no email/name.
- Failure behavior is covered by the existing waitlist submission tests; browser live backend calls were not made.

## Artifacts
- `docs/screenshots/central-texas-mobile-390.png` — captured 390px mobile layout.
- Desktop layout was inspected in the browser; a durable desktop screenshot was not available after the browser harness session timed out during recapture.

## Migration status
- `portal/supabase-portal-schema-v190-central-texas-conversion-sprint.sql` is prepared for review only and was not applied.
- It adds attribution columns, analytics event identity uniqueness, and normalized lead-email uniqueness. Before applying, an owner must preflight existing duplicate email values; no production database was changed.

## Scope limitations
- Taylor location, aircraft, insurance, final rates, and March 2027 launch remain planning items and are not represented as confirmed operations.
- No production deployment, external publication, notification, merge, or financial action was performed.
- The migration has not been applied, so production schema changes remain pending owner approval.

## Rollback notes
- Revert the sprint commit to restore the local CTA/page/script/function changes.
- If the prepared migration is later applied, use its documented rollback statements only after confirming dependent data and indexes.
