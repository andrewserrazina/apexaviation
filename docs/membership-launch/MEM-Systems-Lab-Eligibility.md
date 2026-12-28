# MEM-036 — Systems Lab eligibility

Systems Lab is included in Apex Advantage All-Access at exactly **$19.99/month**. This is the canonical implementation note and supersedes prior free-Systems-Lab copy.

## Access matrix

| Account state | Interactive web/native lab | Progress and saved records | Notes |
|---|---:|---:|---|
| Anonymous | No | No | Route shows sign-in/upgrade CTA. Static source assets may remain publicly fetchable. |
| Free authenticated | No | Existing records preserved; new reads/writes denied | Server-authoritative RLS gate denies direct table requests. |
| Active membership | Yes | Yes | Released `systems_lab` catalog capability. |
| Canceling membership | Yes until paid-through end | Yes | Cancellation at period end does not cut current access. |
| Payment grace | Yes through bounded grace | Yes | Access ends when `grace_until` passes. |
| Expired or revoked | No | Existing rows retained; new reads/writes denied | Revocation is separate from standalone ownership. |
| Explicit historical Systems Lab grant | Yes | Yes | Only an identified Systems Lab-specific grant survives membership lapse; unrelated purchases do not imply access. |
| Admin | Preview allowed | Read preview allowed | Admin preview is not commercial entitlement. |

## Architecture and ordering

- `portal/supabase/functions/_shared/entitlements.ts` owns the pure lifecycle and union semantics. Membership access is active, canceling, or grace only; expired/revoked/free users do not receive the membership source.
- `portal/supabase-portal-schema-v200-systems-lab-entitlement.sql` is additive and default-safe. v199 is reserved by AO-OPS-004. v200 seeds the released catalog key, adds an explicit-grant table and `systems_lab_can_access(uuid)`, and intersects existing Systems Lab RLS policies with the server-authoritative entitlement check. It does not delete progress or unrelated standalone grants.
- Apply the existing membership foundation first, then v200, after rechecking migration reservations and recovery gates. Do not apply or deploy from this PR.
- No Stripe object, secret, checkout, or App Store flow is changed. iOS web checkout remains off pending compliance.

## Rollback and preservation

No destructive rollback is required for this readiness PR. If owner-authorized withdrawal is needed before activation, disable the membership release gate, leave catalog/progress rows intact, and remove only the v200 restrictive policies/function in a separately reviewed forward migration. Never delete progress or entitlement rows to roll back.

## Direct-asset limitation

The static source tree contains inherently public HTML/JS/content assets on hosts that serve them directly. This PR does not claim full direct-asset security. Interactive routes use a server-authoritative gate and show a professional premium preview/CTA; backend progress/attempt requests are denied by RLS for free, expired, and revoked users. Moving protected content behind an authenticated artifact/function boundary remains a blocker for a full direct-asset security claim.

## Tests and activation gates

Focused entitlement tests cover anonymous/free, active, canceling, grace, expired, revoked, historical purchase, and admin preview. Mobile bootstrap carries the server result and native screens do not prepare or sync lab assets when denied. Activation still requires owner approval, migration/recovery gates, deployed-function parity, static-host configuration, browser/device QA, and fresh remote CI. This PR makes no production activation claim.
