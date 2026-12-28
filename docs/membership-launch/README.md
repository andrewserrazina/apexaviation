# Membership launch review package — MEM-040 / MEM-041

**Status: UNPUBLISHED / REVIEW ONLY.** This package is a planning and copy-review artifact. It does not send messages, publish social content, change ads, create ManyChat automations, access customer PII, change backend behavior, or alter entitlements.

## Program coordination (canonical)

Start with `PROGRAM_STATUS.md`, then `WORKSTREAM_REGISTER.md`, `DEPENDENCY_MATRIX.md`, `PRODUCT_ACCESS_MATRIX.md`, `ACCEPTANCE_CRITERIA.md`, `RELEASE_SEQUENCE.md` and `FINAL_LAUNCH_REPORT.md`. The sections below cover only the MEM-040 / MEM-041 drafts.

## Scope

- **MEM-040:** ManyChat/social funnel for an approved review path from social content to an Apex Advantage membership information page.
- **MEM-041:** Existing-customer upgrade campaign for customers with historical standalone purchases.
- **Out of scope:** website implementation files (owned by MEM-036), backend/schema work, production data queries, ad changes, discounting, trials, lifetime promises, and external communications.

## Governing offer guardrails

- Membership price: **$19.99/month**.
- Historical standalone purchases remain intact; membership messaging must never imply that a prior purchase is replaced, revoked, or required to be repurchased.
- No discount, free trial, promotional price, annual/lifetime promise, or availability claim is introduced here.
- Membership access must be described only as access to released, approved digital resources. Do not name an item as included unless the owner-approved catalog confirms it.
- Live instruction, aircraft rental, flight hours, instructor time, consulting, or other personalized services are not represented as included.
- Every social, ManyChat, and email asset remains a **draft pending owner approval**.

## Package contents

| File | Purpose |
|---|---|
| `MEM-040_MANYCHAT_SOCIAL_FUNNEL.md` | Trigger, consent, branches, handoff, suppression, and QA specification |
| `MEM-041_EXISTING_CUSTOMER_UPGRADE_CAMPAIGN.md` | Aggregate segment definitions, draft email/message copy, and entitlement-safe rules |
| `UTM_CONVENTION.md` | Exact parameter conventions, examples, and reporting contract |
| `FAQ_SUPPORT_RESPONSES.md` | Review-ready customer/support answers and escalation rules |
| `REVIEW_CHECKLIST.md` | Approval, implementation, and launch gates; all external actions remain unchecked |

## Repository audit findings

- No existing `docs/membership-launch` package or MEM-040/MEM-041-specific ManyChat/social specification was found before this package was created.
- Existing repository material confirms UTM capture and first/last-touch attribution patterns, but ManyChat account configuration and external campaign records are not available in the repository.
- Existing repository material documents email opt-out and cooldown protections in lifecycle email infrastructure; this package does not activate or modify that infrastructure.
- Existing membership documentation contains unresolved product-scope conflicts. Copy therefore uses the approved price and additive standalone-purchase rule, while requiring a catalog confirmation before any specific inclusion claim.

## Review decisions required

1. Confirm the owner-approved list of released digital resources that may be named in public/member copy.
2. Confirm the destination URL and its final owner-approved copy; MEM-036 owns website implementation.
3. Confirm the ManyChat workspace, Instagram/Facebook account, consent language, and handoff owner outside this repository.
4. Confirm the aggregate customer segment source and suppression export without exposing PII to this workstream.
5. Approve each draft asset before any scheduling, publishing, send, ad change, or automation activation.
