# MOB03B · Controlled validation and rollback

## Dependency register

| Gate | Owner and evidence needed |
|---|---|
| Code and content | Independent reviewer verifies the exact SHA, release.json pins, device build provenance and no draft/review route. No educational promotion is authorized |
| Database | Database owner confirms applied v168 and v172, profile policies, member read/write privileges, lesson columns and the profile/client attempt unique index in the intended test environment. If absent, pause cross-device validation and seek separate authorization |
| Web | Web owner verifies Pages uses the production packager and output per the #362 runbook. Check hub and Pitot return 200, engine redirects to hub, engine assets and Diagnose JSON return 404. Resolve any unexpected exposure independently |
| Shared-device privacy | Verify web account switching on the same browser. Existing web local fallback uses a lab/lesson key without a profile in site/systems-lab/lib/progress.js. Treat any cross-account carryover as a release blocker. Native caches are profile-scoped |
| Connectivity | Repeat Expo Doctor with access to Expo and React Native Directory. Confirm public client configuration points to an authorized isolated environment with test users and no service-role key |
| Distribution | Release owner approves paid EAS build and Apple upload separately. No submission or automatic distribution during engineering review |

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

Any account crossover, draft exposure, missing package, wrong resume, duplicate attempt, uncontrolled rendering or reproducible crash is a stop condition. Reproduce, document and retest before distribution.

## Rollback

Before merge, leave the PR in draft or close it. For controlled testing, stop distribution, expire the affected build and direct testers to a previously approved build. Preserve unsynced test-device work where possible. If merged, obtain owner authorization for a revert PR restoring the prior mobile implementation and CI, rerun all gates and distribute a replacement only after approval. Leave v168/v172 and existing student rows intact. No database rollback, Cloudflare edit or content promotion is part of native rollback.
