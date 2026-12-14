# MOB03B · Pitot-Static native release review

**GO for independent code review. Conditional GO for controlled TestFlight validation after the prerequisites below. NO-GO for public release.** The accepted MOB03A device validation covers feasibility. The integrated release still needs an approved build and new device evidence.

## Starting point and deployment reconciliation

Fetched main on 2026-12-14 at `b19fbca38f5e69da6c682d16e6cc1efa10892700` into a dedicated worktree. Reviewed [#367](https://github.com/andrewserrazina/apexaviation/pull/367), its original feasibility implementation, R1 asset/origin corrections and R3 route registration. The old prototype depended on a dev route, mock session and hand-copied sibling files. Its comparison script found drift in app.js, systems-lab.css, lesson.js, progress.js and viewer3d.js. The released lesson, physics, model and package manifest matched. The Expo 57 reference was read from Expo's versioned docs source on GitHub because the docs website was blocked.

[Web #362](https://github.com/andrewserrazina/apexaviation/pull/362) merged December 12. The [December 11 runbook](../systems-lab-v0.2/DEPLOYMENT_RUNBOOK_PR362.md) recorded the formerly exposed engine prototype, missing production packaging and a database through v171. These observations predate the merge. The repository contains portal SQL v168 and v172, followed by unrelated v173–175. The timestamped Supabase migration directory does not install v172. Neither merging nor a green Pages check proves deployment state.

The production packager locally copied 188 files and excluded 11, including the draft Pitot diagnosis JSON and candidate engine files. The web registry describes Pitot as released, with Explore, Learn and Check released. The instructor review note for Diagnose does not change its draft status. The native package never offers review mode or an engine entry. Production HTTP checks of apexaviationtx.com were blocked at the proxy. No Cloudflare settings, live schema or customer records were inspected or changed. Current public exposure is **unverified**.

## Architecture and security review

- Library uses the existing authenticated Tabs and a nested Expo Router Stack. The only lab document route is static. The discovery card uses Screen, Card, SectionHeader, Button and the shipped theme. The Library error state keeps the offline entry accessible. Identity changes remount the experience.
- [Release generator](../../mobile-expo/systems-lab/release.mjs) uses the production web allowlist plus explicit identity, approved lesson, package, model and physics SHA-256 pins. It adapts the web controller at build time, removes web auth, unrelated modes, remote loaders and test hooks, and bundles shared modules, CSS and GLB into one signed-app asset. esbuild is a pinned development tool. Changes to controller boundaries require review. CI regenerates in memory and compares bytes. The iOS export verifier checks the actual asset and route, plus excluded strings.
- Package and lesson 0.1.0, registry 0.2.0. [Release metadata](../../mobile-expo/systems-lab/release.json) records content identity. Metro includes one 2,691,124-byte HTML asset with SHA-256 `3cc7085e1cc9fcaa57388f65275d4b14e15b0c393f8a145f714a7a19e5d125a4`. The native cache directory is content-addressed. Expo File MD5 checks accidental corruption. Trust derives from build-time pins, verified export and the signed app.
- Exact local document URL checks apply to navigation and incoming messages. RN WebView 13.16.1 hands non-whitelisted URLs to Linking before the predicate, so all schemes are routed through the exact URL predicate. New windows are ignored. No HTTP origin is needed. The document CSP accepts only the hashed script, local inline styles and embedded data. No remote modules, cookies shared with the app, DOM storage, authentication tokens or service-role credentials are required.
- The [bridge](../../mobile-expo/lib/systemsLab/bridge.ts) accepts ordered, bounded, versioned JSON with exact keys. It rejects unexpected origins, duplicate sequences, extra fields, invalid steps and invalid question arrays. The only outbound scripts are fixed activity toggles and a bounded native resume step plus a boolean. No message supplies executable text. Quiz totals are recomputed from six self-reported correctness flags. These are untrusted self-checks, never ACS evidence, entitlements or grades.
- The native client rechecks the current Supabase session before requests and filters by profile. The web lesson key is `lab-pitot-static/guided`, with zero-based steps 0–7. The exposure key is `lab-pitot-static`. The newest timestamp wins and completion sticks. A different content version starts at step zero. Existing rows are updated conditionally on the observed timestamp. A competing first insert or failed conditional write leaves the local change pending. The next sync rereads server state. Client clock skew and concurrent legacy web upserts remain limitations.
- A per-profile encrypted LargeSecureStore cache holds the position and pending attempts. Native generates stable UUIDs for quiz retries against the v172 partial unique index. No profile or attempt ID comes from HTML. Reconnect, focus, foreground and manual retry initiate sync. An offline device must retain its app storage until successful sync. Progress is separate from best-effort first-party analytics. Only the hub, open, start/resume, completion and quiz milestones are recorded with the authenticated profile and lab/version/platform context.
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
| Full mobile Jest | 845 passed across 76 suites |
| node --test test/systems-lab/*.test.mjs from repo root | 84 passed, including physics and web packaging |
| Isolated test/systems-lab/db/v172.pglite.mjs | 32/32 against in-memory Postgres with simulated auth/RLS, no production writes |
| npm run lab:verify and node --test systems-lab/release.test.mjs | Deterministic byte comparison and 3/3 release checks passed |
| Expo production iOS export and node systems-lab/verify-export.mjs | 75 files checked, exactly one pinned package, released route and no excluded markers |
| Expo Doctor | 19/21 passed. Expo config schema and React Native Directory metadata could not complete with current network access. Repeat on connected builder |
| python systems-lab/smoke.py | Five 375×667 Chromium touch cycles, WebGL, reduced motion, blocked draft hash, pause/resume, guide completion and quiz. After blank-page navigation and GC, JS heap was 1,144,324 to 1,147,556 bytes. This measures browser JS only |

The browser harness serves the exact HTML on loopback and simulates native postMessage. Native screen tests mock WebView. Actual WKWebView file loading, GPU memory and device interoperability require the checklist. The export used local placeholder configuration. No real login, external analytics submission or paid build was performed.

### Embedded document captures

| Aircraft | Explore | Learn | Check |
|---|---|---|---|
| ![PA-28 aircraft](aircraft.png) | ![Explore](explore.png) | ![Resume](learn.png) | ![Check](check.png) |
