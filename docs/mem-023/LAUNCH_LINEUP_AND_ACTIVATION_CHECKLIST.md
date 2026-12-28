# APEX-MEM-023 Launch Lineup and Activation Checklist

Status: read-only production verification and activation preparation. No production writes, migrations, flag changes, Stripe mutations, merges, or deployments were performed.

## Verified production inventory

Evidence source: read-only Supabase queries against project `wqzfhcjsfzwrimvsudxy`.

| Approved category | Authoritative resource / ID | Production evidence | Membership status |
|---|---|---|---|
| Private Pilot Checkride Prep Pack | `checkride:private_airplane`; `checkride_products.certificate_key=private_airplane`; prefix `PPL` | Product exists; `dpe_questions` has 400 private-pilot rows; 464 total DPE rows; 166 scenario rows; active ACS version is FAA-S-ACS-6C | Catalog row exists, released, `member_eligible=true` |
| Private Pilot Question Bank | `dpe_questions` for the private-pilot surface; served through the existing premium resolver/functions | 400 private-pilot rows; server-side premium access paths are documented in MEM-015 | Covered by the Checkride capability; no separate catalog row was observed |
| Checkride Scenarios | `dpe_questions.is_scenario=true` on the DPE surface | 166 scenario rows; `portal_scenario_progress` has 0 rows in the aggregate check | Covered by the Checkride capability; no separate catalog row was observed |
| Systems Lab | `systems_lab_attempts` / existing Systems Lab static and interactive surfaces | Table exists; access is now server-authoritative through the MEM-036 entitlement gate, with RLS for direct requests | Included with All-Access at $19.99/month for active, canceling, and grace members; historical purchases/admin preview remain separate |
| Readiness Assessments and Progress Tools | `readiness_snapshots`, `portal_practice_attempts`, `mobile-readiness` and related server paths | 44 readiness snapshots; 30 practice attempts, 22 completed; existing resolver gates premium detail | Membership-included through the central Checkride/readiness resolver where released; no separate catalog row observed |
| ACS Mastery / Explorer | `acs_versions` and existing ACS resolver/catalog controls | One active version: `private_pilot` / `FAA-S-ACS-6C`; all three checkride products report `is_public=false`; no released ACS capability row observed | Not approved for public membership access until an explicit released, member-eligible catalog entry exists |

### Study Pack state

Production contains two packs: `airspace_mastery` (active, published `1.0.0`) and `weather_mastery` (inactive, published `1.0.0`). Both versions are published. No Study Pack membership catalog row was observed. Therefore neither pack is membership-included through the versioned Study Pack gate; historical purchase access remains independent.

### Excluded from membership

Instructor-led ground instruction, Mock Oral appointments, Private Instruction, flight training, aircraft rental, operational invoices, and other human-delivered services remain separate service paths. Draft/unreleased/experimental ACS and other unreleased resources remain excluded.

## Catalog finding

`capability_catalog` is not empty: it contains exactly one currently released, member-eligible row:

- `checkride:private_airplane` / resource kind `checkride_prep` / title `Private Pilot Checkride Prep`
- `released_at=2026-12-25 01:28:22 UTC`
- `member_eligible=true`

No catalog population change is authorized or required for the currently released Checkride capability. Adding Study Pack or ACS rows requires owner-approved, version-specific release evidence and a separately authorized production migration/write; do not infer eligibility from publication alone.

## Architecture and access controls

- Membership authorization is server-side through `_shared/entitlements.ts` and the premium access gates.
- Study Packs require exact `study_pack:<pack_id>:version:<published_version>` approval plus released/published version checks.
- Historical standalone entitlements remain independent and pack-specific.
- Systems Lab is an All-Access benefit and remains RLS-scoped to the authenticated profile; free accounts retain records but not interactive access.
- ACS draft/admin preview is not commercial membership access.

## Current activation blockers

1. Production enrollment flags remain disabled; no flag change was authorized here.
2. `MEMBERSHIP_LIVE_MODE_ENABLED` was previously observed true while enrollment gates were false; this configuration should be reconciled by the owner before activation, without exposing secret values.
3. One pending checkout reservation is expired; it must be handled only by the approved atomic recovery procedure, not manual deletion.
4. No Study Pack or ACS membership catalog approval exists beyond the Checkride row.
5. A completed live payment lifecycle remains unverified.

## Focused verification

- Portal entitlement/billing/reconciliation tests: **4 files, 137 passed**.
- No code or production data was changed by this workstream.

## Safe activation sequence (future authorization required)

1. Re-read effective production flags and reconcile live-mode/kill-switch values.
2. Confirm the approved catalog lineup and add only separately approved, released catalog rows through a reviewed migration/write.
3. Resolve the expired reservation through the existing atomic expiry/recovery path; verify counts before/after.
4. Run authenticated synthetic QA for free, member, historical purchaser, expired/revoked, cross-account, and instructor-service boundaries.
5. Enable backend enrollment only after the lineup and controls pass; then enable the frontend flag.
6. Verify checkout, webhook, entitlement, cancellation, and emergency-disable observability.
7. Roll back by disabling enrollment/commercial gates and, if necessary, the emergency kill switch; do not remove historical entitlements or use unrelated migration rollbacks.

Public launch remains **NO-GO** until the blockers above are resolved and separately authorized.
