# Multi-certificate Checkride Prep architecture

## Principle

Isolation by construction. New and revised content lives in tables that no existing function,
page or app reads, so a draft cannot reach a current student by omission of a filter.

```
content/checkride-prep/*.json ──validate──> generate_seed ──> checkride_content_items (draft)
                                                                    │ instructor review
                                                                    ▼ approved
web preview ──┐                                              checkride-prep function
              ├──> checkride-prep (auth + release + entitlement) ──> content / simulated oral
mobile client ┘
student records: checkride_item_progress, checkride_binder_entries, checkride_oral_sessions (RLS)
```

## Certificates

| key | product | ACS | id prefix |
|---|---|---|---|
| `private_airplane` | Private Pilot Checkride Prep | FAA-S-ACS-6C | PPL |
| `instrument_airplane` | Instrument Rating Checkride Prep | FAA-S-ACS-8C | IRA |
| `commercial_asel` | Commercial Pilot Checkride Prep (ASEL) | FAA-S-ACS-7B | CAS |

Multi-engine commercial becomes a fourth key (`commercial_amel`) with its own content; shared
items are copied, not cross-referenced, so progress and review stay independent. The ACS file
already contains the AMEL tasks.

## Access rule

`decideAccess` (TypeScript) and `can_use_checkride_prep` (SQL, used by RLS) express one rule:

- admin: allowed (preview, including unapproved content, while unreleased);
- otherwise the product must be released (`checkride_products.is_public`) **and** the user
  entitled;
- Private Pilot entitlement: unchanged existing rule;
- Instrument/Commercial: an unrevoked `checkride_entitlements` row for that certificate.

`checkride_entitlements` cannot hold `private_airplane`, so there is one source of truth per
product. Nothing in this work writes `checkride_prep_unlocked` or `portal_access_purchases`.

## Content versioning and review

`(item_key, version)` rows are immutable. States: `draft → in_review → approved` or
`changes_requested`, and `approved → retired`. Transitions happen only through
`review_checkride_content()` (admin only) and are logged append-only. One approved version per
key; approving a new version retires the previous one.

## Isolation guarantees and where they are tested

| Guarantee | Test |
|---|---|
| Entitlement boundaries, existing purchasers, anon cannot execute | `portal/test/checkridePrepSchema.pglite.test.js` |
| Review workflow, versioning, progress and binder isolation | same |
| Access, visibility, oral scope, readiness, existing paths not widened | `portal/test/checkridePrepRules.test.js` |
| Binder rendering and response isolation | `portal/src/components/checkride/checkride.test.jsx` |
| Web/mobile contract | `mobile-expo/test/checkridePrep.test.ts` |
| ACS codes, unique ids, citations, content rules | `portal/test/checkridePrepContent.test.js` |

## Readiness indicator

Per ACS area, from the student's own self-ratings: `not_started`, `building`, `needs_work`
(more than 25% of practiced items rated needs-work), `on_track` (at least 80% practiced and 80%
of those confident). It measures study coverage. It is not validated against checkride results
and the UI says so.

## Not built in this pass

- Stripe checkout, webhook and Apple IAP paths for the new products (see packaging doc).
- Student screens in the public web portal and the iOS app (admin preview only).
- ACS Explorer and readiness-v3 integration for the new certificates.
- In-browser content editing: authors edit JSON and re-seed; reviewers approve in the portal.
- Audio or voice for the simulated oral.
