# APEX-ACS-027 Batch 1 Source Verification

Status: documentation-only; editorial acceptance for further verification is not CFI approval. No production rows, publication state, approval fields, or approved hashes were changed.

## Verification basis

- ACS publication verified by direct download: **FAA-S-ACS-6C, Private Pilot for Airplane Category ACS**, PDF pages 18-20 (Area IV), 34-37 (Tasks N and Area V), and 42-43 (Area VII).
- Exact ACS mapping labels below were matched to the downloaded FAA-S-ACS-6C text. This verifies mapping identity, not substantive correctness of every proposed answer.
- FAA-H-8083-3C, FAA-H-8083-25C, AIM, Chart Supplement, POH/AFM, and eCFR references were not treated as fully verified unless an exact current section/page was available.
- eCFR requests were blocked/redirected in the environment; current regulatory text remains a CFI verification gate.

## Batch 1 dispositions

| Item | Original hash | ACS mapping check | Editorial state | Proposed hash | Final CFI approval |
|---|---|---|---|---|---|
| PPL-F-P2-02 | `dec547e315a8257ebac554497733b275121fe282c939d06371ca98ea98ed1ebc` | verified against FAA-S-ACS-6C: PA.VII.A.K1, PA.VII.B.K1, PA.VII.C.K1, PA.VII.D.K1, PA.V.A.K2b, PA.V.A.K2d | `editorial_acceptance_for_further_verification` | `e1320a607248314ca93f0c6fccd9369d3a00f15130aa854a264227591ee573b4` | blank |
| PPL-Q-GAP2-IV-09 | `f65dfc37e67dba7b6c9bab678cc4cea36fe7257b897f2413f510aa48c74548ec` | verified against FAA-S-ACS-6C: PA.IV.A.R2b, PA.IV.C.R2b, PA.IV.E.R2b | `editorial_acceptance_for_further_verification` | `603378519a19d05b64cd4fd6b3217f64eb27d2da3324438a348529f3df251e3a` | blank |
| PPL-Q-GAP2-IV-16 | `66de6768016b77fc28226457bbf9e4a35eedc4237fca8b95ada1129ccd5fd5d2` | verified against FAA-S-ACS-6C: PA.IV.A.R5, PA.IV.C.R5, PA.IV.E.R5 | `editorial_acceptance_for_further_verification` | `3a750c0fd5863a658e7033bb1c8be90f62dcb9b66a12ff4da8c3a7fd86f7bc2b` | blank |
| PPL-Q-GAP2-IV-23 | `99253beb5de7a5a20b3a89c32c43542a0e1eb7aec5048529c9752026e0824570` | verified against FAA-S-ACS-6C: PA.IV.B.R2b, PA.IV.D.R2b, PA.IV.F.R2b, PA.IV.M.R2b | `editorial_acceptance_for_further_verification` | `f189d8e5212741e9fc3835716291289f52107ff682f081a97e2bdb2d4fbbf800` | blank |
| PPL-Q-GAP2-IV-29 | `4b9e94b5a9bf2933236b65060f46f9f8a04989fd5de420acbf7191b983eda124` | verified against FAA-S-ACS-6C: PA.IV.B.R3b, PA.IV.D.R3b, PA.IV.F.R3b, PA.IV.M.R3b | `editorial_acceptance_for_further_verification` | `8c1247ee99da5ba0e9fd50fafcf087f4e6c834c16e24ef40e3f59909bd153dac` | blank |
| PPL-Q-GAP2-IV-36 | `944dcc2ebea99ef01dcbbe2f78b5b2c0d94c0272ad07e586a121d402bcaf32a4` | verified against FAA-S-ACS-6C: PA.IV.M.R8, PA.IV.M.R9 | `editorial_acceptance_for_further_verification` | `b2b9105051f10aa5574a8bda8e3ab3fad33ab6d07c21196531eee55dd1269c55` | blank |
| PPL-Q-GAP2-V-03 | `7df2da0da6a9f2da74daa668532980eaa10bb9a2b59b6e78e12d6bb28295c985` | verified against FAA-S-ACS-6C: PA.V.A.R3, PA.V.A.R5 | `editorial_acceptance_for_further_verification` | `251dc1af7d04cdb0ad7cea270a60758c1d72eb63447da77787b6d44b234104c4` | blank |
| PPL-Q-GAP2-V-07 | `37b314db6b08d205e9e0712c61533c476596bf6d7b8dd9e7ae0fe4192596fcc1` | verified against FAA-S-ACS-6C: PA.V.B.R3, PA.V.B.R5 | `editorial_acceptance_for_further_verification` | `63d5adb0247953c8d3700e20ef2bcafec879726a1168a552fb1f1aee221aa02d` | blank |
| PPL-Q-GAP2-VII-04 | `10314b4f5882624b60fbcc8ff4a6057e23a19ce726f6d4e532667c0b6fc3b834` | verified against FAA-S-ACS-6C: PA.VII.B.K3, PA.VII.B.R1 | `editorial_acceptance_for_further_verification` | `d8d2cb2088f7570064ca24a666748b500ee4fe1afe7c0b7e78e42c6a85af027d` | blank |

All nine items retain their original IDs and original export hashes. Proposed hashes identify draft corrected records only; they are not approved hashes.

## Item-level corrections and unresolved CFI questions

### PPL-F-P2-02
- ACS mapping: `PA.VII.A.K1, PA.VII.B.K1, PA.VII.C.K1, PA.VII.D.K1, PA.V.A.K2b, PA.V.A.K2d` (identity verified in FAA-S-ACS-6C).
- Correction / unresolved CFI question: Remove generic numeric load-factor/stall-speed claims unless explicitly labeled as illustrative and verified; keep stall/spin principles aircraft-neutral; require POH/AFM recovery procedure and clarify spin prohibition is aircraft-specific.
- Required disposition: CFI review against the intended aircraft POH/AFM, current FAA publication revisions, scenario assumptions, and instructional sequencing; leave final approval and final approved hash blank until that review.

### PPL-Q-GAP2-IV-09
- ACS mapping: `PA.IV.A.R2b, PA.IV.C.R2b, PA.IV.E.R2b` (identity verified in FAA-S-ACS-6C).
- Correction / unresolved CFI question: Replace the fixed 15-knot scenario and universal recovery sequence with a qualitative windshear/microburst decision; require current AIM/AFH section and aircraft POH/AFM for configuration and pitch/power guidance.
- Required disposition: CFI review against the intended aircraft POH/AFM, current FAA publication revisions, scenario assumptions, and instructional sequencing; leave final approval and final approved hash blank until that review.

### PPL-Q-GAP2-IV-16
- ACS mapping: `PA.IV.A.R5, PA.IV.C.R5, PA.IV.E.R5` (identity verified in FAA-S-ACS-6C).
- Correction / unresolved CFI question: Do not state that VX always maximizes obstacle clearance; require manufacturer performance data, density-altitude/wind/weight assumptions, abort point, and CFI review of turn-away wording.
- Required disposition: CFI review against the intended aircraft POH/AFM, current FAA publication revisions, scenario assumptions, and instructional sequencing; leave final approval and final approved hash blank until that review.

### PPL-Q-GAP2-IV-23
- ACS mapping: `PA.IV.B.R2b, PA.IV.D.R2b, PA.IV.F.R2b, PA.IV.M.R2b` (identity verified in FAA-S-ACS-6C).
- Correction / unresolved CFI question: Keep go-around as the safe disposition but make power, pitch, configuration, and reporting aircraft-/airport-specific; distinguish windshear escape guidance from ordinary approach correction.
- Required disposition: CFI review against the intended aircraft POH/AFM, current FAA publication revisions, scenario assumptions, and instructional sequencing; leave final approval and final approved hash blank until that review.

### PPL-Q-GAP2-IV-29
- ACS mapping: `PA.IV.B.R3b, PA.IV.D.R3b, PA.IV.F.R3b, PA.IV.M.R3b` (identity verified in FAA-S-ACS-6C).
- Correction / unresolved CFI question: LAHSO acceptance/decline and rejected landing language requires current AIM section and airport-specific available landing distance; remove broad claims about student/unfamiliar pilots unless directly sourced.
- Required disposition: CFI review against the intended aircraft POH/AFM, current FAA publication revisions, scenario assumptions, and instructional sequencing; leave final approval and final approved hash blank until that review.

### PPL-Q-GAP2-IV-36
- ACS mapping: `PA.IV.M.R8, PA.IV.M.R9` (identity verified in FAA-S-ACS-6C).
- Correction / unresolved CFI question: Retain timely go-around and alignment/stability concerns; remove universal slip/gear-damage causal language and require POH/AFM configuration guidance plus CFI review of low-altitude decision criteria.
- Required disposition: CFI review against the intended aircraft POH/AFM, current FAA publication revisions, scenario assumptions, and instructional sequencing; leave final approval and final approved hash blank until that review.

### PPL-Q-GAP2-V-03
- ACS mapping: `PA.V.A.R3, PA.V.A.R5` (identity verified in FAA-S-ACS-6C).
- Correction / unresolved CFI question: Correct the 45-degree/60-degree numeric inconsistency and avoid universal slip claims; retain load factor, coordination, stall/spin risk and low-altitude avoidance with exact AFH/POH support.
- Required disposition: CFI review against the intended aircraft POH/AFM, current FAA publication revisions, scenario assumptions, and instructional sequencing; leave final approval and final approved hash blank until that review.

### PPL-Q-GAP2-V-07
- ACS mapping: `PA.V.B.R3, PA.V.B.R5` (identity verified in FAA-S-ACS-6C).
- Correction / unresolved CFI question: Keep coordinated-flight and go-around prevention; avoid asserting rudder-alone correction as a universal mechanism and require aircraft-neutral phrasing tied to ACS risk items.
- Required disposition: CFI review against the intended aircraft POH/AFM, current FAA publication revisions, scenario assumptions, and instructional sequencing; leave final approval and final approved hash blank until that review.

### PPL-Q-GAP2-VII-04
- ACS mapping: `PA.VII.B.K3, PA.VII.B.R1` (identity verified in FAA-S-ACS-6C).
- Correction / unresolved CFI question: Align the item to ACS PA.VII.B.K3/R1: clarify power-off stall prevention without prescribing best-glide values or universal warning response; require POH/AFM and CFI verification.
- Required disposition: CFI review against the intended aircraft POH/AFM, current FAA publication revisions, scenario assumptions, and instructional sequencing; leave final approval and final approved hash blank until that review.

## Source limitations

- Direct FAA ACS PDF retrieval succeeded and its text was inspected. The ACS itself repeatedly points to POH/AFM and FAA references; it does not validate aircraft-specific speeds, configurations, recovery procedures, or performance claims in these records.
- The prior source labels are preserved in each original record. This report adds only the verified FAA-S-ACS-6C mapping basis and does not convert URL reachability into source-content verification.
- No source package for a training aircraft make/model, POH/AFM revision, Chart Supplement airport data, or current eCFR excerpts was available in the repository.

