# Systems Lab 004: Ignition and Magnetos — preproduction specification

**Status: PREPRODUCTION ONLY.** This document authorizes no implementation, registry promotion, entitlement change, migration, deployment, publication, purchase, or production change. LAB005 remains **Aircraft Fuel Systems**. LAB003 remains independently frozen in PR #503.

## 1. Product objective and boundaries

Create a premium Apex Advantage Systems Lab for Private Pilot students to understand and diagnose a **representative dual-magneto aircraft ignition system**. The experience must teach concepts, not replace a POH/AFM, checklist, qualified instructor, or maintenance data.

### Learning outcomes

Students should be able to:

1. Identify the two magneto sources, ignition switch, P-leads, harness paths, plugs, and representative engine interface.
2. Explain why dual ignition provides redundancy and two ignition events per cylinder.
3. Trace one magneto's path to one plug in every cylinder without asserting upper/lower plug assignments for an unnamed aircraft.
4. Explain, at a conceptual level, permanent-magnet generation, primary/secondary circuits, breaker points, condenser, distributor, harness, and plug spark.
5. Distinguish battery-independent magneto generation from the aircraft electrical system.
6. Interpret qualitative normal, one-source-loss, fouled-plug, and abnormal magneto-check states.
7. Explain that a magneto check is aircraft-specific and that POH/AFM limits control.
8. Recognize a potential hot-magneto/P-lead hazard without teaching a hand-propping or maintenance test procedure.
9. Separate conceptual diagnosis from pilot action, checklist use, and maintenance.
10. Use the lab's qualitative model without mistaking labels, timing, or values for operational specifications.

## 2. Source and claim register

### 2.1 Source records

| ID | Source | Revision/date | Pages/sections | URL | Supported use | Limits/rights |
|---|---|---|---|---|---|---|
| S1 | FAA-H-8083-25C, *Pilot's Handbook of Aeronautical Knowledge* | Current public handbook; ignition material in Chapter 7, printed pp. 7-15–7-16 as recorded in existing Systems Lab source records | Ignition system and magneto-check discussion | https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/phak | General pilot-level concepts: magnetos, plugs, leads, switch positions, dual ignition, qualitative magneto-check interpretation | FAA general guidance; recheck exact edition/pages before student release; no aircraft-specific limits. |
| S2 | FAA-H-8083-3C, *Airplane Flying Handbook* | Current public handbook record; existing Systems Lab references | Before-takeoff/checklist context | https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/airplane_handbook | Checklist and POH/AFM deference | Does not authorize generic RPM limits or procedures. |
| S3 | FAA-S-ACS-6C, *Private Pilot—Airplane ACS* | November 2023; effective 2024-05-31 in existing records | Printed p. 7, Task G; printed p. 53, Task C/power-loss context | https://www.faa.gov/training_testing/testing/acs/private_airplane_acs_6.pdf | Task-level mapping for systems, abnormalities, risk detection/management, and power loss | Does not mean the lab satisfies practical flight skills, checklist completion, or emergency proficiency. |
| S4 | FAA-H-8083-32B, *AMT Handbook—Powerplant* | Edition, exact ignition chapter/pages to be verified before content authoring | Ignition and electrical systems chapter | https://www.faa.gov/sites/faa.gov/files/06_amtp_ch4.pdf | Maintenance-context background only after direct text verification | Maintenance audience; no generic installation, timing, part number, or procedure claims. |
| S5 | Lycoming public operator/installation documentation | Exact engine/configuration and revision to be selected only if a named representative configuration is approved | Ignition, starting, and application sections only after direct retrieval | https://lycoming.com/publications/ | Model-specific configuration/applicability review | Lycoming copyright and model-specific limits apply; cannot generalize to an unnamed aircraft. |
| S6 | Champion/Slick public 4300/6300 maintenance/overhaul manual | L-1363J, corrected 2021-04-20, if selected model is actually applicable | P-lead and maintenance sections only after direct retrieval | https://championaerospace.com/pdfs/techdocs/F1100/L-1363J_corrected%2020210420.pdf | Manufacturer-specific terminology and hazard review | Applies only to covered Slick models; maintenance content is not student procedure. Rights and redistribution limits apply. |
| S7 | Aircraft POH/AFM and approved engine/airframe data | Named aircraft/configuration required | Before-takeoff, start, shutdown, magneto-check and emergency sections | Aircraft-specific source to be supplied before release | Only authority for operating values, limits and procedures | No LAB004 aircraft is selected yet; no value may be invented. |

### 2.2 Claim classes

- **A — directly verified:** may be drafted after the exact source text is reread and page-pinned.
- **B — plausible but not yet directly verified:** candidate only; must not appear as final learner-facing content.
- **C — blocked:** safety-critical or applicability-sensitive gap; omit or retain only as a clearly blocked design placeholder.
- **M — model choice:** qualitative simulation behavior, not a source fact.

Before implementation, every learner-facing sentence, label, answer, debrief, animation, and fault description gets a claim ID, source ID, page/section, applicability note, and review state.

### 2.3 ACS mapping

| ACS element | Printed page | Proposed relevance | Boundary |
|---|---:|---|---|
| `PA.I.G.K1c` | 7 | Powerplant and propeller | Conceptual knowledge only. |
| `PA.I.G.K1f` | 7 | Electrical system relationship | Explain independence conceptually; no electrical-system operating procedure. |
| `PA.I.G.K2` | 7 | Indications and management of abnormalities/failures | Conceptual diagnosis only. |
| `PA.I.G.R1` | 7 | Detection of system malfunctions/failures | Qualitative recognition only. |
| `PA.I.G.R2` | 7 | Management of a system failure | Always defer to POH/AFM, checklist, and instructor. |
| `PA.IX.C.K1` | 53 | Causes of partial/complete power loss for the specific powerplant | Only if the selected configuration and source support the claim. |
| `PA.II.F` | Verify current printed page/element before authoring | Engine starting/check context | Do not claim compliance with the skill element. |

These are educational alignment references, not claims of ACS completion.

## 3. Reusable architecture and asset inventory

Reuse current Systems Lab contracts rather than creating a second framework:

- `premium/systems-lab/lib/lesson.js`: guided Learn and Check contracts.
- `premium/systems-lab/lib/diagnose.js`: Diagnose schema, observation checks and feedback.
- `premium/systems-lab/lib/release.js`: candidate/draft/released gating.
- `premium/systems-lab/lib/shell.js`, `track.js`, `dispose.js`: shell, lifecycle and accessibility patterns.
- `premium/systems-lab/lib/o360-cycle.js`: pure reducer/fixture pattern only; do not inherit O-360 timing or configuration claims.
- `premium/systems-lab/lib/engine3d.js` and `o360-app.js`: visual/camera/material conventions only; LAB002 explicitly does not provide a released ignition animation.
- Existing LAB002 lesson, components, callouts and Diagnose JSON: schema and review metadata patterns only.
- Existing SVG fallback and Three.js vendor path: preserve accessible fallback and no raw public candidate bypass.

### Proposed LAB004 asset inventory

1. Two representative magneto housings, clearly schematic and not manufacturer-specific.
2. Section/cutaway view with rotor, permanent magnets, primary/secondary windings, breaker points, condenser, distributor and drive shaft.
3. Ignition switch and P-lead schematic.
4. Four generic cylinders with two plug paths per cylinder; do not label upper/lower without aircraft data.
5. Harnesses and plugs with distinct visual paths.
6. Flow/event overlays: mechanical rotation, primary interruption, secondary high-voltage event, distributor routing, spark icons.
7. Qualitative engine-state panel: source availability, spark count, qualitative indication (`reference`, `drop`, `rough-drop`, `no-change`, `stops`). No RPM, timing, or limit values.
8. Accessible SVG/HTML fallback with text-equivalent state table.
9. No FAA or manufacturer figures copied into product assets; use original schematic geometry and cite sources in content metadata.

## 4. Deterministic qualitative simulation architecture

Proposed pure module: `lib/ignition-sim.js`. APOS ownership/parity is a future implementation gate; this specification does not claim an APOS model exists.

### State

```text
switch: OFF | R | L | BOTH
engine: running | stopped
rotation: present | absent
magnetos: L/R { output: ok | failed, pLead: intact | open | shorted }
paths: cylinder × source { ok | fouled | leadFault }
```

`1L` means the generic plug path fed by the left magneto, not an upper/lower plug assignment.

### Inputs

`reset`, `switch`, `fault`, `clear`, `start`, `rotateProp`. Unknown actions fail closed. No clock, randomness, DOM, or hidden mutable state.

### Rules

1. OFF grounds both sources; R disables L; L disables R; BOTH disables neither, subject to modeled P-lead faults.
2. A source produces a spark only when its output is healthy, it is not grounded, the engine is rotating, and the path is healthy.
3. Each generic cylinder reports zero, one, or two effective sparks.
4. A running engine with zero effective sparks becomes stopped in the model. Restart is an explicit model input, not an implied pilot procedure.
5. The model reports qualitative indications only. It never decides whether a magneto drop is within limits.
6. A live source with OFF and an open P-lead exposes a `hotMagneto` hazard flag, but no test technique is shown.

### Outputs

- `sources.L/R.live` with a reason.
- Per-cylinder spark count.
- `indication`: `reference`, `drop`, `rough-drop`, `no-change`, or `stops`.
- `roughOnBoth` and `hotMagneto` flags.
- Text-safe state table for screen readers and fallback mode.

### Fixtures

- Normal dual ignition.
- Left source failed.
- Right source failed.
- One generic plug path fouled.
- Open P-lead/hot-magneto hazard — blocked until independently sourced.
- Shorted P-lead — blocked until source applicability is established.
- Lead fault indistinguishable from fouling at the pilot-observation level.

### Invariants

Pure reducer; reset idempotent; replay deep-equal; mirrored source faults mirror outputs; a fault never increases spark count; no output contains operational RPM, temperature, timing, or limit numbers.

### Simplifications and applicability

Four generic cylinders; no firing order, crank angle, timing, impulse coupling, shower-of-sparks, starter dynamics, battery/alternator behavior, combustion thermodynamics, magneto part number, harness routing, or maintenance interval. Every simplification is visible in the content and CFI packet.

## 5. Four-mode content plan

### Explore

Default to a complete dual-ignition schematic. Controls:

- View: exterior, cutaway, synchronized system.
- Ignition switch: OFF, R, L, BOTH.
- Fault toggles marked **Teaching fault**.
- Reset and replay.
- Component selection and callouts.

The cutaway must show mechanical rotation and separate electrical events. Mechanical animation and electrical event overlays must be synchronized but visually distinct. Clicking a component shows source, function, limitation and whether the detail is generic, model-derived, or unresolved.

### Learn — 10 guided objectives

1. Purpose of aircraft ignition.
2. Magneto construction and representative component roles.
3. Permanent-magnet induction at a conceptual level.
4. Primary/secondary circuit distinction.
5. Breaker points, condenser, distributor, harness and plug path.
6. Dual ignition: redundancy and two plugs per cylinder.
7. P-leads and switch grounding, only after source verification.
8. Starting considerations: present model differences without prescribing a procedure.
9. Magneto checks: qualitative interpretation and POH/AFM limits.
10. Malfunctions, hot-magneto safety and the distinction between diagnosis and maintenance.

### Check — 14-question proposal

Proposed questions, subject to claim verification and CFI review:

1. Why do typical certificated piston aircraft use dual ignition?
2. What does one magneto feed in each cylinder?
3. Why can magnetos continue generating spark if the battery is unavailable?
4. What does BOTH select conceptually?
5. What does selecting one source during a check test?
6. Why is a small smooth drop not interpreted by a universal number?
7. What does no drop suggest qualitatively?
8. What does a rough or excessive result suggest without naming a unique cause?
9. How can a fouled plug be masked on BOTH?
10. What information must come from the POH/AFM before interpreting a check?
11. What is the conceptual role of a P-lead?
12. Why is an OFF switch not a substitute for propeller safety practices? **Blocked until sourced.**
13. What is a safe conceptual response to an abnormal result? Defer to checklist/instructor; no maintenance technique.
14. What remains unknown in a representative model? Aircraft-specific wiring, limits, timing and procedures.

Each question requires one source, exact page/section, explanation, ACS mapping, and a “does not teach” limitation. Q12 remains excluded until the hot-magneto source is verified.

### Diagnose — 7 proposed scenarios

1. Normal dual ignition check: qualitative `drop`, within-limit decision deferred to POH/AFM.
2. One source lost: remaining source may keep the engine running; no-go/land guidance must be aircraft-specific.
3. Plug fouling possibility: path evidence does not prove the exact cause.
4. Abnormal check comparison: no-change and rough-drop are both abnormal teaching states.
5. P-lead/hot-magneto hazard: blocked until source verification; never show hand-propping or maintenance test steps.
6. Broken/shorted plug-lead path: same pilot-level indication as other path faults; maintenance diagnosis excluded.
7. Improperly timed firing: described only if directly sourced; no pilot adjustment instruction.

Every simulated observation needs a machine assertion; every debrief must separate model observation, source-supported concept and aircraft-specific action.

## 6. Visual storyboards

### SB1 — Complete dual-ignition system

1. Four generic cylinders with two plug icons each.
2. Left and right magnetos illuminate separate paths.
3. Switch transitions OFF → R → L → BOTH; grounded paths are dashed and labeled.
4. Battery icon dims while magneto paths remain conceptually independent.
5. State table and accessible narration mirror every visual state.

### SB2 — Magneto cutaway

1. Exterior representative housing with “schematic, not a manufacturer model” label.
2. Cutaway reveals permanent-magnet rotor and drive shaft.
3. Primary/secondary windings and breaker/condenser are called out.
4. Distributor routes a distinct event to each plug path.
5. Mechanical rotation is gold/white; electrical event is navy/gold pulse; no timing/RPM values.

### SB3 — Engine/ignition synchronization

1. Engine crank/rotation indicator drives a generic event marker.
2. Two magneto event lanes remain synchronized to the same rotation state.
3. Distributor routing highlights one plug per source per cylinder.
4. A fault isolates one path and the state panel reports qualitative effects.
5. Accessible fallback provides the same event sequence in text/table form.

## 7. Acceptance and regression plan

### Automated

- Pure simulation fixtures, invariants, reset/replay determinism.
- Learn action/model agreement.
- Check IDs, keyed answers, explanations, sources and ACS mappings.
- Diagnose schema, one best answer, simulated observation checks, limitations.
- Candidate status and production exclusion.
- No LAB004 file in released `labs.json`, production registry, premium bundle, `site/`, routes or entitlements before release.
- LAB001/LAB002 bytes, approval records and progress contracts unchanged.

### Browser/device

Desktop, iPhone-size, Android-size, keyboard-only, reduced-motion, grayscale, no-WebGL fallback, visible focus, no horizontal scroll, component selection, all modes, reset/replay, no console errors, signed-out denial and entitled-member preview access. Physical iPhone Safari and Android Chrome are separate gates from emulator/browser automation.

### CFI checklist

- [ ] Every learner-facing claim has a verified source/page or explicit model label.
- [ ] P-lead grounding/hot-magneto claim independently verified or removed.
- [ ] No invented timing, RPM drop, limit, part number, geometry or maintenance interval.
- [ ] POH/AFM is the authority for check procedure and limits.
- [ ] Conceptual diagnosis is clearly distinct from maintenance and emergency instruction.
- [ ] ACS mappings are task/knowledge/risk context only; no practical-skill credit claimed.
- [ ] Visuals are recognizable but explicitly representative.
- [ ] Accessible fallback and grayscale meaning are equivalent.
- [ ] Qualified CFI/CFII name, certificate, date, scope and reviewed hash are recorded.

## 8. Production isolation and release boundaries

- Keep LAB004 in `planned` until implementation, source verification, CFI review, owner visual acceptance and release checks are complete.
- Do not add LAB004 to `labs[]`, `progress.js`, entitlements, migrations, public routes, packager allowlists or production bundles during preproduction.
- Keep candidate assets out of production artifacts and authenticated asset bundles until approved.
- Do not modify LAB003 or released LAB001/LAB002.
- Preserve LAB005’s number and title exactly.

## 9. Estimated implementation scope

Approximate, not a schedule or cost quote:

- Source closure and claim register: 1 focused review workstream.
- Pure model and parity fixtures: 150–250 lines plus tests.
- Page, schematic, app wiring and responsive UI: 700–1,000 lines.
- Content: 10 lesson steps, 12–14 final questions, 5–7 scenarios; largest review surface.
- Browser, accessibility and packaging tests: comparable to LAB002/LAB003.
- CFI/device/release preparation: separate acceptance workstream.

## 10. Provider and evidence record

- Claude Code execution: `claude-sonnet-5-6`, 57 turns, reported cost `$1.3234205`, documentation-only worktree, specification file created. Several environment commands were permission-denied; no implementation or production action occurred.
- OpenRouter: no actual model execution was available/verified in this run; no OpenRouter result is claimed.
- Local inspection: registry, LAB002 architecture patterns, current LAB003 isolation and official-source records were read-only except this document.

## 11. Decision

**PREPRODUCTION ONLY — NO-GO for implementation, release, registry promotion, entitlement mutation, migration, deployment, publication, or spend.** Owner approval is required before implementation begins. Approving this document would approve only the specification direction and scope, not the code or release.
