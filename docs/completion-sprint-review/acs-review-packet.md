# ACS completion sprint review packet

**Scope:** read-only audit of the isolated worktree `C:/Users/andre/apexaviation-review-acs`.

**Audited head:** `f53dd905753bf473f18bea127f0b801238045ba` (`origin/feature/apex-acs-004-instructional-depth`, PR #436), detached and clean at audit time. No active ACS worktree was edited, no branch was pushed, and no merge, seed, deploy, publication, or instructional approval was performed.

## 1. PR #436: exact proposed replacements

The following are copied from the owner-recorded PR comments, not independently rewritten. Both comments explicitly say **REVISE**, not approval, and require current-source verification followed by CFI re-review.

### `CAS-Q-I-A-004`

Source: PR #436 comment [`#issuecomment-8041272507`](https://github.com/andrewserrazina/apexaviation/pull/436#issuecomment-8041272507). Current draft item: `content/checkride-prep/commercial_asel/questions/areas-1-3.json:137-186` at `f53dd905`.

**Instructor note (verbatim):** “Replace the categorical certification implication with a fact-specific analysis of operational control, holding out, common/private carriage, and applicable 14 CFR 119.1 exceptions. Use the proposed revised model answer, subject to final source verification.”

**Proposed revised model answer (verbatim):**

> I would not accept this flight without clarifying the operating arrangement. I'm being paid to transport the business owner's clients, and I would also be supplying the airplane. That raises potential commercial-operator and air-carrier certification questions.
>
> I would determine who exercises operational control, whether anyone is holding out transportation services, whether this constitutes common or private carriage, and whether an exception under §119.1 applies.
>
> A commercial pilot certificate alone does not authorize every compensated transportation operation. However, the facts given do not establish conclusively which operating certificate, if any, is required. I would resolve the classification before conducting the flight and seek appropriate FAA legal guidance if necessary.

**Audit disposition:** proposed wording is not in the audited #436 head; the current item still contains the earlier answer. The replacement is a candidate for implementation and subsequent CFI re-review only. The scenario conclusion, certificate requirement, and operational-control allocation remain unresolved by the retrieved sources.

### `CAS-Q-I-A-005`

Source: PR #436 comment [`#issuecomment-8041286085`](https://github.com/andrewserrazina/apexaviation/pull/436#issuecomment-8041286085). Current draft item: `content/checkride-prep/commercial_asel/questions/areas-1-3.json:189-232` at `f53dd905`.

**Instructor note (verbatim):** “Clarify that private carriage does not automatically establish either an exemption or a certification requirement. Distinguish pilot services from transportation operations using actual operational control rather than aircraft ownership alone. Use the proposed revised model answer, subject to verification of current Parts 119/135 and AC 120-12A.”

**Proposed revised model answer (verbatim):**

> **Common carriage** generally involves offering transportation of persons or property for compensation to the public or a segment of the public. This is known as holding out, which may occur through advertising, agents, word of mouth, or an established willingness to serve prospective customers.
>
> **Private carriage** generally involves transportation for compensation under individual arrangements with selected customers, without holding out. The absence of holding out does not, by itself, determine whether the operation is permissible or whether certification is required. The applicable requirements must be evaluated under Parts 119 and 135 and any relevant exceptions.
>
> **Being hired as a pilot** means providing pilot services for an operation conducted by another person or entity. The pilot's compensation alone does not establish that the pilot is operating an air transportation business. The actual allocation of operational control, aircraft provision, and responsibilities must be evaluated.
>
> The distinction depends on the substance of the arrangement, not simply what the parties call it.

**Audit disposition:** proposed wording is not in the audited #436 head; the current item still contains the earlier answer. The statement that private carriage may still require certification remains a verification/instructor question, not an established conclusion from the sources retrieved here.

## 2. Current-authority verification

### Retrieval notes

* Official eCFR HTML pages were requested at the URLs below. The eCFR HTML route presented a CAPTCHA from this environment, so the official eCFR versioner API was used instead: `https://www.ecfr.gov/api/versioner/v1/full/2026-12-11/title-14.xml?part=N`, with `Accept-Encoding: gzip, deflate`; responses were decompressed and read locally. This matches the repository's recorded eCFR issue date (`content/checkride-prep/sources/index.json:3-6`, `content/acs-sources/resolutions.json:4-6`).
* Official AC PDF retrieval succeeded at the percent-encoded URL below. `pdftotext` read the scanned/OCR PDF. The repository records the unencoded `AC+120-12A.pdf` form as HTTP 404 and the percent-encoded form as the successful retrieval (`docs/acs-004/README.md:32`).
* The classifications below concern source support only. They are not instructional approval and do not decide either scenario.

| Authority | Official source / retrieval note | Support classification |
|---|---|---|
| **14 CFR 1.1** | [eCFR §1.1](https://www.ecfr.gov/current/title-14/section-1.1); official versioner issue `2026-12-11`, Part 1 API response. | **Fully supports the cited definition:** “Operational control” is “the exercise of authority over initiating, conducting or terminating a flight.” The same section defines “commercial operator” and says that when compensation or hire is doubtful, the test is whether carriage is incidental to another business or itself a major profit enterprise. **Does not resolve** who has operational control in the sparse `CAS-Q-I-A-004` facts or whether a certificate is required. |
| **14 CFR 110.2** | [eCFR §110.2](https://www.ecfr.gov/current/title-14/section-110.2); official versioner issue `2026-12-11`, Part 110 API response. | **Partly supports:** “Noncommon carriage” is an aircraft operation for compensation or hire that does not involve holding out to others. It does **not** independently supply a full definition of common carriage or holding out. |
| **14 CFR 119.1** | [eCFR §119.1](https://www.ecfr.gov/current/title-14/section-119.1); official versioner issue `2026-12-11`, Part 119 API response. | **Partly supports:** applicability includes air-carrier/commercial-operator operations, large-aircraft thresholds, and noncommon/private carriage cases; §119.1(b) identifies certification and Part 135 operating requirements, and §119.1(g)-(h) requires appropriate certificates/specifications and separates common from noncommon/private authorizations. **Does not establish** that either scenario necessarily falls within a certificate category without the missing facts and applicable exception analysis. |
| **Applicable Part 135** | [eCFR §135.1](https://www.ecfr.gov/current/title-14/section-135.1); official versioner issue `2026-12-11`, Part 135 API response. | **Partly supports:** Part 135 governs commuter/on-demand operations of a person who holds or is required to hold an Air Carrier or Operating Certificate under Part 119, plus the listed covered persons/operations. It is not a standalone conclusion that a hired pilot's compensation makes the operation Part 135. |
| **AC 120-12A** | [FAA PDF](https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC%20120-12A.pdf), dated 1986-04-24; percent-encoded URL retrieved successfully and OCR text read. | **Partly supports definitions/guidance:** paragraphs 3-4 describe common/private carriage, the four common-carriage elements, and holding out through signs/advertising, agents, or reputation; paragraph 4(d) describes private carriage as carriage for hire without holding out for selected customers. It is advisory guidance, a 1986 scanned document written against older FAR references; **current currency/supersession was not established**. It does not settle the two scenarios' certificate conclusions or operational-control allocation. |
| FAA legal interpretation (Walden/Aerial Banners, 2011-01-20) | [FAA media/13926](https://www.faa.gov/media/13926), as recorded in `content/acs-sources/resolutions.json:431-437` and `docs/acs-004/README.md:32`. | **Limited/partly supports:** repository evidence says it was read for the proposition that operational control is fact-specific. Its facts concern banner towing and it does not address common carriage; it cannot support the scenario's certification conclusion. |

**Result:** the definitions and regulatory framework are supported to the levels above. The following remain **unresolved**: whether `CAS-Q-I-A-004` is common carriage, whether it requires a Part 119/135 certificate or an exception, who exercises operational control, whether `CAS-Q-I-A-005`'s “may still require certification” statement is supportable as written, and whether AC 120-12A remains current or has been superseded. The “FSDO or aviation attorney” language also is not supported by the retrieved AC text as written; paragraph 4(j) points to FAA Regional Counsel.

## 3. PR #441 re-review: 12-item tally

PR #441 is open and draft at head `f9ea8796bee741c21071a4f32ce1361804812415`, based on `claude/apex-acs-source-fix`; it is not an approval or release signal. The exact owner-recorded comments report **11 APPROVE, 1 REVISE, 0 REJECT**. “Approve” below means the recorded CFI re-review decision for tracking only; every listed source/student-path check remains open, and no instructional approval is asserted here.

| Item | Recorded decision | Remaining prepublication check |
|---|---|---|
| `PPL-G-I-B-K3a` | APPROVE (included in the recorded 11-approval tally; no standalone item-1 comment was returned by the PR comment endpoint) | Verify the revised 91.213(d)(3)-(4) removal/deactivation, recordkeeping, maintenance-authority, and no-hazard-determination wording against current 14 CFR 91.213 and 43.9 before publication. |
| `PPL-G-I-B-K2` | APPROVE | Verify current sport-pilot exception in 14 CFR 43.3(g); brake-pad wording remains as owner-decided. |
| `PPL-G-I-E-K4` | APPROVE | Verify satellite-airport visibility example and Alaska nighttime exception against current 14 CFR 91.157. |
| `PPL-G-I-D-K5` | **REVISE** | Correct wording: the 30-minute overdue threshold initiates overdue-aircraft procedures, not necessarily a full search-and-rescue operation; verify timing/terminology against current AIM and Flight Service guidance, then obtain subsequent instructor re-review. |
| `PPL-Q-A4-MX-01` | APPROVE | Carry forward verification of sport-pilot privileges under current 14 CFR 43.3(g), consistent with item 2. |
| `IRA-G-VI-D-R3` | APPROVE | Verify circling missed-approach turn sequence against current AIM 5-4-21. |
| `IRA-G-VI-C-R1` | APPROVE | Verify missed-approach gradient assumptions against AIM 5-4-21 and emergency-deviation wording against 14 CFR 91.3 and 91.123. |
| `IRA-G-VI-A-R6` | APPROVE | Verify 14 CFR 91.169(b)-(c), including published alternate minimums and restrictions. |
| `IRA-S-A4-01` | APPROVE | Ensure intermittent runway lights are not presented as an automatic prohibition when another qualifying 91.175(c) reference remains visible and all other conditions are met. |
| `IRA-S-A4-02` | APPROVE | Verify 14 CFR 91.175(c); retain Part 91 approach-initiation versus additional Part 121/135 restrictions distinction. |
| `CAS-G-I-B-K2` | APPROVE | Verify 14 CFR 43.3(g) sport-pilot exception and how 14 CFR 1.1 “operate” applies to the hired-pilot scenario. |
| `CAS-S-A4-02` | APPROVE | Verify applicability of 14 CFR 1.1 and 43.3(g) to the hired-pilot scenario; confirm tire inspection/airworthiness determinations against manufacturer guidance and pilot qualifications. |

Sources: PR #441 comments `#issuecomment-8041154057` (hypothermia disposition and sprint gate) and the item 2-12 comments visible at [PR #441](https://github.com/andrewserrazina/apexaviation/pull/441#issuecomment-8041154057). The PR comment states that `PPL-Q-A4-HT-01` is **RETAIN AS DRAFT**, not instructional approval, pending full retrieval, line-by-line CFI content review, source verification, and mapping check.

## 4. `PPL-Q-A4-HT-01`: complete draft and source mapping

**Complete draft:** `content/checkride-prep/private_airplane/questions/acs004-hypothermia.json` at `f53dd905` (34 lines).

* **ACS mapping:** `PA.I.H.K1j`.
* **Question:** “It is a cold morning and you start to shiver in the cockpit an hour into a cross-country. Why does it matter, and what do you do?”
* **Model answer:** Shivering is presented as the first sign of hypothermia; the draft says even mild hypothermia can compromise safety, impairment can occur while the pilot still feels alert, and the pilot should use cabin heat and make a precautionary landing if the problem persists. It also flags cabin-heat effectiveness, carbon-monoxide risk, illness, and medications.
* **Explanation:** cites the FAA Federal Air Surgeon advisory for heat balance, mild hypothermia and early action.
* **Common mistakes:** treating shivering as an annoyance, waiting, ignoring carbon monoxide, and ignoring medications/illness.
* **Evaluation/follow-ups:** recognizes safety-of-flight significance and early action; asks about cold fingers/low oximeter, an apparently normal oximeter at altitude, and seasonal survival equipment.
* **Caveat:** explicitly says the source is FAA advisory guidance, not regulation; gives no temperature thresholds or stages; aircraft heating remains POH/AFM-specific.
* **Source mapping:** `content/acs-mappings/private_airplane.json:49-51` records `PA.I.H.K1j` as resolved by `PPL-Q-A4-HT-01`, citing the FAA advisory. `content/acs-sources/resolutions.json:423-428` records the source as retrieved/read in full and limits it to shivering, impairment while feeling alert, early action/landing, cabin heat/CO, oximeter caveat, medications and survival equipment.
* **Official source:** [FAA Federal Air Surgeon advisory](https://www.faa.gov/blog/clearedfortakeoff/aeromedical-advisory-pilots-guide-hypothermia-and-hyperthermia), recorded by the repository as last updated 2026-07-01. This is a source-disposition/draft mapping, not CFI approval.

## 5. Eight-conflict ledger: disposition versus review status

### Audited #436 head

`node scripts/acs/source_audit.mjs` on `f53dd905` returned exit 0 but reported: **52 rows applied, 8 text conflicts awaiting an instructor, 1 unresolved**. The eight current ledger entries are in `docs/acs-003/source-audit.txt:3-10` and `content/acs-sources/resolutions.json` under `textConflicts`:

1. `PPL-Q-I-A-001` — 61.51(i) student cross-country/document wording.
2. `PPL-Q-GAP2-IX-20` — Part 91 subpart F description.
3. `IRA-Q-I-B-024` — same subpart F wording.
4. `CAS-Q-IX-D-004` — same subpart F wording.
5. `PPL-Q-A3-CERT-01` — Part 47 caveat.
6. `CAS-Q-I-B-001` — Part 47 registration-duration wording.
7. `CAS-Q-I-B-006` — Part 43 source/caveat wording.
8. `CAS-Q-I-A-003` — Part 119 source/caveat wording.

### Source-fix lineage disposition

The later source-fix ledger at `origin/claude/apex-acs-source-fix` (tip used as PR #441's base lineage; key commit `e3302a8`) records `reviewedConflicts` and says the owner-recorded PR #439 decision accepted seven proposals and rejected the `PPL-Q-I-A-001` proposal as incorrect. Its `docs/acs-004/README.md` says all eight have a recorded disposition: **seven accepted/applied, one rejected**, and “none is open.”

For this packet, classify them as follows:

* **Disposition settled in the source-fix lineage (7):** `PPL-Q-GAP2-IX-20`, `IRA-Q-I-B-024`, `CAS-Q-IX-D-004`, `PPL-Q-A3-CERT-01`, `CAS-Q-I-B-001`, `CAS-Q-I-B-006`, `CAS-Q-I-A-003`.
* **Proposal rejected/settled in the source-fix lineage (1):** `PPL-Q-I-A-001`; the original wording was retained because 61.51(i)(2) was determined to require the student to carry the listed records on solo cross-country flights.
* **Still requiring review for release purposes:** all eight remain subject to exact-tree integration, validator/source re-run, and qualified instructor sign-off. The audited #436 head still reports them as awaiting an instructor and does not contain the later source-fix disposition. No “settled” label above means instructional approval or publication readiness.

The separate unresolved target remains `CAS-Q-I-A-004, CAS-Q-I-A-005` with `conclusions_not_sourced`; it is not one of the eight text-conflict rows and is addressed in Sections 1-2.

## 6. PR #433 integration dependency and stack order

### Recorded stack

* PR #433: `claude/checkride-integration` → `main`, head `60c5fc89cda34a11b3d46c1c52e6bb94855bd8d9`.
* PR #435: ACS-003 content-coverage integration (the base named by #436).
* PR #436: `feature/apex-acs-004-instructional-depth` → `feature/apex-acs-003-content-coverage-integration`, head `f53dd905753bf473f18bea127f0b801238045ba`, draft.
* PR #438: ACS-005 is described by the owner as stacked on #436; it was not edited or merged here.
* PR #441: `claude/apex-acs-cfi-revisions` → `claude/apex-acs-source-fix`, head `f9ea8796bee741c21071a4f32ce1361804812415`, draft. It is not currently based directly on #436.

### Concrete overlapping surface

PR #436's `portal/supabase/functions/checkride-prep/index.ts` imports `decideExplorerAccess`/`explorerSampleItems` from `../_shared/acsExplorer.ts` and uses the ACS Explorer release gate. PR #433's version imports `ACS_OUTLINE` and adds the membership RPC (`member_has_active_membership`) to the caller lookup. The files overlap and are not a clean “no shared file” assumption. `portal/supabase/functions/_shared/checkridePrep.ts` also differs between the lineages, and #433 adds/changes `portal/src/pages/CheckrideContentReview.jsx` while #436 adds its review desk in `portal/src/components/acs/AcsCoverage.jsx` (the #436 README records that it deliberately did not edit `CheckrideContentReview.jsx`).

**Dependency conclusion:** preserve PR #433 as an independent draft, then perform an explicit integration/reconciliation of the overlapping checkride-prep function/helper and review surfaces. The safe conceptual order is `#433` integration decision plus `#435` ACS-003 baseline, then #436, then #438; #441's source-fix/CFI-revision lineage needs a separate restack or explicit reconciliation before it can be considered part of that chain. No merge order was executed here.

## 7. Safe validators and blockers

Executed read-only validators at `f53dd905`:

* `node scripts/checkride/validate.mjs` — exit 0; reported zero errors for Private, Instrument, and Commercial datasets.
* `node scripts/acs/source_audit.mjs` — exit 0; reported zero source-audit findings, but retained the eight text conflicts and one unresolved common-carriage target described above.
* `node scripts/acs/verify_links.mjs` — exit 0; 16 private resources and 0 findings; Instrument and Commercial have no curated resource registry and the script notes that none was invented.
* Worktree remained clean (`git status --short --branch` showed detached `HEAD` only).

**Blockers:**

1. `CAS-Q-I-A-004` and `CAS-Q-I-A-005` still need current-source confirmation of scenario conclusions, AC 120-12A currency, operational-control facts, and qualified CFI re-review.
2. The proposed #436 replacements have not been applied to the audited head.
3. `PPL-G-I-D-K5` requires correction and subsequent instructor re-review.
4. `PPL-Q-A4-HT-01` remains a draft/source disposition, not instructional approval; full line-by-line CFI review, source verification and mapping check remain open.
5. The eight conflict dispositions exist only in the later source-fix lineage and must be reconciled against the audited #436 tree; no instructional approval is inferred.
6. PR #433/#436 overlap in `checkride-prep/index.ts` and related helper/review surfaces; explicit integration and stack reconciliation remain required.
7. The owner directive forbids final CFI approval, merge, seed, deploy, publication, and content approval; this packet performs none of those actions.

## Sources

1. [eCFR §1.1](https://www.ecfr.gov/current/title-14/section-1.1) — official eCFR page; API versioner issue `2026-12-11` used because HTML presented CAPTCHA.
2. [eCFR §110.2](https://www.ecfr.gov/current/title-14/section-110.2) — official eCFR page; API versioner issue `2026-12-11` used.
3. [eCFR §119.1](https://www.ecfr.gov/current/title-14/section-119.1) — official eCFR page; API versioner issue `2026-12-11` used.
4. [eCFR §135.1](https://www.ecfr.gov/current/title-14/section-135.1) — official eCFR page; API versioner issue `2026-12-11` used.
5. [FAA AC 120-12A PDF](https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC%20120-12A.pdf) — official PDF; retrieved successfully and OCR-read; dated 1986-04-24.
6. [FAA Federal Air Surgeon: Hypothermia and Hyperthermia](https://www.faa.gov/blog/clearedfortakeoff/aeromedical-advisory-pilots-guide-hypothermia-and-hyperthermia) — official FAA advisory, repository records last update 2026-07-01.
7. [FAA Legal Interpretation / media 13926](https://www.faa.gov/media/13926) — official FAA URL recorded by the repository; used only for the limited fact-specific operational-control proposition.
8. [PR #436](https://github.com/andrewserrazina/apexaviation/pull/436) — exact owner comments and replacement answers.
9. [PR #441](https://github.com/andrewserrazina/apexaviation/pull/441) — 12-item re-review comments and draft/release boundaries.
10. [PR #433](https://github.com/andrewserrazina/apexaviation/pull/433) — integration branch, changed files and dependency context.
