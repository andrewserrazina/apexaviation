# MOB03B · Controlled validation and rollback

## Production deployment sequence and dependencies

**Hold public release.** No deployment actions below are authorized by the remediation request. Obtain separate authorization for database, Cloudflare, merge, build and submission operations.

1. **Contain web exposure first.** The December 14 public probes confirmed candidate and draft files are directly reachable. With owner authorization, the Pages operator should verify the production project, branch, root and build logs. From repository root use `node scripts/systems-lab/package-site.mjs --src site --out dist` with output `dist` as documented in the [runbook](../systems-lab-v0.2/DEPLOYMENT_RUNBOOK_PR362.md). Rebuild the approved main revision through the production channel. Purge affected cached responses if needed. Require 200 for the hub and Pitot, a filtered production registry, 302 to the hub for the engine route, and 404 for engine JS, lesson, manifest, callouts and Pitot Diagnose JSON. Stop if any candidate content remains accessible.
2. **Stage the schema and both clients.** Rehearse the tracked v186 file on an authorized isolated copy. Verify v168, own-profile policies, existing data, column constraints and unique retry IDs. Check permission for conditional updates with returned rows. Complete the integrated checklist below using isolated test accounts before a production rollout. A paid TestFlight build or upload needs its own approval.
3. **Database owner gate.** Recheck the live migration ledger and schema immediately before the window. Confirm history through v185, no version/timestamp collision or conflicting DDL, a recovery point, and no unrelated pending migrations in the deployment set. Coordinate any automatic integration on merge. With explicit authorization apply only `20261214191000_v186_systems_lab_guided_progress.sql` through the tracked migration process. Never apply the historical v172 draft or run the portal mirror separately. Verify the ledger, four columns, constraints, partial index, guided-only trigger and unchanged member policies before enabling clients.
4. **Client release.** With approval, merge the validated revision and publish the web client through the verified packaging path. Recheck the URL matrix, versioned scripts and authenticated resume on approved accounts. Confirm old browser sessions cannot revoke completion. Stop on account crossover, failed sync or unintended exposure. Only then proceed with separately authorized native distribution. No educational promotion.
5. **Observe and roll back.** Monitor sync errors, duplicate attempts and WebView failures. Pause distribution on regressions. Keep the packaging filter and additive schema in place when rolling clients back. Never roll back to an artifact exposing unreleased content. Any schema reversal needs separate recovery review.

## Reproduce before requesting a build

Use the reviewed commit, Node 22 and npm 10.9.4. npm 11.19.1 on the local machine incorrectly resolved the existing vendored decoder symlink. npm 10 resolved it correctly. From mobile-expo run the following.

```sh
npm ci
npm run lab:verify
node --test systems-lab/release.test.mjs
npm run typecheck
npm run lint
npm test -- --runInBand
npx expo-doctor
npx expo export --platform ios --max-workers 2
node systems-lab/verify-export.mjs
```

Run the browser harness with Python Playwright and Chromium installed. From the repository root, run the web tests and follow the isolated PGlite instructions in test/systems-lab/db/v172.pglite.mjs. Never point those checks at production. The mobile workflow verifies pinned assets and actual exports. Regeneration with npm run lab:generate requires a reviewed release change.

After independent approval and separate spending authorization, the release owner can use the existing EAS production profile from mobile-expo with `eas build --platform ios --profile production`. Confirm bundle ID com.apexaviationtx.advantage, distribution signing, server target, version/build number, entitlements and reviewed commit first. The preview profile is internal distribution and does not produce a TestFlight upload. Do not use auto-submit. With separate upload authorization, use `eas submit --platform ios --id APPROVED_BUILD_ID` for the specific reviewed build, then assign only the authorized internal TestFlight group. No public release.

## Device acceptance record

Record commit, asset hash, build ID, iOS version, device, tester and date. Use two authorized test accounts and an isolated backend. Retain screenshots and Instruments traces without credentials.

- [ ] Signed-out and recovery links cannot enter the player. Signed-in Library shows the released card, completion and correct back navigation. Prototype, candidate engine, Diagnose and review-query links never reveal content.
- [ ] On a smaller iPhone and a notched device, check safe areas, large Dynamic Type, VoiceOver order/labels, contrast, Reduce Motion, scrolling, zoom, sliders, part picker and quiz feedback. Verify no unexpected browser handoff.
- [ ] Cold launch the packaged lab with connectivity disabled after sign-in. Confirm the model or its text alternative, instruments and lessons load without a lab download. Check retry after WebView process termination.
- [ ] Begin Learn on web, resume the expected step in native, advance, wait for sync and resume on web. Complete, revisit earlier steps and verify completion remains. Verify changed content version restarts position but retains completion.
- [ ] Submit Check, disconnect before acknowledgment, retry and verify exactly one UUID-backed attempt. Verify native sees the web pass and the web sees the native pass. Check no ACS evidence or readiness changes.
- [ ] Exercise offline edits, kill/reopen, reconnect, conflicting newer web changes and an expired session. Confirm accurate warnings and recovery. Switch A → B → A with pending work. B must never see or upload A's data.
- [ ] Switch tabs and background during a climb and while the aircraft is moving. Check frame activity falls to idle, no audio, foreground preserves state, and touch remains responsive. Use Instruments over 20 open/close cycles to verify WebView/GPU allocations settle without sustained growth.
- [ ] Confirm first-party opened, started/resumed, lesson completion and quiz completion events are not doubled on retries or foregrounding. Verify no tokens, personal text or answers in analytics.

- [ ] In one browser seed unowned v1 progress. Test anonymous → A → B → A, offline and online. Change users during load and while a save is pending. Verify no carryover or late upload and unchanged legacy data.
- [ ] Hold an older browser tab open while native completes. Resume from a second browser, then save from the stale tab. Verify completion remains true. Test both clock directions, changed content version and a clean completed native cache with an incomplete remote row. Confirm repair preserves the remote step and version.
- [ ] Confirm a non-lab lesson still allows normal completion changes, and exposure markers and readiness remain unaffected.

Any account crossover, draft exposure, missing package, wrong resume, duplicate attempt, uncontrolled rendering or reproducible crash is a stop condition. Reproduce, document and retest before distribution.

## Rollback

Before merge, leave the PR in draft or close it. For controlled testing, stop distribution, expire the affected build and direct testers to a previously approved build. Preserve unsynced test-device work where possible. If merged, obtain owner authorization for a revert PR restoring the prior mobile implementation and CI, rerun all gates and distribute a replacement only after approval. Leave v168/v186 and existing student rows intact. No database rollback, Cloudflare edit or content promotion is part of native rollback.
