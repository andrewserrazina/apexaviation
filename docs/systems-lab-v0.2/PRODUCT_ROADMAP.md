# Systems Lab: product roadmap (Labs 001–012)

No dates are promised. Each lab ships through the same gates: sources verified, APOS model with tests,
website lab on the v0.2 framework, instructor technical review, owner release decision. Labs are free for
signed-in members (owner decision 2026-11-30); no new paid product or pricing is implied.

| Lab | Topic | State | Depends on |
|---|---|---|---|
| 001 | Pitot-static system | Released (Diagnose DRAFT) | Instructor review of Diagnose |
| 002 | Inside the Engine: O-360-A4M four-stroke | Candidate | TCDS Rev 21, instructor review |
| 003 | Carburetion (MA-4-5) | Planned (preproduction plan written) | Owner start approval; MA-4-5 documentation |
| 004 | Ignition and magnetos (dual magnetos, timing, mag check) | Planned | Lab 002 released; magneto references |
| 005 | Aircraft fuel systems (tanks, selector, pumps, vents, indications) | Planned | Reference aircraft fuel system documentation |
| 006 | Electrical system (battery, alternator, bus, ammeter/loadmeter, failures) | Proposed | Reference aircraft documentation |
| 007 | Vacuum system and gyroscopic instruments | Proposed | — |
| 008 | Oil system and engine instruments | Proposed | Lab 002 |
| 009 | Propeller (fixed pitch, then constant speed) | Proposed | Lab 002 |
| 010 | Landing gear and brakes | Proposed | Reference aircraft documentation |
| 011 | Cabin heat, ventilation and CO risk | Proposed | Lab 003 (exhaust shroud) |
| 012 | Integrated systems failures (cross-system Diagnose) | Proposed | 001–008 released |

## Aircraft assumptions

The engine labs model the Lycoming O-360-A4M as an engine, not as installed equipment. **N3939K is conditional:**
no lab may state or imply that an O-360 (or any specific equipment) is installed in N3939K until the owner
confirms it from that aircraft's records. Aircraft-specific content (Labs 005, 006, 010) waits for that
confirmation and the matching POH/AFM.

## Platform work alongside

Physical-device test pass; WebKit in e2e; favicon size; server-side resume after v169; recordings for marketing
only after release approval.
