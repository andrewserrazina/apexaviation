# LAB003 protected release candidate checklist

Status: **NO-GO until qualified CFI review and owner release authorization.** This document does not promote the lab, change entitlements, deploy, or publish.

## Candidate pin

- Review candidate baseline: `c13f8ef0ec05edf79593bb290daf8f16fe24d628`
- PR: #503 (draft)
- Registry state: LAB003 remains planned/candidate and outside the released `labs.json` list.

## Release gates

- [ ] Qualified CFI acceptance record completed against `LAB003_SOURCE_REGISTER.md`, `LAB003_SOURCE_REGISTER_DETAILED.md`, and the training aircraft POH/AFM.
- [ ] Owner visual acceptance of the exact candidate screenshots, contact sheet, and continuous browser recording.
- [ ] Registry promotion reviewed as a separate change; no promotion by this checklist.
- [ ] Protected asset packaging verified: candidate source is absent from production artifacts and delivered only through the approved authenticated allowlist.
- [ ] All-Access entitlement integration verified server-side, default-off until separately authorized; no standalone access or preview bypass.
- [ ] Existing Systems Lab progress preservation verified; no migration or progress reset.
- [ ] Authorized member access verified in an approved non-production/preview environment.
- [ ] Unauthorized access denial verified directly at the server-authoritative boundary.
- [ ] Desktop and mobile browser verification completed; physical-device status recorded separately.
- [ ] Rollback target and commands recorded before merge/deployment.
- [ ] Post-release smoke test completed against the exact deployed revision; excluded URLs return denial/404 as designed.

## Acceptance commands

```text
npm run build
node --test test/systems-lab/carburetion-sim.test.mjs test/systems-lab/carburetion-candidate.test.mjs test/systems-lab/release-package.test.mjs
node --test "test/systems-lab/*.test.mjs"
node --test test/systems-lab/e2e/carburetion.e2e.mjs
```

No command in this document authorizes production mutation.
