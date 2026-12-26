# APEX-ACS-030 Catalog / Entitlement Integration Plan

No catalog or entitlement mutation is authorized by this package. This is a design-only plan.

- Catalog eligibility must be scoped to the approved Private Pilot release identifier and exact manifest SHA, not a broad certificate or title match.
- All-Access may consume only the released Private Pilot identifier after publication; it must not expose draft, proposed, Instrument, Commercial, or instructor-delivered records.
- Preserve standalone Private Pilot access rules and administrative/instructor access. Do not change billing, prices, checkout, provider objects, membership flags, or entitlement rows in this package.
- Add a default-off release gate and an explicit catalog allow-list. A gate change is a separate authorization and PR.
- Before activation, test standalone access, All-Access access, draft exclusion, Instrument/Commercial exclusion, unknown certificate behavior, and entitlement non-conflict.
- Release ordering: content publication authorization and readback first; catalog integration review second; entitlement activation only after separate owner authorization and rollback readiness.
