# LAB002-R4: TCDS and engine-specific technical validation requirements

LAB 002 "Inside the Engine" is still CANDIDATE. This file lists what must be checked, by whom, and against which source before the two open gates in the package manifest can be closed:

- `tcds_latest_compared`
- `instructor_technical_review`

The manifest is `site/systems-lab/packages/o360-engine/0.1.1/manifest.json`. Its review block is:
- `release_gates`: `operators_manual_verified: true`, `tcds_latest_compared: false`, `instructor_technical_review: false`
- `open_gates`: `["tcds_latest_compared", "instructor_technical_review"]`

Nothing in this file has been checked yet. It is a work list. Claude cannot close either gate: the Rev 21 PDF is not obtainable by automated means (the FAA DRS refuses non-browser clients), and the technical review needs a qualified instructor.

## Gate A: TCDS E-286 current revision (`tcds_latest_compared`)

**What's needed first:** the owner supplies the FAA PDF of **TCDS E-286, Revision 21**, the current revision for the Lycoming O-360 series. The model was validated against Rev 20 (2009-08-10), from a copy in an NTSB docket.

### Retrieval attempt, 2026-12-11: unsuccessful. Gate A stays OPEN

The owner located a candidate copy and asked for it to be retrieved, verified against the FAA DRS record, and compared.

| Field | Record |
|---|---|
| Candidate URL (owner-supplied) | `https://courses.etlaviation.com/wp-content/uploads/2023/10/HO-360-Type-Certificate-Data-Sheet-E-286.pdf` |
| Stated identity (owner, unverified) | FAA TCDS E-286, Revision 21, dated April 30, 2013 |
| Provenance | Third-party training-provider website, not an FAA host. Even if retrieved, it would need comparison with the FAA DRS record before it could close the gate |
| Retrieval date and time | 2026-12-11, about 18:15 UTC |
| Result | **Not retrieved.** The hostname `courses.etlaviation.com` did not resolve: `curl` error 6 "Could not resolve host", including via public DNS-over-HTTPS. An independent web fetch also failed (`getaddrinfo ENOTFOUND`). No bytes were received |
| SHA-256 | **None.** There is no file to hash |
| Applicable engine variants, page references | **Not determinable** without the document |
| Official FAA DRS verification | **Not performed.** DRS refuses non-browser clients, as already recorded in `FINAL_INTEGRATION_REVIEW.md` §5, and the browser extension was not connected in this session |
| Comparison table below | **Not filled in.** No Rev 21 value was invented or inferred |

Possible paths to close this gate:
1. **Preferred:** the owner downloads E-286 from the FAA DRS (drs.faa.gov → Type Certificate Data Sheets → "E-286") in a browser and puts the PDF in the repository or the session. Claude then records the SHA-256, revision, date, page count, the variants covered (confirm the O-360-A4M is listed) and the page reference for each item, and fills in the table.
2. The owner downloads the etlaviation copy in a browser, if the site is reachable from their network. It still has to be checked against the DRS record: same revision number, date and page count.
3. Connect the Claude in Chrome extension and ask again, so Claude can open DRS in a browser session.

Until one of these is done, `tcds_latest_compared` stays `false`, and LAB 002 stays NO-GO.

Compare each item below between Rev 20 and Rev 21. All of them are `confirmed` against Rev 20 in the manifest's `spec` block.

| # | Item (manifest key) | Rev 20 value used | Shown to students? | Rev 21 value | Same? |
|---|---|---|---|---|---|
| A1 | Type (`type`) | 4HO-A: four cylinder, horizontally opposed, air cooled, direct drive | Yes (Learn, specs) | | |
| A2 | Bore (`bore_in`) | 5.125 in | Yes, and drives geometry | | |
| A3 | Stroke (`stroke_in`) | 4.375 in | Yes, and drives geometry and motion | | |
| A4 | Displacement (`displacement_cuin`) | 361 cu in | Yes | | |
| A5 | Compression ratio, -A4M (`compression_ratio`) | 8.5:1 | Yes | | |
| A6 | Rated power (`rated_power`) | 180 hp at 2700 rpm (max continuous and takeoff, sea level) | Yes | | |
| A7 | Ignition timing (`spark_timing_btc_deg`) | 25° BTC | Yes, and drives spark timing | | |
| A8 | Ignition (`ignition`) | Dual: Slick 4051; 4050 or 4051 magnetos | "Dual ignition" only; part numbers not shown | | |
| A9 | Carburetor (`carburetor`) | Volare MA-4-5 | Check against the Learn/Diagnose text | | |
| A10 | Dry weight, -A4M (`dry_weight_lb`) | 261 lb | Check | | |
| A11 | -A4M variant note (`a4m_variant`) | Same as -A4A except Slick 4051/4050 magnetos; no crankshaft dampers | Not shown | | |
| A12 | Any new note, AD reference or model change affecting the -A4M | n/a | n/a | | |

**To close Gate A:**
1. Fill in the table. Any difference must be fixed in the manifest `spec`, and in student text where it is shown.
2. Changing the manifest or approved content invalidates the instructor-approval digests (`instructor-approval-record.json`), so it needs a new approval entry.
3. Update the manifest's `sources.tcds` to cite Rev 21 and set `tcds_latest_compared: true` in a new package version (0.1.2). Don't edit 0.1.1 in place: it is under the approval digest.
4. Update `TECHNICAL_REFERENCE_REGISTER.md` R5a to "Verified" with the date.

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
