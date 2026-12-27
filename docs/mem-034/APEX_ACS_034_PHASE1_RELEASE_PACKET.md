# APEX-ACS-034 Phase 1 — Private Pilot ACS Mastery release packet

**Phase:** 2 implementation and release execution package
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

## Approved production release artifact

The pending candidate is preserved unchanged. A separate production artifact was generated from it by changing only the release schema/identifier, approval metadata, and provenance fields:

- Candidate SHA-256: `f45c1496da513b49ef549bff7d4872b8d2105d8a80806921dd8224daaeaf9a24`
- Release artifact: `docs/mem-034/CORRECTED_9_PLUS_ORIGINAL_277_RELEASE.json`
- Release artifact SHA-256: `41d96c28b97282cab59e4f1ab4590406e6d73849d84ed1c3f2f78e56423ef5dd`
- Identity tuple proof: **PASS** — all 286 `(item_key, item_uuid, version, selected_content_hash)` tuples are unchanged.
- Approval provenance: this packet and the recorded owner/CFI approval statement above.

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

Independent production SQL readback was supplied by the owner at `2026-12-26T23:22:00Z` through the connected Supabase interface. It reported all 286 Private Pilot records matching the expected baseline identities and stored hashes, 277 matching the selected hashes, nine requiring the approved corrections, all three products unpublished, and zero subscriptions/ACS entitlements.

The supplied readback is the production baseline for the authorized execution window. No customer rows are included in this packet.

## Supabase Preview reconciliation

PR #473 check inspection at the audited head reported:

- Cloudflare Pages `apexadvantage`: pass.
- Cloudflare Pages `apexaviation`: pass.
- Workers Builds `apexaviationgroup`: pass.
- **Supabase Preview: skipped**, not passed.

The provider's preview branch listing was read-only inspected: default `main` preview branch is `MIGRATIONS_FAILED`; no equivalent ACS database evidence was produced. Supabase Preview is therefore reconciled as an owner/provider exception only, not as equivalent production schema, ledger, count, hash, visibility, or recovery evidence. The owner must attach the equivalent read-only production evidence described above or explicitly accept this residual evidence gap in the single consolidated production execution authorization.

## Backup, PITR, and isolated restore

Read-only `supabase backups list` for `wqzfhcjsfzwrimvsudxy` returned `pitr_enabled=false`, `walg_enabled=true`, and `backups=[]`. No timestamped restorable backup/PITR point, restore identifier, named recovery operator, isolated restore target, or isolated restore-success evidence was available.

**Backup status: validated archive; restore rehearsal waived by owner.** The timestamped custom archive has 2,813 TOC entries, nonzero contents, and SHA-256 `faf6ae091b14c75906ec39819532d9692daaf477f94cd8e627942b65bfe23f38`. The owner explicitly accepts the residual risk of untested restoration. No restore success is claimed.

The archive remains outside the repository under the secured Hermes scratch directory. No production restore was attempted.

## Reservation and recovery procedure

No production reservation-row query was performed, so current expired-reservation counts/status are **unverified**. The repository procedure was inspected read-only: the candidate `20261225020000_v198_membership_checkout_reservations.sql` defines an atomic, server-side replacement path for failed or expired pending reservations and the application calls the reservation RPC before best-effort Stripe-session expiry. The migration is explicitly marked **NOT APPLIED** in source and was not invoked.

Reservation status is therefore **unverified / no mutation performed**. If the previously documented expired pending reservation still exists, it must be handled only through the approved atomic recovery path with before/after aggregate readback; never delete it manually and never invoke the path during Phase 1.

## Final execution readback — completed

The owner reports that production publication executed successfully through ChatGPT's connected Supabase interface. This is the final owner-supplied production readback for closure:

- Approved Private Pilot items: **286**.
- Review audit events: **572** (two transitions per item through `review_checkride_content()`).
- Private Pilot product: `private_airplane.is_public = true`.
- Instrument and Commercial: remain excluded from this release.
- Membership billing, Stripe, subscriptions, and new ACS entitlements: unchanged and excluded.
- No promotion or publication script was rerun during reconciliation.

The release is closed as **PUBLISHED — Private Pilot only**. The earlier pre-execution statements below are historical phase evidence and are superseded by this final execution readback.

## Scope, status, and next gate

- PR scope: reconciled to the merged Private Pilot release in PR #474 targeting `main`; the earlier PR #473 references are historical implementation provenance.
- Production promotion and publication: completed; final owner-supplied readback confirms 286 approved items, 572 review events, and `private_airplane.is_public = true`.
- Final production status: **PUBLISHED — Private Pilot only**.
- Instrument and Commercial remain unpublished. Membership billing, Stripe, subscriptions, and new entitlement activation remain excluded.
- Phase 2 result: **CLOSED** under the owner's explicit restore-rehearsal waiver. The retained backup remains outside the repository; no isolated restore success is claimed.

## Verification commands and results

- `python` manifest SHA/count/mapping audit: **PASS** (286 / 9 / 277; locked SHA matches).
- `npm test -- --run test/acs031ReleaseManifest.test.js test/acs032ContentCorrections.test.js` from `portal/`: **PASS — 7 tests / 2 files**.
- `npm run lint` from `portal/`: **PASS — pre-existing warnings only; no errors**.
- `npm run build` from `portal/`: **PASS — Vite production build completed**.
- `git diff --check`: **PASS — no whitespace errors**.
- PR checks at reviewed head: three provider checks passed; Supabase Preview skipped.
