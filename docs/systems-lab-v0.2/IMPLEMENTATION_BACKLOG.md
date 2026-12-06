# Systems Lab v0.2: implementation backlog

Status key: DONE (on branch, tested) · OWNER (needs an owner or instructor decision/action) · OPEN (engineering, not started).

## Delivered on `claude/systems-lab-v0.2` / `systems/v0.2-foundation`

| ID | Item | Status |
|---|---|---|
| B1 | Load analytics on lab pages; 9 lab events in allowlist; dedupe per page view; `profile_id` attached | DONE |
| B2 | Shared shell: sign-in gate, registry, mode gating, animation loop paused when hidden | DONE |
| B3 | Registry `labs.json` (`apex.systems-lab-registry/1`) with lab/mode status and preview-only drafts | DONE |
| B4 | Hub `/systems-lab/` with continue card, lab cards, progress, draft challenges, in-development list | DONE |
| B5 | Explore / Learn / Check / Diagnose in both labs, hash aliases kept | DONE |
| B6 | Guided-lesson resume (local copy; server after v172), sticky completion | DONE |
| B7 | Diagnose engine and schema `apex.systems-lab-diagnose/1`; simulator-checked observations | DONE |
| B8 | Pitot scenarios ps-dx-01…06, engine scenarios o3-dx-01…04 (DRAFT) | DONE (content OWNER) |
| B9 | Engine component panel: function, relationships, source (DRAFT) | DONE (content OWNER) |
| B10 | WebGL text fallback (both labs), GPU disposal, lazy engine3d import | DONE |
| B11 | Phone layout: engine pinned on Learn/Diagnose; landscape fixes; tab bar keeps selection visible | DONE |
| B12 | Migration v172 prepared and PGlite-tested | DONE (apply = OWNER) |
| B13 | Readiness guard extended to v172 | DONE |
| B14 | e2e v0.2 suite (146 checks) | DONE |
| B15 | APOS pitot behaviour matrix (4 modes × 5 conditions) | DONE |
| B16 | APOS O-360 source register + review checklist | DONE (sign-off OWNER) |

## Owner / instructor

| ID | Item | Blocks |
|---|---|---|
| O1 | Instructor review of DRAFT Diagnose content (both labs) and engine component text | Promoting Diagnose to `released` |
| O2 | Apply v172 to production | Server-side resume; saving diagnostic attempts |
| O3 | Supply TCDS E-286 Rev 21; compare with Rev 20 | O-360 lab release |
| O4 | Instructor technical review of O-360 model and Pitot-Static v1.1 | O-360 lab release |
| O5 | ACS element codes: download FAA-S-ACS-6C (automated download refused) and confirm element-level mapping | Element-level ACS tags (task level done) |
| O6 | Physical-device tests (iOS Safari, Android Chrome, one tablet) | Release confidence |
| O7 | Analytics consent policy (site-wide) | — |
| O8 | Approve Lab 003 preproduction start | Lab 003 |

## Open engineering

| ID | Item | Size |
|---|---|---|
| E1 | `/apexfacivon.png` (2.0 MB) was the tab icon of the three lab pages only (not site-wide) | DONE 2026-12-06: lab pages use `/favicon.svg`; see FINAL_INTEGRATION_REVIEW.md §10 |
| E2 | Hub: show local-only lesson progress before v172 is applied | S |
| E3 | Alternate static source in APOS model (only if the reference aircraft is confirmed to have one) | M |
| E4 | WebKit/Safari engine in e2e (Playwright WebKit not installed locally) | S |
| E5 | Recordings (GIF/MP4) of the student journeys for the review package | S |
