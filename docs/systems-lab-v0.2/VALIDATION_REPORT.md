# Systems Lab v0.2: validation report

**Superseded for release purposes by FINAL_INTEGRATION_REVIEW.md §4 and §12 (2026-12-06):** the portal failures
below are a CRLF-checkout artefact (all pass on LF checkouts) and the lab pages no longer load the 2 MB icon.

Date 2026-12-05. **Device coverage is emulated only:** Chromium 1255 with Playwright device emulation on
Windows. No physical phone or tablet, and no Safari/WebKit engine, was used. Results do not substitute for the
physical-device pass (backlog O6).

## Results

| Suite | Before (base) | After (branch) | Command |
|---|---|---|---|
| Website lab unit tests | 45/45 | **66/66** | `node --test "test/systems-lab/*.test.mjs"` |
| e2e Pitot-Static | 67/67 | **67/67** | `test/systems-lab/e2e/lab.e2e.mjs` |
| e2e Inside the Engine | 54/54 | **54/54** | `test/systems-lab/e2e/o360.e2e.mjs` |
| e2e v0.2 (new) | — | **146/146** | `test/systems-lab/e2e/v02.e2e.mjs` |
| Migration v172 (PGlite, local) | — | **23/23** | `test/systems-lab/db/v172.pglite.mjs` |
| Portal vitest | 1373 pass / 5 fail | 1374 pass / 5 fail | `npx vitest run` in `portal/` |
| APOS unittest | 455/455 | **459/459** (622 s) | `python -I -B -X utf8 -m unittest discover -s tests -t tests` |
| APOS pitot matrix (new) | — | **29/29 pitot tests incl. matrix** | `-p "test_pitot_static*.py"` |

The 5 portal failures are identical on base e01a337 (abandonedCheckoutRecovery, prepPackConversionSprint,
readinessFunnelInstrumentationRepair, stripeWebhookRetry ×2, plus two files failing to load:
dpeProviderErrorHandling, globalSendCapAndRecoverySafety). None touch Systems Lab.

One pitot e2e check ("tap on the 3-D model selects a part", Android emulation) failed once in five runs; the cause
was measuring during smooth scrolling. Scroll measurements now use instant scrolling; no failures since.

## What the v0.2 e2e covers

Hub on 7 emulated viewports (desktop 1440×900, iPhone SE 375×667, iPhone 15 393×852, Android 360×740, tablet
820×1180, phone landscape 844×390, 200% zoom 720×450): both labs listed on preview, no overflow, tap targets
≥ 36 px, no console errors. Production-host gating (non-preview hostname, stubbed signed-in client): only the
released lab linked, engine listed as in review, drafts hidden, `#diagnose` falls back. Row shapes: knowledge
check unchanged (v168), view marker, lesson upsert with step and version, scenario attempt with item id and UUID.
Analytics: events sent with `profile_id`, mode re-entry not resent, lesson_resumed after reload. Diagnose scoring
and feedback; keyboard answering; resume at step 4 after reload; sticky completion. Engine scenario drives the
model (crank 370, cylinder 3 compressing); engine pinned above the question in portrait. WebGL disabled: text
mode in both labs, transport still drives the stroke panel. Reduced motion: no autoplay. No stray null text.
Selected tab fully visible in the phone tab bar.

## Performance (emulated desktop, local server, cold cache)

| Page | Ready | Same-origin transfer | Requests | Largest |
|---|---|---|---|---|
| Hub | 451 ms | 2254 KB | 16 | favicon 1993 KB |
| Pitot-Static | 1027 ms | 4631 KB | 29 | favicon 1993 KB; aircraft GLB 1456 KB; three.js 676 KB |
| Inside the Engine | 1426 ms | 3020 KB | 26 | favicon 1993 KB; three.js 676 KB |

JS heap after 4 pitot ↔ engine round trips: 5.1, 5.0, 5.2, 4.8 MB (no growth). The portal page loads no
three.js or lab package. The favicon is the largest asset on every page (backlog E1).

## Accessibility checks performed

Keyboard tab navigation (Home/End/arrows) and keyboard answering; visible focus; tap targets; 200% zoom
without horizontal scrolling; reduced motion; text alternative without WebGL; `aria-valuenow` on lesson
progress. Not performed: screen-reader pass with VoiceOver/TalkBack (needs physical devices).

## Screenshots

`docs/systems-lab-v0.2/screenshots/` (15 images from the runs above). No video recordings were made.
