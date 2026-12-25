# APEX-MKT-003-R1: website claim audit (2026-12-25)

Method: read-only. Production pages fetched over HTTP, the repository read, and three read-only `SELECT` counts on the production database (no writes, no personal data read).

| # | Claim | Finding | Action in this PR |
|---|---|---|---|
| 1 | `/apex-advantage` said Systems Lab includes "the Pitot-Static and O-360 Engine labs on the web" | `/apex-advantage-systems-lab` lists Lab 002 "Inside the Engine" as *In technical review*, "before release". But `site/systems-lab/content/labs.json` (on main, and served by production) marks it `released`, and `https://apexaviationtx.com/systems-lab/o360-engine` returns 200, as do the O-360 and Pitot-Static *Diagnose* JSON files. The registry says its statuses are navigation gates, not instructor approvals. So the lab is **reachable by URL while instructor approval is unconfirmed**. This matches the packaging problem in `docs/release/RELEASE_A_READINESS.md`. | Copy now says "starting with the Pitot-Static lab". The hub, registry and packaging are **not** changed (owner decision, below). |
| 2 | "See real students, real checkride pass results" (Success Wall card) | `portal_checkride_results` holds **0 rows, 0 passed**. The claim is currently unsupported. | Reworded to describe the feature: students can share their own milestone. |
| 2b | Logged-in portal Success Wall header: "Recent students who passed. Real Apex Advantage students, real checkrides. You're next." | Same: no results exist. | Header neutralised ("Results that students choose to share appear here"). The testimonials block under it was not audited. |
| 3 | "300+" questions vs 256 in a screenshot | `dpe_questions` holds **400 Private Pilot** questions (158 scenario-type) and 64 Instrument. "300+" is true. The 256 in `QuestionsLibrary` is a stale screenshot. | No copy change. Recommend recapturing `QuestionsLibrary` (used on `checkride-prep` and `index`). "400+" is supportable today, but "300+" will not need re-editing as the bank changes. |
| 4 | `ModelAnswer.png/.webp` (used twice on `checkride-prep`) | The image shows an outdated answer: "hold at least a third-class medical certificate (or qualify under BasicMed)" as an eligibility requirement, and "age and medical" as the usual omission. The production question (`elig-1`) has **already been revised** to: 17, English, already hold a student/sport/recreational certificate, endorsements and knowledge test, 61.109 experience, practical test, and "Medical qualification is handled separately". The marketing image contradicts the shipped product. | Not changed: a correct image needs a fresh capture from the paid app, which this task cannot do. **Recapture before ads send traffic to `checkride-prep`.** |

## FAA basis for item 4 (owner/CFI to verify)
- **14 CFR 61.103**, eligibility for a private pilot certificate: at least 17; read, speak, write and understand English; hold a student, sport or recreational pilot certificate (with exceptions); knowledge test with instructor endorsement; flight training and endorsement for the practical test; aeronautical experience under 61.109; pass the practical test. A medical certificate is not in that list.
- **14 CFR 61.23**, medical certificates: governs when one is required to exercise pilot privileges (for example solo flight). It is an operating question, not certificate eligibility.
- **14 CFR 61.113(i)**, BasicMed: an alternative to holding a medical for certain private-pilot operations, with its own conditions. It is not a route to the certificate and does not belong in an eligibility answer.
- FAA-S-ACS-6C, Private Pilot Airplane, Area I Task A, Pilot Qualifications.
- eCFR text could not be retrieved here, so these summaries are from memory and **must be checked against eCFR** before anyone quotes them.

## Owner decisions (not changed here)
1. **O-360 exposure:** record instructor approval and update the Systems Lab page to "Released", or restrict the lab (Release A packaging). Until then, do not mention O-360 in advertising. Production also serves Diagnose content that the Systems Lab page calls not yet deployed.
2. Recapture `ModelAnswer` and `QuestionsLibrary`.
3. Show real testimonials or results only once consent exists; currently there are none.
