# APEX-MEM-013-R11 tax determination packet

## Purpose

Provide a concise fact pattern for a Texas CPA or sales-tax specialist before any membership billing is enabled. This packet is informational, not a tax opinion. No production configuration has been changed.

## Business and product

- Business: Apex Aviation, an aviation training and education business.
- Product: Apex Advantage All-Access Membership.
- Price: **$19.99/month USD**, one recurring subscription item, tax-exclusive.
- Stripe catalog approved for this workstream: account `acct_1TpcLE1GdMwnyGbN`, product `prod_Vs7z8gUIpAkfhN`, price `price_1UqNjF1GdMwnyGbNFyUzF1ZY`.
- Current Stripe checkout configuration: automatic tax disabled; tax-ID collection disabled; no trial, promotion, discount, invoice item, or tax rate. Tax-involved invoices are rejected by server-side validation.

## Verified feature inventory

Only the released/member-eligible capability is included in the current entitlement claim:

- `checkride:private_airplane` — Private Pilot Checkride Prep; released and member eligible.

Excluded from this membership claim:

- Instrument Rating Checkride Prep — unreleased/draft.
- Commercial Pilot Checkride Prep (ASEL) — unreleased/draft.
- Instructor services, experimental features, and other unreleased services — excluded.

## Service scope and standalone treatment

The membership provides access to the verified digital checkride-preparation resource and any future resource only after separate release and eligibility approval. It is not a purchase of flight hours, aircraft rental, a scheduled flight lesson, or instructor time. Live or personalized services (including flight instruction, checkride preparation with an instructor, consulting, or other human-delivered aviation services) remain separate products and are not included in this membership tax claim.

Standalone purchases and grants retain their existing entitlement path. A membership refund or dispute must not remove unrelated standalone access.

## Proposed QA jurisdiction

- Proposed controlled QA jurisdiction: **[Texas city/county and customer location — CPA to confirm]**.
- QA profile owner: `aserrazina101+aatqa@gmail.com`.
- Immutable Supabase profile/user ID: **1126d710-da3c-473b-b5ad-44aed962dd7d** (retrieved 2026-12-25 by an authorized read-only server-side query against `public.profiles` matching the owner-reported QA email; the email remains coordination-only and is not an authorization key).
- QA must remain limited to explicit server-verified profile IDs in `MEMBERSHIP_TEST_PROFILE_IDS`; email is never an authorization key.

## Owner-reported tax determination (not independently substantiated)

- Determination reported by the owner for this workstream: **nationwide sales without collecting sales tax** for the $19.99/month membership.
- Owner direction: retain **$19.99 USD**, keep automatic tax and tax-ID collection disabled, do not enable Stripe Tax, and collect no tax on the initial controlled transaction.
- Provenance: owner-reported determination in the APEX-MEM-013-R11 task context; no signed tax opinion, CPA/specialist memo, nexus analysis, permit/registration record, sourcing analysis, jurisdiction-by-jurisdiction support, named approver, or effective date was supplied in this packet.
- Scope is therefore **not independently verified** and must not be treated as a tax opinion or permanent nationwide conclusion. Supporting evidence, the responsible tax approver, effective date, and re-review triggers remain required before any broader launch decision.
- This documentation update does not alter checkout or tax code behavior. The controlled transaction remains blocked by the existing release/configuration gates.

## Questions for the Texas specialist

1. Is the digital checkride-preparation membership taxable in Texas, and what is the correct classification (taxable service, information/digital product, educational service, or other)?
2. Does the absence of live instruction change the classification or sourcing result?
3. Is a Texas sales-tax permit required for this product, and what registration effective date applies?
4. What Texas and local tax nexus facts must be monitored (location, personnel, property, fulfillment, economic nexus, marketplace activity, or other contacts)?
5. How should customer location and sourcing be determined for an online member using digital content?
6. Is tax due for the proposed QA jurisdiction, and should QA use a tax-inclusive or tax-exclusive price after the decision?
7. What invoice, receipt, tax-disclosure, exemption-certificate, and refund language is required?
8. Are standalone flight instruction, aircraft rental, checkride-prep content, and other offerings classified separately?
9. Does Stripe Tax need to be enabled, or is a different calculation/filing process required?
10. What filing cadence, records, and exemption/marketplace documentation must be retained?

## Written decisions required before launch

- [ ] Written product classification for the membership.
- [ ] Written determination of Texas permit, registration, and nexus obligations.
- [ ] Written sourcing/customer-location method.
- [ ] Written decision on tax-inclusive versus tax-exclusive pricing.
- [ ] Written Stripe Tax / tax-rate / tax-ID configuration decision.
- [ ] Written invoice, disclosure, exemption, refund, and record-retention requirements.
- [ ] Written treatment of live/personalized services and standalone products.
- [ ] Named approver, decision date, effective jurisdiction set, and re-review trigger.

Until these decisions are recorded, keep membership billing disabled and do not create Stripe objects or run a transaction.
