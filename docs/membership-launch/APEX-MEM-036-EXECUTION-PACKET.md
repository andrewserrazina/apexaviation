# APEX-MEM-036 Release Execution Packet

**Prepared:** 2026-12-29T00:24:49Z  
**Status:** Release candidate; **NO-GO for production execution** until the gates below are satisfied.

## Current heads

| PR | Branch | Head | State |
|---|---|---|---|
| #481 | `feature/apex-mem-036-conversion-foundation` | `f088baf206a4c1e9c2686c0bc25d007694ccd036` | open / draft |
| #482 | `feature/apex-mem-036-systems-lab-entitlement` | implementation `a0d59194339a7b17019e263188989d7be8f010ba`; packet follow-up `eb7c618fb06a02bc310c686fec4105427d681098` | open / draft, stacked on #481 |
| #483 | `feat/mem-037-042-resumable-next-activity` | `fc460bdbe1f12226200eb69420df2a7e9e088027` | open / draft, independent review |

## Live migration readback

Read-only Supabase metadata for `wqzfhcjsfzwrimvsudxy` shows:

- Latest recorded migration: `20261225020000` (v198).
- v197 (`20261225012822`) is present.
- v199 and v200 are absent.
- `systems_lab_attempts` and `portal_lesson_progress` exist.
- `systems_lab_grants` is absent.
- Aggregate counts: `member_subscriptions=0`, `membership_events=0`, `systems_lab_attempts=1`, lab-key progress rows `=5`.

**Rule:** do not reapply v197 or v198. Reconcile repository labels/checksums with the live ledger. Reconcile AO-OPS-004's independently reserved v199 release window before applying v200. These releases remain technically separable; only the migration ordering/recovery gate is shared.

## Recovery gate

PITR is not enabled for the project. A current logical dump was attempted with `supabase db dump --linked --schema public`; it is blocked because Docker Desktop is unavailable. No current restorable recovery point is claimed.

Before any migration:

```text
1. Obtain an approved current backup or PITR alternative through the Supabase project owner.
2. Record timestamp, operator, artifact path, SHA-256, and retention location.
3. Restore the backup into a disposable isolated PostgreSQL target and verify the affected schema/counts.
4. Re-run the migration ledger, object-absence, RLS, and aggregate-baseline preflights.
```

Rollback is forward-release scoped: disable the feature gate, redeploy the prior approved application/function revision, and use the reviewed v200 rollback only if v200 was actually applied and readback proves it is safe. Do not roll back v197/v198 history or delete subscriptions, purchases, progress, attempts, or grants.

## SL001 owner approval

Historical records remain unchanged:

- Original path: `site/systems-lab/lib/progress.js`
- Original SHA-256: `503aec81df35de444555c7d64491bede413f4e7b62fa5952168b1afd78a29b2c`
- Revised path: `premium/systems-lab/lib/progress.js`
- Revised SHA-256: `7c1b9d697b60f219dace778ab989c9a63ea656df629db1d156e33d61e6299e06`
- Revised commit introducing the one-line change: `71cff07`

The exact change is the comment text `(local testing)` → `(review mode)`; no executable line or instructional JSON changed. `SL001_RELEASE.json` and `SL001_APPROVAL_RECORD.json` remain byte-preserved. The superseding candidate `docs/systems-lab-v0.2/SL001_RELEASE_SUPERSEDING_CANDIDATE.json` is preserved with `status=pending_owner_review`.

The owner approved exactly the revised hash above on 2026-12-28. `docs/systems-lab-v0.2/SL001_RELEASE_SUPERSEDING_APPROVED.json` records it (`status=owner_approved`) and supersedes only the `lib/progress.js` pin. It authorizes no deployment, migration, Stripe change, billing activation, content publication or campaign.

## Local acceptance commands

```bash
npm run build
(cd portal && npx vitest run test/systemsLabEntitlements.test.js test/entitlementsLoader.test.js test/systemsLabAccess.pglite.test.js test/systemsLabAssets.test.js)
node --test test/systems-lab/delivery-boundary.test.mjs test/systems-lab/entitlement-security.test.mjs test/systems-lab/sl001-superseding-record.test.mjs
```

The authenticated delivery boundary, packaging, and entitlement tests are locally implemented. Hosted Supabase function behavior, deployed asset URLs, authenticated desktop/mobile browser acceptance, Safari/iOS devices, and old deployment/cache purge remain unverified.

## Release order

1. Reconcile v197/v198 history; do not reapply.
2. Complete the AO-OPS-004 v199 recovery/release decision independently.
3. Obtain recovery evidence and owner approval for the migration window.
4. Apply/read back v200 only after the preceding gates.
5. Build/deploy `systems-lab-assets`; deploy the static loader site.
6. Verify direct URL denial, authenticated delivery, relative imports, cache isolation, account switching, sign-out, expiration, paid-through cancellation, explicit grants, and administrator preview.
7. Review and merge #481 and then the stacked #482 candidate if all required checks pass.
8. Review #483 independently; merge it separately when its checks and acceptance evidence are complete.
9. Activate MEM-038–043 only after owner approval, suppression checks, and verified production lifecycle wiring. No campaigns are activated by this packet.
