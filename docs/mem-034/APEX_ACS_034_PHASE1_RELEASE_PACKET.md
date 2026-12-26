# APEX-ACS-034 Phase 1 — Private Pilot ACS Mastery release packet

**Phase:** 1 only (approval capture, integrity revalidation, read-only preflight, CI/diff inspection)
**Audit timestamp (UTC):** 2026-12-26T21:26:39Z
**PR:** #473 — https://github.com/andrewserrazina/apexaviation/pull/473
**Reviewed implementation commit:** `ed070d9302ca58d7f83b8fee99ba8e244952312f`
**Branch:** `docs/mem-030-acs-publication-package`
**Scope:** Private Pilot / `private_airplane` / FAA-S-ACS-6C only
**Manifest:** `docs/mem-031/CORRECTED_9_PLUS_ORIGINAL_277.json`
**Locked manifest SHA-256:** `f45c1496da513b49ef549bff7d4872b8d2105d8a80806921dd8224daaeaf9a24`

## Owner/CFI approval record

**Attribution:** Owner/CFI, as supplied in the APEX-ACS-034 work order. No additional reviewer identity or signature has been inferred.

**Verbatim approval statement:**

> I approve the exact 286-item Private Pilot FAA-S-ACS-6C manifest with SHA-256 f45c1496da513b49ef549bff7d4872b8d2105d8a80806921dd8224daaeaf9a24, including the nine corrected records at their listed revised hashes and the 277 unchanged records, for publication as Private Pilot ACS Mastery. This approval does not include Instrument or Commercial content.

**Approval audit metadata:**

- Recorded by: release agent from owner/CFI work-order statement.
- Recorded at: `2026-12-26T21:26:39Z` (UTC).
- Applies to: the exact locked manifest SHA above, nine selected revised hashes, and 277 selected original/unchanged hashes.
- Publication authorization: **not granted by this record**.
- Production execution authorization: **not granted by this record**.
- Instrument and Commercial: explicitly excluded and unreleased.

The locked manifest file is preserved byte-for-byte as the approved content identity. This approval record supersedes the prior *missing exact hash-set confirmation* blocker without changing the manifest or any production status.

## Manifest and content integrity revalidation

- Canonicalization and SHA-256 recomputation: **PASS**; computed and stored digest both equal `f45c1496da513b49ef549bff7d4872b8d2105d8a80806921dd8224daaeaf9a24`.
- Item count: **286**.
- Corrected mapping: **9** rows with `proposed_content_hash`; every selected hash equals its listed revised/proposed hash and differs from its original hash.
- Retained mapping: **277** rows without `proposed_content_hash`; every selected hash equals its listed original hash.
- Version-locked identity: **PASS**; item keys, UUIDs, versions, and selected hashes are present for all 286 rows.
- Exact selected-hash mapping audit digest (ordered identity tuples): `6b934c965c46a65ea623e045c8d4daa2243428f336ed21e0073d37714fdc8b67`.
- Instrument/Commercial scope: **PASS** for exclusion metadata; no approval or publication of either scope is included.

## Read-only production preflight

Target project metadata read-only check: Supabase ref `wqzfhcjsfzwrimvsudxy`, `ApexAdvantage`, region `us-east-2`, status `ACTIVE_HEALTHY`, Postgres 17.6.1.127.

The requested production SQL preflight for migration ledger, schema, RLS policies, aggregate content/product counts, selected content hashes, and product visibility could not be completed from this worktree: the Supabase CLI is not linked for database queries, and no database password/approved SQL session was available. No customer rows were read and no production write was attempted. The project metadata/API-key inventory was not used as a substitute for SQL evidence.

**Required owner action before any production execution authorization:** provide or run an approved read-only SQL session against the exact production ref and attach metadata-only results for migration history/checksums, relevant table columns/indexes, RLS/policy state, aggregate counts by certificate/status, 286 selected hashes, product publication/visibility, and unchanged Instrument/Commercial counts. Do not export customer rows.

## Supabase Preview reconciliation

PR #473 check inspection at the audited head reported:

- Cloudflare Pages `apexadvantage`: pass.
- Cloudflare Pages `apexaviation`: pass.
- Workers Builds `apexaviationgroup`: pass.
- **Supabase Preview: skipped**, not passed.

The provider's preview branch listing was read-only inspected: default `main` preview branch is `MIGRATIONS_FAILED`; no equivalent ACS database evidence was produced. Supabase Preview is therefore reconciled as an owner/provider exception only, not as equivalent production schema, ledger, count, hash, visibility, or recovery evidence. The owner must attach the equivalent read-only production evidence described above or explicitly accept this residual evidence gap in the single consolidated production execution authorization.

## Backup, PITR, and isolated restore

Read-only `supabase backups list` for `wqzfhcjsfzwrimvsudxy` returned `pitr_enabled=false`, `walg_enabled=true`, and `backups=[]`. No timestamped restorable backup/PITR point, restore identifier, named recovery operator, isolated restore target, or isolated restore-success evidence was available.

**Backup status: BLOCKED / unverified.** WAL capability and an empty backup listing are not a restorable point. Never claim backup readiness or perform a production migration on this evidence.

**Owner action:** database/release owner must obtain a timestamped restorable backup or usable PITR timestamp, record the provider identifier/retention and recovery operator, restore it into an isolated disposable target, verify affected aggregate/schema/RLS/hash state, and attach the dated restore readback before requesting execution authorization.

## Reservation and recovery procedure

No production reservation-row query was performed, so current expired-reservation counts/status are **unverified**. The repository procedure was inspected read-only: the candidate `20261225020000_v198_membership_checkout_reservations.sql` defines an atomic, server-side replacement path for failed or expired pending reservations and the application calls the reservation RPC before best-effort Stripe-session expiry. The migration is explicitly marked **NOT APPLIED** in source and was not invoked.

Reservation status is therefore **unverified / no mutation performed**. If the previously documented expired pending reservation still exists, it must be handled only through the approved atomic recovery path with before/after aggregate readback; never delete it manually and never invoke the path during Phase 1.

## Scope, status, and next gate

- PR scope: unchanged from the reviewed ACS-032 implementation; this packet adds release evidence only.
- No production writes, publication, merge, deployment, billing, entitlement mutation, reservation mutation, or content-status transition occurred.
- Final production status remains unchanged and no content was promoted.
- Phase 1 result: **NO-GO for production execution** because production SQL preflight, recovery evidence, isolated restore evidence, and current reservation readback are not verified.
- One consolidated production execution authorization remains required. Do not request multiple approvals. That authorization must name the exact PR/head and manifest SHA, confirm the read-only preflight and restore evidence, state the controlled execution window/operator, and authorize only the Private Pilot publication path while keeping Instrument and Commercial excluded.

## Verification commands and results

- `python` manifest SHA/count/mapping audit: **PASS** (286 / 9 / 277; locked SHA matches).
- `npm test -- --run test/acs031ReleaseManifest.test.js test/acs032ContentCorrections.test.js` from `portal/`: **PASS — 7 tests / 2 files**.
- `npm run lint` from `portal/`: **PASS — pre-existing warnings only; no errors**.
- `npm run build` from `portal/`: **PASS — Vite production build completed**.
- `git diff --check`: **PASS — no whitespace errors**.
- PR checks at reviewed head: three provider checks passed; Supabase Preview skipped.
