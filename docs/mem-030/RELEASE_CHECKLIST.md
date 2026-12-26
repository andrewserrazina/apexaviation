# APEX-ACS-030 Coordinated ACS / All-Access Release Checklist

Current gate: **NO-GO / production execution blocked**. Owner/CFI approval is recorded in `docs/mem-034/APEX_ACS_034_PHASE1_RELEASE_PACKET.md` against the locked manifest; recovery and production preflight remain open.

- [x] Owner/CFI confirms exact 286-item hash set and per-item versions in the Phase 1 approval record.
- [x] Qualified human review evidence exists for every selected item; nine corrected and 277 retained mappings are recorded against the locked manifest.
- [ ] Private Pilot / FAA-S-ACS-6C scope is recorded; Instrument and Commercial remain unpublished.
- [ ] Manifest and candidate content are frozen and hashed.
- [ ] Read-only schema/RLS and preflight counts pass.
- [ ] Separate publication authorization is recorded.
- [ ] Dry-run reports only the selected 286 Private Pilot rows.
- [ ] Publication readback verifies exact hashes, statuses, counts, and exclusions.
- [ ] Catalog allow-list maps only the released Private Pilot identifier.
- [ ] Separate All-Access activation authorization is recorded; default-off until then.
- [ ] Standalone and All-Access auth/entitlement regression tests pass.
- [ ] Rollback target, operator, audit record, and abort criteria are verified.
- [ ] Post-release readback confirms Instrument/Commercial unchanged and unpublished.

## Rollback
Abort before mutation on any preflight mismatch. After an authorized mutation, restore the exact recorded pre-release statuses by UUID, re-read all affected rows and excluded-scope aggregates, and disable the catalog/entitlement gate if activation has separately occurred.
