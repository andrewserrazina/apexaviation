# AO-OPS-003 Workstream C status — 2026-12-26

## State inspected

- PR #413 is **closed** and explicitly superseded by PR #414. Its branch mixed AO-OPS-003 with unrelated MOB03B/MOB03C work.
- PR #414 remains **open and draft** at `56d2aaa9de184c2fe57ae22f5cc68f87cb4d308e`. Its report states that v190-v192 were applied under owner-authorized execution, v193 remains separately gated, and no operational records were created. The PR is not merged, and its AO-OPS-003 files are not on current `main`.
- Current `main` retains the pre-PR UI architecture: `Schedule.jsx` writes a checklist row to `dispatch_releases`; `DispatchCenter.jsx` creates authoritative flight dispatches through `create_flight_dispatch()`. Maintenance holds remain server-enforced by the v181 RPC, and instructor authorization remains server-enforced by the dispatch RPC. No client change authorizes a dispatch or bypasses those controls.
- N3939K is treated as unavailable in both scheduling aircraft pickers regardless of a stale stored `status` value. This is a UI guard only; the database/RPC remains authoritative.

## Migration reservations and conflicts

- AO-OPS-003 v190-v193 remain reserved by PR #414; v193 is separately gated and must not be applied by this change.
- Repository evidence says v196 is claimed/reserved by APEX-ACS-002.
- The current `main` contains the v198 candidate migration, marked **NOT APPLIED**. `docs/mem-012/*` records owner-supplied evidence that production v197 (`20261225012822`) was applied and that v198 objects were absent, but also says this must be independently re-queried before execution. Older repository documents still say v197 is absent, so the documentation set is internally stale/inconsistent. No production ledger was queried or changed here.
- This workstream changes no migration, database structure, production data, deployment, or migration reservation.

## Next milestone / defect

The next safe milestone is an owner-approved, read-only reconciliation of PR #414's tracked v190-v193 artifacts against the live schema and migration ledger, followed by a separately approved DSP-001 acceptance plan. A genuine current defect was fixed first: both scheduling UIs could offer N3939K when its stored status was `available`, contradicting the explicit operational restriction.
