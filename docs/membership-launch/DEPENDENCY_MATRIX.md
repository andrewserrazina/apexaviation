# Dependency matrix

| Dependency | Needed by | Status | Evidence / note |
|---|---|---|---|
| `create-checkout-session` matches repository | Checkout | blocked | Drift reported by owner; not re-verified |
| `create-billing-portal-session` matches repository | Cancel / manage billing (public copy promises this) | blocked | Drift reported by owner; not re-verified |
| v197/v198 membership foundation state | Catalog, grace, revoke, event ledger, checkout reservations | blocked | Production metadata shows v197/v198 objects; repository labels and migration ledger require checksum/order reconciliation. Do not reapply. |
| `MEMBERSHIP_ALL_ACCESS_ENABLED` on | Member access to Checkride Prep, AI DPE, Binder | prepared-awaiting-activation | Default off; production value unverified |
| Resolver-based functions deployed (`get-portal-access`, `get-premium-content`, `dpe-chat`, `get-checkride-binder-content`, `checkride-prep`) | Same | implemented-awaiting-deployment | Deployed revisions unverified |
| `membership` function and `membership-stripe-webhook` | Enrollment and lifecycle | implemented-awaiting-deployment | Webhook documented as not deployed |
| One verified subscription and lifecycle event | Launch confidence | not-started | Production subscriptions/events reported zero |
| Browser acceptance (desktop, mobile, signed-out, signed-in) | Public pages and portal handoff | blocked | Browser tooling unavailable |
| AO-OPS-004 recovery / migration | Production migration window | blocked | Pending; out of scope for this branch |
| Auto-renewal terms in `site/terms.html` | Recurring billing disclosure | not-started | Owner / legal review |
| Owner-approved released-resource catalog | MEM-040/041 copy | not-started | v197 seeds only `checkride:private_airplane` |
| Server-side membership analytics | MEM-039 dashboard | not-started | CTA clicks are intent, not conversions |

## Order constraints

- Public pages (MEM-036) must not deploy before checkout, billing portal and member access are verified.
- MEM-040/041 must not activate before the public pages are live and verified.
- Membership lifecycle emails depend on the webhook being the authoritative event source.
