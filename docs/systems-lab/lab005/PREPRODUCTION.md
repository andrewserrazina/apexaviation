# Systems Lab 005: Aircraft Fuel Systems — preproduction requirements

Status: **REQUIREMENTS ONLY. LAB005 is not started or implemented.** No model, code, lesson content, registry or
entitlement change exists or is authorized by this document. The `planned` entry in `labs.json` is unchanged.

**Blender is required from initial specification through acceptance**, under the
[Systems Lab production standard](../PRODUCTION_STANDARD.md). Gate state is in
[preproduction-gates.json](preproduction-gates.json).

## 1. Scope to be specified

The registry's planned summary: tanks, selector, pumps, vents and fuel indications. The spec must state what is in
and out. No lesson text, quiz items or technical values are written here.

## 2. Open decisions

| # | Decision | Owner of the decision |
|---|---|---|
| 1 | Generic trainer system or a specific reference aircraft | Owner |
| 2 | If specific: which aircraft and documents. N3939K is conditional until confirmed from its records | Owner |
| 3 | Which failures or mismanagement cases Diagnose covers | Instructor |
| 4 | Asset budgets (proposed defaults in the template) | Owner |
| 5 | Any paid manual or licensed asset | Owner |

## 3. Sources to obtain before modelling

Candidates only; none has been read or verified for LAB005.

| Need | Candidate | Status |
|---|---|---|
| Fuel system principles | FAA-H-8083-25C (PHAK), aircraft systems chapter | To read and cite by page |
| Component operation | FAA AMT Airframe / Powerplant handbooks | To identify revision and chapter |
| Reference aircraft layout and limitations | That aircraft's approved POH/AFM | Depends on decision 1 |
| Reference aircraft components | Service and parts manuals | Depends on decision 1; may be paid or restricted |

## 4. Blender requirements

The lab's spec completes a copy of the
[Blender/APOS template](../templates/BLENDER_APOS_PRODUCTION_STANDARD.md). LAB005 must in addition:

- **Parts:** list each tank, line, vent, drain, selector, pump, filter or strainer, and indicator in scope, each
  tagged sourced, educational or representative. Inclusion in this list is not a claim that the reference system
  has that part.
- **Moving parts:** define each one that is in scope (for example selector, pump elements, float or quantity
  sender, indicator needle) with the APOS state that drives it.
- **Flow:** show fuel path and direction from APOS state, including interrupted flow, with a cue other than colour.
  No quantities, pressures or flow rates unless cited.
- **Cutaways:** at least the views needed to see inside a tank, the selector and a pump, as far as the scope
  includes them.
- **Determinism, provenance, web budgets, browser evidence and accessibility fallback:** as in the template,
  with no exceptions assumed.

## 5. Preproduction gates

All of L5-P0 through L5-P6 must pass before implementation starts. Then the production gates G0–G7 apply, tracked
in a copy of [acceptance-checklist.template.json](../templates/acceptance-checklist.template.json). Preproduction
decisions supply the G0 and G1 evidence but do not pass those gates by themselves.

## 6. Out of scope

Implementing LAB005; any change to released labs, LAB003 or LAB004; registry status, entitlements, migrations,
deployment or other production actions.
