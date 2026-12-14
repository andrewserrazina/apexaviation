# MOB03B · Pitot-Static native release review

**R2 remediation complete. NO-GO for production. Controlled device testing requires the isolated schema, a verified package and separate build authorization.** The accepted MOB03A device validation covers feasibility. The integrated release still needs an approved build and new device evidence.

## Starting point and deployment reconciliation

Fetched main on 2026-12-14 at `b19fbca38f5e69da6c682d16e6cc1efa10892700` into a dedicated worktree. Reviewed [#367](https://github.com/andrewserrazina/apexaviation/pull/367), its original feasibility implementation, R1 asset/origin corrections and R3 route registration. The old prototype depended on a dev route, mock session and hand-copied sibling files. Its comparison script found drift in app.js, systems-lab.css, lesson.js, progress.js and viewer3d.js. The released lesson, physics, model and package manifest matched. The Expo 57 reference was read from Expo's versioned docs source on GitHub because the docs website was blocked.

### December 14 remediation

Reconciled the reviewed commit `d51ae49df5b2596f731ae81ef8cdf8431069cd89` with main `5032a6182869664be8ed569b6639d92244a582ca`. Implementation commit `a7d121f2fbd95df3cf60bceb604a38c42aefc869`.

- **P1-01.** Authenticated browser progress uses per-profile v2 keys. Local and review pages use a separate anonymous namespace. The v1 store is ignored and left intact. Guide handles capture the original owner and check the session around asynchronous operations. Account replacement hides and reloads the open document. Offline changes retry on reconnect or next load.
- **P1-02.** Both clients use the server timestamp as an exact revision token. A device can move the cursor only against its observed revision. On conflict, a newer server cursor wins and a missing completion can be repaired independently. [v186](../../supabase/migrations/20261214191000_v186_systems_lab_guided_progress.sql) sets server timestamps, retains completion on updates and legacy upserts, and rejects obsolete semantic-version cursor replacements for the two guided keys. No other lesson or exposure marker matches the trigger. The invariant concerns updates and upserts. Existing row deletion policies are unchanged.
- **P2-01.** A clean completed native cache repairs a missing remote completion using a completion-only conditional update, preserving the server step and version.

The supplied production audit confirmed v168 installed, v172 absent and history through v185. The four missing columns and attempt index are incorporated into the tracked v186 migration, mirrored under portal. No historical migration changed. The isolated fixture starts with the relevant v168–171 tables and policies. It does not recreate unrelated PAY01 infrastructure or inspect a live database.

**Public exposure confirmed.** [Connected checks](https://github.com/andrewserrazina/apexaviation/actions/runs/49370281926/job/151940921893) returned exact repository bytes for the unfiltered registry, O-360 page, lesson and model manifest, and draft Pitot Diagnose JSON. [The earlier probe](https://github.com/andrewserrazina/apexaviation/actions/runs/49369527006/job/151938264297) also matched the engine JavaScript. Direct asset access bypasses discovery gates. Dashboard settings remain unknown. Locally the production packager excludes 11 files and redirects the engine route to the hub. Native continues to exclude both unreleased experiences. See [deployment sequence](DEVICE.md) before any release.

## Architecture and security review

- Library uses the existing authenticated Tabs and a nested Expo Router Stack. The only lab document route is static. The discovery card uses Screen, Card, SectionHeader, Button and the shipped theme. The Library error state keeps the offline entry accessible. Identity changes remount the experience.
- [Release generator](../../mobile-expo/systems-lab/release.mjs) uses the production web allowlist plus explicit identity, approved lesson, package, model and physics SHA-256 pins. It adapts the web controller at build time, removes web auth, unrelated modes, remote loaders and test hooks, and bundles shared modules, CSS and GLB into one signed-app asset. esbuild is a pinned development tool. Changes to controller boundaries require review. CI regenerates in memory and compares bytes. The iOS export verifier checks the actual asset and route, plus excluded strings.
- Package and lesson 0.1.0, registry 0.2.0. [Release metadata](../../mobile-expo/systems-lab/release.json) records content identity. Metro includes one 2,691,124-byte HTML asset with SHA-256 `3cc7085e1cc9fcaa57388f65275d4b14e15b0c393f8a145f714a7a19e5d125a4`. The native cache directory is content-addressed. Expo File MD5 checks accidental corruption. Trust derives from build-time pins, verified export and the signed app.
- Exact local document URL checks apply to navigation and incoming messages. RN WebView 13.16.1 hands non-whitelisted URLs to Linking before the predicate, so all schemes are routed through the exact URL predicate. New windows are ignored. No HTTP origin is needed. The document CSP accepts only the hashed script, local inline styles and embedded data. No remote modules, cookies shared with the app, DOM storage, authentication tokens or service-role credentials are required.
- The [bridge](../../mobile-expo/lib/systemsLab/bridge.ts) accepts ordered, bounded, versioned JSON with exact keys. It rejects unexpected origins, duplicate sequences, extra fields, invalid steps and invalid question arrays. The only outbound scripts are fixed activity toggles and a bounded native resume step plus a boolean. No message supplies executable text. Quiz totals are recomputed from six self-reported correctness flags. These are untrusted self-checks, never ACS evidence, entitlements or grades.
- The native client rechecks the current Supabase session before requests and filters by profile. The web lesson key is `lab-pitot-static/guided`, with zero-based steps 0–7. The exposure key is `lab-pitot-static`. The server revision controls cursor updates and completion sticks. A different content version starts at step zero. Existing rows are updated conditionally on the observed timestamp. A competing first insert or failed conditional write leaves the local change pending. The next sync rereads server state. A legacy client can still move a same-version cursor, but cannot clear completion once v186 is installed.
- A per-profile encrypted LargeSecureStore cache holds the position and pending attempts. Native generates stable UUIDs for quiz retries against the v186 partial unique index. No profile or attempt ID comes from HTML. Reconnect, focus, foreground and manual retry initiate sync. An offline device must retain its app storage until successful sync. Progress is separate from best-effort first-party analytics. Only the hub, open, start/resume, completion and quiz milestones are recorded with the authenticated profile and lab/version/platform context.
- Background and focus changes gate both simulation and viewer animation frames. The document retains state while paused, supports the OS reduced-motion media query and has no audio. Leaving the route unmounts WebView. Page hide stops the loop and disposes the viewer. The native retry action remounts a failed document.

## Requirements traceability

| Assignment | Implementation and evidence |
|---|---|
| 1–3 | Existing feasibility path retired. Registry, source drift, web packaging and migration review above |
| 4 | Library discovery and static lab routes, progress, back controls, safe areas, loading, retry, native screen tests |
| 5 | Pinned offline package from shared web modules, generation checks and physics parity |
| 6 | Exact document, CSP, strict schema, authenticated I/O, bridge and isolation tests |
| 7 | Existing server rows, account-local outbox, timestamp conflicts, version reset and immutable quiz retries |
| 8 | Focus/AppState, document visibility, reduced motion, five browser cycles and device gates |
| 9 | Three release tests, no prototype/deep-link selector, export scan |
| 10 | Existing systems_lab event names, ordered deduplication and screen tests |
| 11 | Results below and [device checklist](DEVICE.md) |
| 12 | [PR #385](https://github.com/andrewserrazina/apexaviation/pull/385), dependencies and [release procedure](DEVICE.md) |

## Validation

| Check | Result |
|---|---|
| npm run typecheck and npm run lint | Passed |
| Full mobile Jest | 848 passed across 76 suites |
| node --test test/systems-lab/*.test.mjs from repo root | 91 passed, including physics and web packaging |
| Isolated test/systems-lab/db/v172.pglite.mjs | 32/32 historical and 42/42 with --v186 in isolated Postgres, including RLS, stale writes, skew and version changes |
| Portal evidence isolation | 7/7, including exact migration mirror and trigger scope |
| npm run lab:verify and node --test systems-lab/release.test.mjs | Deterministic byte comparison and 3/3 release checks passed |
| Expo production iOS export and node systems-lab/verify-export.mjs | 75 files checked, exactly one pinned package, released route and no excluded markers |
| Expo Doctor | 21/21 passed on the connected GitHub runner, including schema and React Native Directory checks. Local network permits 19/21 |
| python systems-lab/smoke.py | Five 375×667 Chromium touch cycles, WebGL, reduced motion, blocked draft hash, pause/resume, guide completion and quiz. After blank-page navigation and GC, JS heap was 1,144,324 to 1,147,556 bytes. This measures browser JS only |

The browser harness serves the exact HTML on loopback and simulates native postMessage. Native screen tests mock WebView. Actual WKWebView file loading, GPU memory and device interoperability require the checklist. The export used local placeholder configuration. No real login, external analytics submission or paid build was performed.

### Embedded document captures

| Aircraft | Explore | Learn | Check |
|---|---|---|---|
| ![PA-28 aircraft](aircraft.png) | ![Explore](explore.png) | ![Resume](learn.png) | ![Check](check.png) |
