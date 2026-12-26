# ACS Mastery / Explorer Release Readiness

Status: read-only investigation. No production writes, migrations, feature-flag changes, deployments, Stripe mutations, or enrollment activation were performed.

## Executive finding

ACS Mastery is **not a separately released production product**. The current implementation contains two related but distinct surfaces:

1. **Existing Checkride Prep**: the released Private Pilot product and current membership capability.
2. **ACS Explorer/readiness tooling**: ACS task breakdown and readiness functions gated through Checkride Prep access.

The separate label “ACS Mastery” has no production capability-catalog row, public product row, or independently released content path in the inspected state.

## Evidence

### Existing Checkride Prep

- `capability_catalog` contains exactly one released eligible row: `checkride:private_airplane`.
- `checkride_products` contains three certificate products; all report `is_public=false`.
- `dpe_questions` contains 464 total rows, including 400 `private_pilot` rows and 166 scenario rows.
- `get-premium-content` explicitly serves the `private_pilot` question bank, quick references, and lessons after the central premium entitlement check.
- Existing membership resolver maps the released catalog row to `private_checkride_pack`.

This is the currently evidenced membership-ready Checkride Prep surface, not proof that every ACS surface is released.

### ACS Explorer / readiness

- Production has one active ACS version: `private_pilot` / `FAA-S-ACS-6C`.
- `acs_tasks` contains 61 tasks; 13 support digital assessment.
- `mobile-readiness` exposes the ACS task breakdown only after `requirePremiumAccess()` succeeds.
- `mobile-bootstrap` resolves the learner's ACS training context and suppresses premium readiness detail for users without premium access.
- No ACS-specific `capability_catalog` row exists.

Therefore ACS Explorer exists as an implementation component of the Checkride/readiness experience, but it is not independently published as an All-Access catalog capability.

### ACS Mastery content publication

- `checkride_content_items` contains 878 rows, all with `status='draft'`.
- By certificate: `private_airplane` 286 draft / 0 approved; `instrument_airplane` 227 draft / 0 approved; `commercial_asel` 365 draft / 0 approved.
- `checkride_content_items` is the content source used by the certificate-scoped `checkride-prep` endpoint. Students receive only `status='approved'` rows; admins can preview non-retired rows.
- The endpoint's publication gate denies products where `checkride_products.is_public=false`; admin preview does not create commercial access.

No certificate-scoped ACS Mastery content is currently student-published.

## Exact blockers

1. **Product publication:** all three certificate products have `is_public=false`.
2. **Content approval:** all 878 certificate content items are draft; zero are approved.
3. **Membership catalog:** no ACS-specific or version-specific ACS capability row exists.
4. **Scope ambiguity:** ACS Explorer/readiness is currently bundled behind Checkride Prep, while ACS Mastery would require a distinct approved product/resource definition if it is intended to be a separate benefit.
5. **Release evidence:** no approved content/version manifest was found establishing the exact ACS resource set to expose to members.

These gates appear intentional rather than accidental: the code explicitly treats non-public products as unreleased, filters student content to approved rows, and documents ACS as closed until separately released.

## Minimum release plan

1. Owner/content approval: define whether the launch benefit is the existing ACS Explorer/readiness surface under Private Pilot Checkride Prep or a distinct ACS Mastery capability.
2. Complete and review the intended ACS content for the approved certificate scope.
3. Promote only reviewed content items from draft to approved through the normal controlled release process.
4. Publish only the explicitly approved certificate product(s), with an explicit public-release decision.
5. Add a catalog row only if the chosen ACS surface is a distinct membership resource; use a server-authoritative resource key, `released_at`, and `member_eligible=true`.
6. Add regression tests for member access, free-user denial, admin preview, cross-account isolation, unreleased certificate denial, and historical Checkride entitlement preservation.
7. Run isolated and authenticated QA, then request separate production authorization for the content/catalog publication and flag changes.

Do not mark ACS Mastery as included on the public marketing page until these steps produce a released, member-eligible resource.

## Decision

- Existing Private Pilot Checkride Prep: **released/eligible**, subject to the existing production flags.
- ACS Explorer/readiness tooling: **implemented but dependent on Checkride Prep entitlement; not separately published**.
- ACS Mastery: **not release-ready; no separately released product/content found**.
- Public launch with ACS Mastery included: **NO-GO**.
