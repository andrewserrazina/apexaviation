# Review checklist — MEM-040 / MEM-041

**Current disposition: NOT APPROVED / UNPUBLISHED.** Every execution box is intentionally unchecked.

## Content and offer

- [ ] Owner confirms $19.99/month as the only price in these assets.
- [ ] Owner confirms the released, eligible digital-resource catalog.
- [ ] Copy review confirms no discount, trial, lifetime, annual, guaranteed-result, or unapproved-inclusion claim.
- [ ] Standalone-purchase preservation wording is approved.
- [ ] Service-boundary wording is approved.

## Destination and attribution

- [ ] MEM-036 supplies the final owner-approved membership URL.
- [ ] UTM links pass the convention in `UTM_CONVENTION.md`.
- [ ] Reporting owner confirms backend-confirmed purchase event is the conversion source.
- [ ] No PII appears in URLs, UTMs, or aggregate reporting.

## MEM-040 external setup

- [ ] ManyChat workspace/channel identity is confirmed.
- [ ] Consent, stop, deduplication, and no-response behavior are configured and tested.
- [ ] Human support handoff and response language are confirmed.
- [ ] Test flow is run only in an approved non-public/test context.
- [ ] Owner explicitly approves scheduling/publishing/activation.

## MEM-041 audience safety

- [ ] Aggregate segment counts are reviewed without exposing customer PII.
- [ ] Active members, opt-outs, unknown states, and refunded/disputed states are suppressed.
- [ ] Recipient snapshot is approved before any send.
- [ ] Existing lifecycle consent, cooldown, and unsubscribe controls are retained.
- [ ] Owner explicitly approves the final message and send.

## Release boundary

- [ ] No message is sent.
- [ ] No social content is published.
- [ ] No ad is changed or activated.
- [ ] No backend or entitlement change is made.
- [ ] No website implementation file is modified by MEM-040/MEM-041.
