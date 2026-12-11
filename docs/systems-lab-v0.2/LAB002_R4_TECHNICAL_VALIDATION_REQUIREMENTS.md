# LAB002-R4: TCDS and engine-specific technical validation requirements

LAB 002 "Inside the Engine" is still CANDIDATE. This file lists what must be checked, by whom, and against which source before the two open gates in the package manifest can be closed:

- `tcds_latest_compared`
- `instructor_technical_review`

The manifest is `site/systems-lab/packages/o360-engine/0.1.1/manifest.json`. Its review block is:
- `release_gates`: `operators_manual_verified: true`, `tcds_latest_compared: false`, `instructor_technical_review: false`
- `open_gates`: `["tcds_latest_compared", "instructor_technical_review"]`

Gate A's comparison was completed on 2026-12-11 against a third-party copy of Rev 21 (below). Gate B is still a work list. Claude cannot close either gate: authenticating the Rev 21 copy needs the official FAA DRS, which refuses non-browser clients; the A9 discrepancy needs a reviewer's decision; and the technical review needs a qualified instructor.

## Gate A: TCDS E-286 current revision (`tcds_latest_compared`)

**What's needed first:** the owner supplies the FAA PDF of **TCDS E-286, Revision 21**, the current revision for the Lycoming O-360 series. The model was validated against Rev 20 (2009-08-10), from a copy in an NTSB docket.

### Document record (retrieved 2026-12-11 18:26 UTC)

| Field | Record |
|---|---|
| Copy 1 | `https://docs.northeastcomanche.org/tcds/e_286-rev_21.pdf` (owner-supplied). HTTP 200, `application/pdf`, 73,696 bytes |
| Copy 2 | `https://openairdocs.org/files/sha256/7f/f0/7ff02bbc15a2ed76530a5c20e55f82b4459495b43dd8446c5736757d09858ae2` (owner-supplied). HTTP 200, `application/pdf`, 73,696 bytes |
| SHA-256 (both) | `7ff02bbc15a2ed76530a5c20e55f82b4459495b43dd8446c5736757d09858ae2` |
| Copies compared | **Byte-identical.** The hashes match each other and the content address in the openairdocs URL |
| Provenance | Both are third-party hosts, not FAA. The 2026-12-11 attempt at the earlier candidate (`courses.etlaviation.com`) failed: the host doesn't resolve |
| PDF metadata | PDF 1.5, 13 pages, letter size, not encrypted. Title "Microsoft Word - E-286_Rev_21.doc", Producer Acrobat Distiller 10.1.1, created and modified 2013-05-23 |
| Revision (page 1 header) | **E-286 Revision 21, Lycoming Engines, April 30, 2013** |
| Completeness | Pages are numbered "Page n of 13" with no gaps, and the last page ends "....END....". The page-revision index on page 1 lists 13 pages: **pages 1, 5, 9, 10, 11, 12, 13 at Rev 21**; page 2 at Rev 16, 3 at 17, 4 at 16, 6 at 16, 7 and 8 at 18. The document is internally consistent and complete |
| Variants covered (page 1) | O-360: the -A, -B, -C, -D, -E, -F, -G and -J series listed on page 1, **including -A4M**. LO-360: -A1G6D, -A1H6, -E1AD, -E1A6D, -E2AD, -E1BD, -E2BD. HO-360: -A1A, -B1A, -B1B, -C1A |
| Official FAA DRS verification | **Not achieved.** `drs.faa.gov` serves a browser-only app (HTML shell, 200), and its data API returns 403 to non-browser clients. The Claude in Chrome extension was not connected. **Authentication gate stays OPEN** (see below) |
| Rev 20 baseline | The values recorded in manifest `spec` (Rev 20, 2009-08-10, NTSB-docket copy). The Rev 20 PDF isn't in the repository, so only those values could be compared, not page-for-page text |

### Rev 20 vs Rev 21 comparison (O-360-A4M)

"Shown?" means the item appears in the lab's Specifications panel (`o360-app.js` lists every confirmed `spec` entry) or in lesson text.

| # | Item (manifest key) | Rev 20 value used | Shown? | Rev 21 value and page | Same? |
|---|---|---|---|---|---|
| A1 | Type (`type`) | 4HO-A: four cylinder, horizontally opposed, air cooled, direct drive | Yes | "4HO-A Direct Drive" (p.1 table); "Four cylinder, horizontally opposed, air cooled, direct drive" (Note 5, O-360-A1A basic model, p.9) | **Same** |
| A2 | Bore (`bore_in`) | 5.125 in | Yes, and geometry | 5.125 (p.2, "Bore and stroke, in. 5.125 X 4.375") | **Same** |
| A3 | Stroke (`stroke_in`) | 4.375 in | Yes, and motion | 4.375 (p.2) | **Same** |
| A4 | Displacement (`displacement_cuin`) | 361 cu in | Yes | 361 (p.2) | **Same** |
| A5 | Compression ratio (`compression_ratio`) | 8.5:1 | Yes | -A4M 8.5:1 (Note 9, p.12) | **Same** |
| A6 | Rated power (`rated_power`) | 180 hp at 2700 rpm, max continuous and takeoff, sea level | Yes | Max continuous 180-2700 (p.1, column that includes -A4M); takeoff 180-2700 (p.2) | **Same** |
| A7 | Ignition timing (`spark_timing_btc_deg`) | 25° BTC | Yes, and spark timing | 25 (p.2, "Timing, °BTC") | **Same** |
| A8 | Ignition (`ignition`) | Dual: Slick 4051; 4050 or 4051 | Yes | -A4M "Slick 4051; 4050 or 4051" (Note 9, p.12); "Slick 4051 and 4050 magnetos" (Note 5, p.9) | **Same** |
| A9 | Carburetor (`carburetor`) | Volare (formerly Precision / Facet / Marvel-Schebler) **MA-4-5** | **Yes** (Specifications panel) | -A4M row, Carburetion column: **LVC-5-5BPA** (Note 9, p.12), visually confirmed on the rendered page and in the PDF text layer. Footnote: "For alternate carburetors see latest revision of Lycoming Service Instruction 1523" | **DIFFERENT. Needs resolution before release** (see A9 note) |
| A10 | Dry weight (`dry_weight_lb`) | 261 lb | Yes | -A4M 261 (Note 5, p.9) | **Same** |
| A11 | -A4M variant (`a4m_variant`) | Identical to -A4A (stiffer crankshaft than -A3A) except Slick 4051/4050 magnetos; no crankshaft dampers | Yes | -A4M "Identical to O-360-A4A except is equipped with Slick 4051 and 4050 magnetos instead of with Bendix S4LN-21 and S4LN-204 magnetos"; -A4A "Similar to O-360-A3A except has stiffer crankshaft" (Note 5, p.9). Crankshaft dampers "See Note 12" (p.2); Note 12 (p.13) | **Same** |
| A12 | Other notes affecting the -A4M | n/a | n/a | Note 3 (p.6, accessory drives): an eligibility footnote names -A4A, -A4AD, -A4D, -A4M, -A4N, -A4P; no student content covers accessory drives. Note 4 (p.9): spark plugs per Lycoming SI 1042. Notes 10–11 (p.13): cancelled models and starters/alternators, none -A4M-specific. Rev 21-revised pages (1, 5, 9–13) contain no -A4M value that differs from the manifest **except A9** | No other student-facing change found |

**A9 carburetor note:**
- Rev 21's Note 9 table lists **LVC-5-5BPA** for the -A4M. The manifest, from the Rev 20 reading, says MA-4-5.
- The same table gives MA-4-5 to other models (for example -A3D, -A4AD, -A4D).
- Claude can't tell whether this is a real Rev 21 change, a transcription in Rev 21, or a misreading of the Rev 20 copy: the Rev 20 PDF isn't available to re-check.
- **Do not change the manifest on this basis alone.** The reviewer must:
  1. confirm the -A4M carburetion entry against the official DRS copy of Rev 21, and re-check Rev 20;
  2. decide what to show students, for example "see TCDS Note 9 and Lycoming SI 1523", or remove the part number;
  3. make any change in a new package version (0.1.2) with a new approval entry.
- Until then, the A9 row blocks `tcds_latest_compared`.

### Note 12: crankshaft dampers and the illustration

Note 12 (Rev 21, p.13) says: "Engines of this series incorporate no crankshaft dampers unless the digit '6' follows the model designation… Engines so designated have one 6.3 and one 8th order pendulum type counter-weight." Note 5 (p.9) likewise gives a counterweighted crankshaft only to the "6" models (-A1F6, -A1G6, -A1H6).

The O-360-A4M has no "6", so **no crankshaft dampers or pendulum counterweights**. This agrees with the manifest's `a4m_variant` ("no crankshaft dampers").

**The R3 illustration conflicted:** each crank throw had a half-disc counterweight lobe, which could suggest counterweights apply to every O-360 model.

**Corrected in R4:**
- The lobes are removed. Each throw now has two plain cheeks and a crankpin (`lib/engine3d.js`, crank throw comment cites Notes 5 and 12).
- `LAB002_R3_ENGINE_MODEL.md` is updated to match.
- No pendulum damper is drawn anywhere, and no student text mentions counterweights or dampers apart from the manifest row quoted above.
- This removes geometry rather than adding any. The reviewer should still confirm under B3 that the plain-cheek illustration is acceptable.

### Gate A status

| Sub-gate | Status |
|---|---|
| A-doc: Rev 21 obtained, hashed, complete, variants and pages recorded | **MET** (third-party copies) |
| A-auth: copy authenticated against the official FAA DRS record | **OPEN.** Owner: open drs.faa.gov in a browser, search "E-286", download Revision 21 and give it to Claude. If its SHA-256 equals `7ff02bbc…58ae2`, the third-party copy is authenticated. If not, re-run the comparison on the official copy |
| A-cmp: 12-item comparison | **Done. 11 same, 1 different (A9 carburetor)** |
| A-res: A9 resolved by the reviewer, manifest updated in a new version if needed | **OPEN** |

`tcds_latest_compared` stays **false** until A-auth and A-res are met. When they are:
1. Cite Rev 21 in `sources.tcds` and the `spec` sources.
2. Set the gate to true in package 0.1.2, with a new approval entry. **Don't edit 0.1.1 in place**: it is under the approval digest.
3. Update `TECHNICAL_REFERENCE_REGISTER.md` R5a.

## Gate B: instructor technical review (`instructor_technical_review`)

**Reviewer:** a CFI, ideally with a powerplant (A&P) reviewer for B3–B5.

The owner approval of 2026-12-06 covers the instructional content, but it records that Claude did not perform an independent technical review. This gate is that review.

### B1. Engine model behaviour

Check in the lab, in Explore with the cutaway view, Valve events view, and the slider.

| # | Check | Model value | Source | Result |
|---|---|---|---|---|
| B1.1 | Crankshaft rotation direction as viewed in the lab | from manifest | Operator's Manual 60297-12 (R6) | |
| B1.2 | Cylinder numbering and sides (1 and 3 right, 2 and 4 left; 1 and 2 in rank 0, 3 and 4 in rank 1) | manifest `geometry.layout` | R6 | |
| B1.3 | Firing order 1-3-2-4, power strokes 180° apart | `firing_order`, `cycle_offsets` | TCDS / R6 | |
| B1.4 | Spark at 25° BTC on the compression stroke | `spark_btc_deg` | TCDS (A7) | |
| B1.5 | Educational valve events: IO 20° BTDC, IC 50° ABDC, EO 50° BBDC, EC 20° ATDC. They are labelled as textbook figures, **not** O-360 cam data. Acceptable as teaching values? | `educational.*` | Textbook (R4/R7) | |
| B1.6 | Overlap visible around TDC at the end of exhaust and start of intake | cycle model | Textbook | |
| B1.7 | Opening state at 90°: intake stroke, intake valve open, exhaust closed. Appropriate first picture for students? | `EXPLORE_START_CRANK` | n/a | |

### B2. Stated approximations

These are the manifest's `approximations`, shown to students. The reviewer confirms each is accurate and clearly disclosed.

- [ ] Stroke boundaries at 0/180/360/540° are a teaching simplification.
- [ ] Valve timing values are representative, not Lycoming camshaft data.
- [ ] Valve lift is a normalised curve, and visual travel is exaggerated.
- [ ] Rod length uses an educational rod-to-crank ratio of 3.6. The real O-360 rod length isn't in the TCDS.
- [ ] Combustion is a coloured glow. Flame, pressure and heat are not modelled.
- [ ] Fixed slow speed. No torque, power, rpm, mixture or temperature is simulated.
- [ ] Geometry is representative: not a Lycoming drawing, parts reference or maintenance reference.

### B3. R3 illustration geometry

See `LAB002_R3_ENGINE_MODEL.md`. The reviewer confirms none of the following misleads a student:

- [ ] The valve-train layout is schematic (valves fore and aft, pushrods under the cylinders, rocker covers). It is not the O-360's actual valve angle, rocker geometry or port positions. Is the "schematic" note sufficient?
- [ ] Two spark plugs per cylinder (dual ignition): placement is schematic.
- [ ] Finned barrels and heads, case shape, sump and propeller flange are illustrative.
- [ ] Crank throws are drawn with plain cheeks: no counterweights or dampers, per TCDS Notes 5 and 12 for the -A4M (R4 correction). Acceptable?
- [ ] The section cutaway is a teaching view, not a maintenance procedure.

### B4. Content (DRAFT items)

- [ ] Component panel text, `content/o360-four-stroke-components.json` (8 parts).
- [ ] Diagnose scenarios o3-dx-01 to o3-dx-04. Scenarios 03 and 04 are described, not simulated.
- [ ] "Why it matters" callouts, `content/o360-four-stroke-callouts.json` **version 0.2.0** (the owner's revised text, 2026-12-11): see `LAB002_R3_CALLOUTS_ACCEPTANCE.md`.

### B5. References

- [ ] R7: FAA-H-8083-32B *AMT Handbook – Powerplant*, ch. 1. Confirm the edition and section, or replace the reference (cited in o3-dx-03/04).
- [ ] R4: PHAK FAA-H-8083-25C ch. 7, cited, not re-read in v0.2. Confirm the citations.
- [ ] No lab text claims an O-360 is installed in N3939K or any Apex aircraft (manifest `engine.installed_in`).

**To close Gate B:**
1. The reviewer signs the "Engine model + content" row in `INSTRUCTOR_REVIEW_CHECKLIST.md`, with name, credentials, date and findings.
2. Findings are fixed, and changed files get new approval-record entries.
3. Set `instructor_technical_review: true` in the new package version.
4. Only then may the owner authorise promotion of LAB 002 modes from `candidate` to `released`.

## Sign-off

| Gate | Reviewer / credentials | Date | Result |
|---|---|---|---|
| A: TCDS E-286 Rev 21 compared | | | |
| B: Instructor technical review | | | |
| B4: Callouts 0.2.0 accepted | | | |
