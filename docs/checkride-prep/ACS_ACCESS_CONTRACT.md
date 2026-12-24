# Finalized ACS Access Contract

This contract applies to the Checkride Prep products and is enforced by the server-side `checkride-prep` and `get-portal-access` functions. Client state is presentation-only; a missing or failed server access response fails closed.

## Access sources

Access is the union of independent sources:

- **Standalone Private Pilot purchase:** `profiles.checkride_prep_unlocked` or a matching `portal_access_purchases` row opens only the existing Private Pilot product.
- **Certificate entitlement:** an unrevoked `checkride_entitlements` row for the exact `certificate_key` opens that certificate only.
- **All-Access membership:** the server-side `member_has_active_membership` authority may open released member-eligible products. It never creates or removes standalone purchase or certificate-entitlement records.
- **Admin:** `profiles.role = 'admin'` may preview unreleased content and access released content for support. Admin access is not a student entitlement.

No client-supplied flag, product key, or membership claim is trusted for authorization.

## Release and draft isolation

- Non-admins receive `404 not_found` for unreleased products, even if they have a matching entitlement or membership.
- Students receive approved content only, scoped to the requested certificate and its item-key prefix.
- Admin preview may include non-retired draft or in-review versions, but never retired rows.
- A certificate session stores its certificate server-side; every oral turn re-checks ownership against that stored certificate.
- Unknown resources and unavailable server-access results fail closed.

## Compatibility guarantees

- Standalone purchase access remains valid when membership lapses, is canceled, refunded, or disputed.
- A membership grant does not grant another certificate's standalone entitlement and does not widen existing Private Pilot functions.
- The public site does not advertise or link unreleased certificate products.
- The mobile and web Checkride Prep clients use the same server contract; no client can promote draft content or bypass the certificate scope.

## Interfaces

- `portal/supabase/functions/checkride-prep/index.ts` — certificate catalog, content, and oral-session access.
- `portal/supabase/functions/get-portal-access/index.ts` — session-bound portal access summary for legacy portal UI gating.
- `portal/supabase/functions/_shared/entitlements.ts` — pure membership/capability resolver and lifecycle rules used by focused tests and compatible access paths.

This document records an interface only. It does not apply migrations, enable a release gate, or authorize deployment or billing changes.
