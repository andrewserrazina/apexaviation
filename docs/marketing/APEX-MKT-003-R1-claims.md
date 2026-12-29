# APEX-MKT-003-R1: website claim audit (2026-12-25)

Method: read-only. Production pages fetched over HTTP, the repository read, and three read-only `SELECT` counts on the production database (no writes, no personal data read).

| # | Claim | Finding | Action in this PR |
|---|---|---|---|
| 1 | `/apex-advantage` said Systems Lab includes "the Pitot-Static and O-360 Engine labs on the web" | The two pages disagree and **the Systems Lab marketing page looks stale, not the main page**. Production `labs.json` marks Lab 002 `released`, `/systems-lab/o360-engine` exists behind the member login (an anonymous visit redirects to sign-in), and the O-360 Diagnose content records an approval (`docs/systems-lab-v0.2/SL001_APPROVAL_RECORD.json`: CFI/CFII technical review 2026-12-19, owner attestation, "approve_with_owner_exception"). Meanwhile `/apex-advantage-systems-lab` still says "In technical review" and "Preview not yet available". | Copy now says "starting with the Pitot-Static lab", the one lab both pages agree is released. Once the owner confirms Lab 002 is released, update the Systems Lab page and the main page can name it again. |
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

## Read-only exposure audit (2026-12-25)
- Sign-in is enforced on the lab pages: `/systems-lab/`, `/systems-lab/pitot-static` and `/systems-lab/o360-engine` all redirect anonymous visitors to the member login.
- The static files behind them are **publicly fetchable without login** (HTTP 200): O-360 app and 3-D code, O-360 lesson and Diagnose JSON, both O-360 package manifests, and `pitot-static-diagnose.json`. The Pitot-Static Diagnose file is marked "Draft for instructor review... shown only on preview builds", so draft teaching content is readable by URL even though no UI shows it. This is the exposure described in Release A (the production artifact is meant to leave these files out).
- Impact: low (educational content, no secrets found in the files checked) but it contradicts the release gate. Fix belongs in the Release A packaging work.

## Owner decisions (not changed here)
1. Confirm Lab 002 is released and update `/apex-advantage-systems-lab` (currently "In technical review"), then restore O-360 mentions if wanted. Until then do not mention O-360 in advertising.
2. Decide whether the draft Pitot-Static Diagnose JSON should be removed from production (Release A packaging).
3. Recapture `ModelAnswer` and `QuestionsLibrary`.
4. Show real testimonials or results only once consent exists; currently there are none.

## Systems Lab public draft assets: findings and proposed remediation (R3)
Findings (production, anonymous HTTP GET, 2026-12-25). The repository's own production packager (`npm run build:systems-lab`, channel production) is designed to leave out exactly three files. All three are currently served by production with HTTP 200:
1. `systems-lab/content/pitot-static-diagnose.json`: status `draft`, "Draft for instructor review... shown only on preview builds".
2. `systems-lab/content/o360-four-stroke-diagnose.json`: the earlier (0.2.0) O-360 Diagnose file, superseded by `o360-engine-diagnose.json`.
3. `systems-lab/packages/o360-engine/0.1.1/manifest.json`: an older package manifest (0.1.2 is current).
The released O-360 files and Pitot-Static lab files are also fetchable by URL, but those are meant to be served to signed-in members. Only the lab pages themselves enforce login; the static files do not. No credentials or personal data were found in the three files (checked by structure and status fields, not a full read of all content).

Likely cause (to confirm in the Cloudflare project settings, which I cannot see): production appears to serve `site/` as-is instead of the packaged `dist/` output, which is why the packager's exclusions do not apply. This is the same gap that blocked Release A.

Proposed narrow remediation, in order of preference:
- **A. Deployment setting (no code):** set the production build command to `npm run build` with output directory `dist` (the repository already defines this and CI builds it). Verify after deploy that the three URLs above return 404 and that `/systems-lab/pitot-static` still loads for a signed-in member. Do not make this change until Release A's remaining NO-GO items are cleared.
- **B. Code, if A is not possible:** add three exact-path rules to `site/_redirects` returning 404 for the files above. It leaves every released file untouched and is reversible. It does not remove the root cause.
Not recommended: gating the static JSON behind login (it would break the lab's anonymous data fetches and is a larger change), or deleting the files from the repository (breaks preview builds).
This PR makes none of these changes, per the owner's instruction not to alter production access controls.
