# LAB002: Technical reconciliation (carburetor designation, crankshaft geometry)

Prepared 2026-12-11. Owner direction: "Systems Lab — Technical Reconciliation and Offline Validation".

- Nothing approved was changed.
- The package manifest (`packages/o360-engine/0.1.1/manifest.json`) and its approval digests are untouched.
- No instructor acceptance is recorded here.

## Sources retrieved (2026-12-11, UTC)

| Document | Official location | Retrieved file | SHA-256 |
|---|---|---|---|
| Lycoming **Service Instruction 1523G**, "Lycoming Engines' Carburetor Manufacturer Cross-References", March 16, 2016 (supersedes 1523F; engineering aspects FAA-approved), 7 pages | page `lycoming.com/content/service-instruction-no-1523g`, PDF `…/attachments/SI1523G%2520Carburetor%2520Mfg%2520Cross-Reference.pdf` | 258,757 bytes, 18:42 UTC | `ec925b142495ca1da28d6451bcba0d09fcadc08907b07c80fe4244cdc2bde29c` |
| Lycoming **Operator's Manual 60297-12**, 8th Edition (revised June 2007, Section 1 and 2 pages March 2009), O-360/HO-360/IO-360/AIO-360/HIO-360/TIO-360, 152 pages | `lycoming.com/sites/default/files/file/2025-11/60297-12 - O-360, HO-360, IO-360, AIO-360, HIO-360, and TIO-360 Series.pdf` (found via search of lycoming.com) | 19,362,664 bytes, about 18:44 UTC | `06142d8b252d818d7c3f46baf648dbe6a65c1b33df03332d5256d5af7bf12946` |
| Lycoming **Illustrated Parts Catalog PC-306-A4M**, O-360-A4M Series, November 2012, 85 pages (supersedes PC-306-1 for this model) | page `lycoming.com/CONTENT/PARTS-CATALOG-O-360-A4M`, PDF `…/attachments/O-360-A4M%2520Parts%2520Catalog%2520PC-306-A4M.pdf` | 4,637,291 bytes, 18:42 UTC | `3fe0920d3611d726389bae97dd6fe9000bb05d6ec8c646b7507f5ba69ccaea24` |
| FAA **TCDS E-286 Rev 21** (April 30, 2013), third-party copies | see `LAB002_R4_TECHNICAL_VALIDATION_REQUIREMENTS.md` | 73,696 bytes | `7ff02bbc…58ae2`. **Not authenticated against FAA DRS** |

These Lycoming documents are © Avco Corporation. They were read for validation only; they are not committed to the repository or redistributed. Only part numbers and short facts are recorded here.

## 1. Carburetor: A9 discrepancy reconciled

### Findings

| Source | What it says for the O-360-A4M | Reference |
|---|---|---|
| TCDS E-286 Rev 21 | Carburetion: **LVC-5-5BPA**. Footnote: "For alternate carburetors see latest revision of Lycoming Service Instruction 1523" | Note 9, p.12 |
| TCDS E-286 Rev 20 (manifest reading) | MA-4-5 | manifest `spec.carburetor`; the Rev 20 PDF isn't available to re-check |
| Operator's Manual 60297-12 | **MA-4-5** for the -A4M in both rows of Table 1, "Model Application": with Slick 4371/4370 magnetos (p.1-3) and with Slick 4051/4050 (p.1-4, row "-C1E, -C2E, -A4M") | Section 1, Table 1, pp.1-3 and 1-4 |
| Operator's Manual 60297-12 | "Lycoming O-360 and HO-360 series engines are equipped with either a float type or pressure type carburetor." "The Marvel-Schebler MA-4-5 and HA-6 carburetors are of the single barrel float type equipped with a manual mixture control and an idle cut-off." | Section 1, Induction System, p.1-2 |
| SI 1523G | **LVC-5-5BPA is the Lycoming model designation** (column "Lycoming Model Designation (SL L254)"). For the engine family **"O, LO-360-A, -C"** it lists seven LVC-5-5BPA entries. Each has an AVStar (AV) model LVC-5-5BPA and a Marvel-Schebler (MS) model **MA-4-5** with the same setting number | Table 1, p.4 |
| SI 1523G | The same family also lists Lycoming designation **LHC-6-6BPA** (AV LHC-6-6BPA / MS HA-6) | Table 1, p.5 |
| SI 1523G | "AV = AVStar; MS = Marvel-Schebler Carburetors, LLC" | Table 1 footnote, p.7 |

The seven LVC-5-5BPA cross-references for "O, LO-360-A, -C" (SI 1523G Table 1, p.4):

| Lycoming P/N (AV) | AVStar model, setting | Lycoming P/N (MS) | Marvel-Schebler model, setting |
|---|---|---|---|
| 61C26046 | LVC-5-5BPA, AV 10-3878 | 71098 | MA-4-5, 10-3878 |
| 61C26047 | LVC-5-5BPA, AV 10-4164-1 | 71710 | MA-4-5, 10-4164-1 |
| 61C26049 | LVC-5-5BPA, AV 10-5193 | LW-15380 | MA-4-5, 10-5193 |
| 61C26051 | LVC-5-5BPA, AV 10-6102 | 61C23100 | MA-4-5, 10-6102 |
| 61C26052 | LVC-5-5BPA, AV 10-6054 | 61C22551 | MA-4-5, 10-6054 |
| 61C26127 | LVC-5-5BPA, AV 10-5034 | LW-10064 | MA-4-5, 10-5034 |
| 61C26128 | LVC-5-5BPA, AV 10-6108 | 61C23531 | MA-4-5, 10-6108 |

### Conclusion

There is **no conflict** between the sources:
- The TCDS uses Lycoming's own model designation (LVC-5-5BPA).
- The Operator's Manual uses the Marvel-Schebler model (MA-4-5).
- SI 1523G maps one to the other for the O-360-A family, with AVStar LVC-5-5BPA as the other current manufacturer equivalent.
- The manifest's "MA-4-5" is not wrong. But calling it *the* carburetor is more specific than any source supports for a generic -A4M.

### Limits of what was verified

- SI 1523G gives applicability by **engine family** ("O, LO-360-A, -C"), not for the -A4M by name. It lists **seven** part-number/setting pairs, and it does **not** say which one a given -A4M installation uses. The setting depends on the installation, and this lab doesn't claim any.
- SI 1523G also lists LHC-6-6BPA / HA-6 for the same family. The Operator's Manual shows HA-6 for other O-360-A models, but **not** for the -A4M.
- The TCDS copy is still **unauthenticated** (FAA DRS gate open).
- No document gives a "setting" for a specific aircraft. Settings and part numbers come from the approved engine installation and its records.

### Proposed technical amendment (NOT applied: needs instructor acceptance)

Replace the manifest `spec.carburetor` entry, in a **new package version 0.1.2**, with the owner's proposed wording.

| Field | Proposed value |
|---|---|
| Label | Fuel metering system |
| Value | Float-type carburetor |
| Representative carburetor models | Marvel-Schebler MA-4-5 / AVStar LVC-5-5BPA |
| Qualifier | Actual carburetor model, part number and setting depend on the approved engine installation. Consult applicable manufacturer documentation. |
| Sources | Operator's Manual 60297-12 §1 p.1-2 (float type, MA-4-5) and Table 1 pp.1-3/1-4 (-A4M: MA-4-5); SI 1523G Table 1 p.4 (Lycoming LVC-5-5BPA = AV LVC-5-5BPA = MS MA-4-5 for O, LO-360-A, -C); TCDS E-286 Rev 21 Note 9 p.12 (-A4M: LVC-5-5BPA, alternates per SI 1523) |

**Accuracy check on the proposal** (for the reviewer):
- "Float-type carburetor" is supported for the MA-4-5 (Operator's Manual p.1-2).
- LVC-5-5BPA is supported as the AVStar equivalent (SI 1523G).
- The qualifier matches SI 1523G listing several settings.
- One wording point for the reviewer: in the TCDS, "LVC-5-5BPA" is Lycoming's designation; in SI 1523G, the AVStar model carries the same name. "AVStar LVC-5-5BPA" is therefore accurate as written.

**Implementation, after acceptance only:**
1. Create package 0.1.2 with the new `spec` entry (split into value, representative models and qualifier, or one text field, whichever the instructor prefers), and cite Rev 21 throughout once FAA authentication is done.
2. Update `o360-app.js` `SPEC_LABELS` (`carburetor` → "Fuel metering system") and render the qualifier.
3. Add a new entry in `instructor-approval-record.json` for 0.1.2 (version, blob, `content_sha256`), with the instructor's name, credentials and date.
4. Point the lab at 0.1.2.
5. Update the tests.

0.1.1 and its digest stay as they are until then. **No digest was regenerated.**

## 2. Crankshaft geometry: R4 over-correction reverted

### Findings

| Source | Finding | Reference |
|---|---|---|
| IPC PC-306-A4M | **Figure 6, "Crankshaft Assembly and Related Parts"** (effectivity O-360-A4M): a one-piece forged crankshaft (item 1, **13B47134**). The crank webs are broad and extend beyond the main-journal axis, i.e. **fixed balancing mass integral to the crankshaft**. A propeller flange carries 6 bushings (items 3 and 4: 5 long LW-18819-S, 1 short LW-18818-S); No. 1 crankpin and "4 Index" are marked; also crankshaft gear, lockplate, bolt, starter ring gear and support | Figure 6, pp.10–11 |
| IPC PC-306-A4M | The parts list has **no pendulum counterweight, damper, roller or retaining-plate items** for the -A4M crankshaft | Figure 6 parts list, p.11 |
| TCDS E-286 Rev 21 | "Engines of this series incorporate no crankshaft dampers unless the digit '6' follows the model designation… one 6.3 and one 8th order pendulum type counter-weight" | Note 12, p.13 |
| Operator's Manual 60297-12 | "Counterweight System: Models designated by the numeral 6 in the suffix… are equipped with crankshafts with **pendulum type counterweights attached**" | Section 1, p.1-3 |

**Distinction:** Note 12 and the Operator's Manual refer to **dynamic (pendulum) dampers attached to the crankshaft**. They do not say non-"6" crankshafts lack balancing mass, and the IPC illustration shows that the -A4M crankshaft has integral counterbalance webs. My R4 removal treated "no dampers" as "no counterweight geometry", which was wrong.

### Correction made (2026-12-11)

- `lib/engine3d.js`: the R3 balance-web geometry (half-disc webs on each cheek) is **restored exactly as the owner accepted it in R3**. Only the comment changed: it now says the webs are fixed balancing mass (IPC Figure 6), and that no pendulum dampers are drawn because the -A4M has none (TCDS Note 12, Operator's Manual p.1-3).
- `LAB002_R3_ENGINE_MODEL.md`: wording corrected to match.
- No student-facing text changed. The manifest's "no crankshaft dampers" (`a4m_variant`) remains correct.

### Remaining differences from the IPC (representative, for the reviewer under B3)

1. The webs are drawn as half-discs centred on the main axis, one pair per throw. The real webs are forged, shaped lobes (IPC Figure 6). Proportions and outline are not Lycoming geometry.
2. The model draws one throw per cylinder in the manifest's cylinder layout. Throw phasing follows the validated cycle model; the main-bearing count and journal arrangement aren't modelled.
3. The propeller flange has 6 bolt heads, consistent with the 6 flange bushings in Figure 6. The short-bushing index position isn't shown.
4. No crankshaft gear, starter ring gear or support is modelled. They're outside the lab's teaching scope.

**Recommendation:** no further geometry change in this freeze. The reviewer should confirm under Gate B3 that the "representative" note covers items 1–4. If a closer match is wanted later, the web outline could follow Figure 6's lobe shape, but that would be new geometry and needs authorisation.

## 3. Gate status after reconciliation

| Gate | Status |
|---|---|
| A-cmp, TCDS comparison | Done. A9 is **explained** (a designation difference, not a conflict); the amendment is proposed |
| A-res, A9 resolution | **OPEN**: needs instructor acceptance of the proposed amendment, then package 0.1.2 |
| A-auth, FAA DRS authentication of Rev 21 | **OPEN** |
| B, instructor technical review (incl. B3 crankshaft representation) | **OPEN** |
| Physical devices, backup verification, Cloudflare, v172 apply, merges, promotion | **OPEN** (unchanged) |

## 4. LAB002-R5 web promotion prepared on 2026-12-14

The owner approved web release of Explore, Learn and Check. [R5 release record](LAB002_R5_RELEASE.json) pins the eight engine assets by SHA-256 of LF-normalized text. The prior 0.1.1 manifest remains intact. Lesson 0.1.0 retains its instructional text and progress version, with a new package reference. Callouts 0.2.0 retain the owner's exact wording. The model and APOS fixtures are unchanged. Diagnose and its detailed component data stay preview-only.

Package 0.1.2 stages the section 1 amendment using both representative designations and the installation qualifier. Keep the PR in draft until these items are evidenced:

- Authenticate the current E-286 revision through FAA DRS and reconcile any differences. The two matching copies support the comparison only. Keep `tcds_latest_compared` false until A-auth and A-res close.
- Obtain instructor acceptance of A9 and the [Gate B review](LAB002_R4_TECHNICAL_VALIDATION_REQUIREMENTS.md), including representative balance webs, timing and source checks. R7 scenario references remain outside this release.
- Complete the [physical-device checklist](LAB002_R3_DEVICE_ACCEPTANCE_CHECKLIST.md), including older iPhone and mid-range Android smoothness, two-minute heat checks, tablet, Safari, orientation and accessibility. Record actual devices and results.
- Verify Pages serves the filtered package on production and preserves branch previews. Raw site output exposes drafts. Require separate merge and deployment authorization.

Record any further asset changes with new digests before merge. No native scope change.
