# Systems Lab 002 — technical review report (engine source verification)

Date: 2026-11-30 · Package: `o360-engine` 0.1.1 · APOS `systems/o360-four-stroke` @ 00b7d69
Status: **CANDIDATE: not instructor-approved.** This report prepares the instructor technical review; it is not
the review itself and approves nothing.

## 1. Sources used (validation only, not redistributed)

| Document | Copy | Notes |
|---|---|---|
| Lycoming Operator's Manual **60297-12**, O-360/HO-360/IO-360/AIO-360/HIO-360/TIO-360 | Official lycoming.com PDF (19.4 MB), 8th Edition, revised June 2007; Sections 1–2 pages revised March 2009 | Downloaded with owner approval 2026-11-30. Kept outside the repo. |
| FAA **TCDS E-286 Revision 20** (August 10, 2009) | Copy attached to an NTSB docket | Read in full for -A4M rows. |
| FAA **TCDS E-286 Revision 21** | **Not obtained** | FAA DRS serves documents only to its browser app (API returns 403 to other clients); a third-party mirror no longer resolves. See §5. |

## 2. Verification results

| Claim in the lab | Source and wording | Result |
|---|---|---|
| Crankshaft rotates **clockwise viewed from the rear** | 60297-12 §1 General, p.1-1: "The direction of rotation of the crankshaft, viewed from the rear, is clockwise." §2 O-360-A, -C, -F Series: "Propeller driven rotation (viewed from rear): Clockwise" | **Verified** |
| **Firing order 1-3-2-4** | 60297-12 §2 p.2-1, O-360-A, -C, -F Series: "Firing order 1-3-2-4" | **Verified** |
| Cylinders numbered **1–4 front to rear, odd on the right** | 60297-12 p.1-1: front = power take-off end; left/right "with the observer facing the rear of the engine"; "cylinders are numbered from front to rear, odd numbers on the right" | **Verified** |
| **-A4M is covered** by those specifications | 60297-12 Table 1 lists -A4M (MA-4-5 carburetor); §2 table heading "O-360-A, -C, -F Series", FAA TC 286, 180 hp, 8.5:1 | **Verified** |
| Spark 25° BTC; bore 5.125 in; stroke 4.375 in; 361 cu in; 8.5:1; 180 hp at 2,700 rpm | 60297-12 §2 p.2-1 **and** TCDS Rev 20 — the two agree | **Verified (two sources)** |
| Dry weight 261 lb; -A4M = -A4A except Slick 4051/4050 magnetos | TCDS Rev 20 Note 5 | Verified against Rev 20 only |
| Ignition "Slick 4051; 4050 or 4051" | TCDS Rev 20 Note 9 | Verified against Rev 20; see discrepancy D1 |

## 3. Model and geometry checks (code against the verified facts)

Scene axes: +x = front (propeller flange), +y = up, +z = right when facing forward from behind the engine.

1. **Rotation sense.** Crankpin position for a right-bank cylinder is (0, −r·sin a, r·cos a). From TDC it moves
   +z → −y, a positive rotation about +x, which appears **clockwise to an observer behind the engine looking
   forward**. Left-bank cylinders move −z → +y, the same rotation. ✓
2. **Numbering and placement.** Cylinder x positions 4.125, 1.375, −1.375, −4.125 in (×scale) for 1, 2, 3, 4,
   so front-to-rear order is 1-2-3-4; 1 and 3 on +z (right), 2 and 4 on −z (left); right bank forward. ✓
3. **Firing order.** Firing TDCs at crank 360°, 540°, 720°, 900° (≡180°) for cylinders 1, 3, 2, 4, i.e. 180°
   apart. ✓ (APOS test `test_operators_manual_facts_are_confirmed`; browser parity at 147 crank angles.)
4. **Crank throws.** Throws of 1 and 4 coincide, as do 2 and 3; opposed pairs 1/2 and 3/4 reach TDC together,
   which is consistent with a 1-3-2-4 opposed four. ✓ (Derived, not stated in the manual: instructor to confirm.)
5. **Spark** at local 335° (25° before firing TDC). ✓

## 4. Discrepancies and items for the instructor

- **D1 — magneto rows in the manual.** 60297-12 Table 1 lists -A4M twice: Slick 4371/4370 and Slick 4051/4050.
  TCDS Rev 20 Note 9 gives "Slick 4051; 4050 or 4051". The TCDS governs. Magneto part numbers appear only on
  the Sources tab, not in the lesson or quiz. Recommendation: keep TCDS wording; confirm against Rev 21.
- **Educational approximations (need instructor acceptance, not verification):** representative valve timing
  (not O-360 cam data), 3.6 rod-to-crank ratio, smooth valve-lift curve, glow for combustion, fixed slow speed,
  schematic exterior. All are labelled on the Sources tab.
- **Handbook page references** in the lesson (PHAK ch. 7, AMT Powerplant ch. 1) are chapter-level; page numbers
  still to be confirmed by the instructor.
- **Exterior** is primitives, labelled representative; not checked against an illustrated parts catalog.

## 5. Revision 21 comparison — open

Cannot be completed until the Rev 21 PDF is available. **Owner action:** open FAA DRS, search "E-286", download
the current Type Certificate Data Sheet PDF, and save it to the scratchpad (path in the PR) or any local path;
then the comparison of every -A4M row (Notes 5, 9, 12; specifications pages) will be run and recorded here.
Release gate `tcds_latest_compared` stays **false** until then.

## 6. Release gates (APOS `system.toml [release_gates]`)

| Gate | State |
|---|---|
| operators_manual_verified | **true** (this report) |
| tcds_latest_compared | false — §5 |
| instructor_technical_review | false |

The manifest carries `open_gates`; the lab's Sources tab lists them as "Still to be verified"; the APOS test
`test_candidate_until_every_release_gate_passes` fails as soon as every gate is true, so approval needs a
deliberate, reviewed change to the status, the label and that test together.

## 7. Instructor review checklist (sign-off)

- [ ] Verified facts in §2 accepted.
- [ ] Geometry checks in §3 accepted (especially item 4, derived).
- [ ] D1 resolved (after Rev 21 comparison).
- [ ] Each approximation in §4 accepted as taught.
- [ ] Guided lesson (8 steps) and knowledge check (7 questions) reviewed for accuracy and wording.
- [ ] Handbook page references filled in.
- [ ] Signed: name, certificate, date → set `instructor_technical_review = true`, review status in APOS.

Carburetor (MA-4-5) work stays on hold until this checklist is complete.
