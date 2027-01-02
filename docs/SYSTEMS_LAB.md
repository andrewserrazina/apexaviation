# Systems Lab (v0.1): Pitot-Static

> **v0.2 (branch `claude/systems-lab-v0.2`, not merged):** the portal link now opens the hub at `/systems-lab/`,
> and both labs share the framework in `site/systems-lab/lib/`. Current architecture, status and review items:
> `docs/systems-lab-v0.2/` (start with FINAL_REVIEW_PACKAGE.md). Sections below describe v0.1.

> **Future mechanical labs (LAB005 onward):** production follows
> [systems-lab/PRODUCTION_STANDARD.md](systems-lab/PRODUCTION_STANDARD.md), with Blender required from
> specification through acceptance.

An interactive PA-28-140 pitot-static lab for Apex Advantage members. The page is
`premium/systems-lab/pitot-static.html`, served at `/systems-lab/pitot-static`. It is linked from the
**Learn** section of `site/portal.html`.

## Where it lives, and why

Apex Advantage students use the vanilla-JS student portal (`site/portal.html` on apexaviationtx.com).
The React app in `portal/` is the staff/CRM portal, and it redirects Advantage students away
(`PortalSelector.jsx`). The lab therefore lives in `site/`, on the same origin as the student portal:
- the existing Supabase session works without a second login;
- there is no build step: static ES modules, with Three.js r170 vendored;
- every module except `viewer3d.js` and `app.js` is framework-free, so the React portal can import
  the physics, instruments and lesson logic later.

**Access (current owner decision):** Systems Lab is included in Apex Advantage All-Access at exactly
**$19.99/month**. Active, canceling, and payment-grace members may use released labs; free, expired, and
revoked accounts do not receive interactive access. Historical standalone purchases and explicit admin preview
grants remain independent, and saved progress is preserved. The route now uses the server-authoritative
`systems_lab_can_access` gate before interactive/progress requests.

## Delivery boundary (MEM-036)

Premium Systems Lab files are not static assets.

| Location | Contents | Who can fetch it |
|---|---|---|
| `premium/systems-lab/` | lab pages, JS, lesson and scenario JSON, packages, model | not published by the site |
| `site/systems-lab/` | loader pages, `systems-lab.css`, `o360.css`, vendored Three.js | anyone |
| `portal/supabase/functions/systems-lab-assets/` | authenticated delivery of the released files | admins, active All-Access members, explicit grants |

Paths written as `site/systems-lab/...` for lab code or content elsewhere in this document and in
`docs/systems-lab-v0.2/` now live under `premium/systems-lab/`. Approval and release records keep the old paths.

How a request works:
1. The URL (for example `/systems-lab/pitot-static`) returns a public loader page.
2. `site/systems-lab-gate.js` asks the function for the page with the member's access token. A refused member
   sees the All-Access message and nothing else.
3. It registers `site/systems-lab-sw.js` and reloads. The worker fetches every lab file from the function at its
   original URL, so relative imports are unchanged. There is no static fallback.
4. The function verifies the session and `systems_lab` entitlement on every request. It serves only the keys in
   its bundle, which is built from the released entries in `content/labs.json`. Historical grants work with
   `MEMBERSHIP_ALL_ACCESS_ENABLED` off; admins need no membership.

### Activation order (not yet done)

Do these **before** merging to `main`. Merging first replaces the live lab with loader pages that cannot open it.
1. Reconcile the remote migration ledger and checksums. Production metadata already contains the v197/v198 membership objects; do not reapply them.
2. Reconcile AO-OPS-004's independently reserved v199 migration and release window. Apply v200 only after the v199 ordering, recovery, and authorization gates are satisfied.
3. Apply migration v200. Without its catalog row and access function the delivery boundary refuses everyone, including admins.
4. Preserve the existing progress/attempt rows. Insert historical grants only after an owner-approved aggregate inventory identifies verified purchased or explicitly granted rights; ordinary free-account use is not proof of a grant.
5. Run `npm run build:systems-lab-assets`, then deploy `systems-lab-assets`. Redeploy after every content change.
6. Confirm `MEMBERSHIP_ALL_ACCESS_ENABLED`. While it is not `true`, only admins and explicit grants get in.
7. Merge, then check signed out, free, member, canceled/paid-through, expired, explicit-grant, and admin accounts on production.

### SL-001 release record: progress.js revision approved

MEM-036 changed one comment line in `lib/progress.js`, which SL-001 pins by SHA-256. `SL001_RELEASE.json`,
`SL001_APPROVAL_RECORD.json` and `SL001_RELEASE_SUPERSEDING_CANDIDATE.json` (still `pending_owner_review`) are kept as
they were. The owner's approval of 2026-12-28 is recorded separately in
`docs/systems-lab-v0.2/SL001_RELEASE_SUPERSEDING_APPROVED.json` (`owner_approved`), which the SL-001 test in
`release-package.test.mjs` reads.

The approval covers only normalized SHA-256
`7c1b9d697b60f219dace778ab989c9a63ea656df629db1d156e33d61e6299e06`. Any further change to the file fails the test
and needs a new owner decision. It authorizes no deployment, migration, Stripe change, billing activation, content
publication or campaign; the activation order above still applies.

### Branch-preview review mode

Review mode needs the full tree, so it works only on a Cloudflare branch build with build command
`npm run build`, output directory `dist` and `SYSTEMS_LAB_REVIEW_BUILD=1` set for the preview environment.
`main` ignores that variable. Anyone with such a preview URL can read the premium files.

### What this does not protect

- The GitHub repository is public, so the sources (and `mobile-expo/systems-lab/pitot.html`, a bundled copy of the
  Pitot lab) can be read there, including in history.
- Earlier Cloudflare Pages deployment URLs, and browser or edge caches, still hold the old public files.
- An authorized member can save what their browser receives.

## Source of truth: APOS

APOS (`andrewserrazina/APOS`) stays the authority for the physics and the aircraft:
- `modules/systems/pitot_static/physics.py` and `controller.py` define the behaviour.
- `modules/systems/pitot_static/web_export.py` writes a versioned web package. It contains:
  - `manifest.json`: the APOS commit, file SHA-256s, model constants, and sourced facts vs
    educational simplifications;
  - `scenarios.json`;
  - `reference-fixtures.json`;
  - the AIR-001 GLB.
- The package is copied to `premium/systems-lab/packages/pitot-static/<version>/`. Versions are
  immutable.
- The reference fixtures go to `test/systems-lab/fixtures/` only; they are never deployed.

No Blender or Python runs in the browser or on a server.

| File | Role |
|---|---|
| `premium/systems-lab/lib/pitot-static-sim.js` | Line-for-line port of the APOS physics and `simulate()`, plus `LiveFlight` for interactive flying |
| `premium/systems-lab/lib/instruments.js` | SVG ASI, altimeter and VSI (same dial maps as APOS) |
| `premium/systems-lab/lib/diagram.js` | System schematic and pressure-difference bars |
| `premium/systems-lab/lib/viewer3d.js` | AIR-001 GLB viewer with part selection (lazy-loaded) |
| `premium/systems-lab/lib/lesson.js` | Guided scenario and knowledge check, rendered from JSON |
| `premium/systems-lab/content/pitot-static-lesson.json` | All lesson text: operating states, guided scenario, quiz. Instructor-reviewed 2026-11-29 (see its `review` field) |
| `premium/systems-lab/app.js` | Page wiring, sign-in check, simulation loop |

## Updating the physics or the aircraft

1. Change APOS, then export a **new** version:
   `python -I -B modules/systems/pitot_static/web_export.py --out <dir> --glb <AIR-001 .glb> --version 0.2.0`
2. Copy `manifest.json`, `scenarios.json` and `model/` to `premium/systems-lab/packages/pitot-static/0.2.0/`.
   Copy `reference-fixtures.json` to `test/systems-lab/fixtures/`.
3. Point `app.js`, the lesson's `package` field and the tests at the new version. Port any physics
   change.
4. Run `node --test "test/systems-lab/*.test.mjs"`. Any browser-vs-APOS difference above the
   thresholds fails the build (CI: `.github/workflows/systems-lab-ci.yml`).

## Tests

- `node --test "test/systems-lab/*.test.mjs"` checks:
  - physics parity against every APOS fixture case;
  - `LiveFlight` against a scripted climb;
  - dial maps;
  - lesson content, including that the guided scenario shows what its text claims;
  - portal wiring.
- `node test/systems-lab/e2e/lab.e2e.mjs <outDir> <playwright-core dir> <chrome.exe>` runs real
  Chrome on desktop, iPhone-size and small-Android viewports. It covers 3-D selection (touch tap),
  keyboard tabs, every operating state through the UI, the guided scenario, the quiz, layout
  overflow, tap-target size, accessible names, console errors and the sign-in redirect.

## Known limitations (v0.1)

- AIR-001 is the **unpromoted v008 candidate**. It is the only build with the pitot mast; the mast's
  size and position are educational.
- The GLB is 1.5 MB uncompressed. On a throttled phone connection the lab is usable in about 1.3 s,
  and the 3-D model arrives in about 7 s. Meshopt/Draco compression belongs in the APOS export.
- Only the four APOS operating states are offered. Openings cannot be toggled individually, because
  other combinations are not in the reference fixtures.
- Progress is not saved, and quiz results are not recorded.
- Access is enforced by the delivery boundary above, not by the in-page sign-in check.

## v0.1 launch checklist

Before merging:
- [x] Lesson content instructor-reviewed (2026-11-29; `review` field in the lesson JSON).
- [x] APOS package `pitot-static/0.1.0` verified:
  - manifest source = APOS `326f253`;
  - `physics.py` and `controller.py` hashes match that commit;
  - the deployed GLB and scenarios match the manifest SHA-256s;
  - the GLB matches the AIR-001 v008 build.
- [x] Browser physics parity against the APOS fixtures (`node --test "test/systems-lab/*.test.mjs"`, 27/27).
- [x] e2e on the Cloudflare preview (desktop, iPhone and Android viewports, sign-in gate).
- [x] Real-account acceptance on the preview: login return, aircraft and pitot mast, four states,
      guided lesson, quiz, portal nav link, sign-out then redirect.
- [ ] One check on a real phone with a real account. The mobile layouts were verified by emulation
      only.

Merge order:
1. APOS #7 (`systems/pitot-static-v1`: pitot-static v1 + v1.1 visuals) into `main`.
2. APOS #8 (web exporter; based on #7) into `main`.
3. apexaviation #349 into `main`. Cloudflare Pages then deploys `site/` to production.

After deploying:
- [ ] `https://apexaviationtx.com/systems-lab/pitot-static` signed out: redirects to `/portal-login?dest=systems-lab-pitot-static`.
- [ ] Signed in: the lab loads, the 3-D aircraft appears, and "Find the pitot mast" works.
- [ ] `portal.html`: the Learn section shows **Systems Lab NEW**.
- [ ] `/systems-lab/packages/pitot-static/0.1.0/manifest.json` returns `cache-control: ... immutable`.
- [ ] `/systems-lab/tests/...` returns 404 (the tests live outside `site/`).

Rollback: revert the #349 merge commit. Nothing else depends on the lab, and there are no database changes.
