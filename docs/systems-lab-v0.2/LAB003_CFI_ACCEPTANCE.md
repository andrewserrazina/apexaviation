# LAB003 CFI acceptance packet

**Status: PENDING. Nothing below has been reviewed or accepted.** Only a qualified CFI completes it. A test pass or an
AI comparison with source text is not a CFI review.

## Reviewer

| Name | CFI certificate and ratings | Date | Commit reviewed |
|---|---|---|---|
| | | | |

## Before you start

1. Run `node review-artifacts/sl003/serve.mjs` and open `http://127.0.0.1:4173/systems-lab/carburetion`.
2. Open the FAA sources from faa.gov. `LAB003_SOURCE_REGISTER.md` maps each claim to a page and says where support is
   partial or missing.

## Decisions needed (from the register)

| # | Question | Accept | Change | Note |
|---|---|---|---|---|
| 1 | Fuel inlet drawn at the top of the float chamber; PHAK 7-8 describes an opening at the bottom | | | |
| 2 | A very rich mixture does not run rough in the model; PHAK 7-9 says it can | | | |
| 3 | "Commonly a shroud around the exhaust" was not found in the inspected extracts | | | |
| 4 | "A leaking needle is a real fault type" (Diagnose 3) was not found in the inspected extracts | | | |
| 5 | Lesson step title "Ice builds without warning" | | | |
| 6 | Omissions listed at the end of the register, especially full heat held until power returns | | | |
| 7 | Severe icing stops the engine in about half a minute of model time; timing is invented | | | |
| 8 | Fixed-pitch RPM is taught; constant-speed manifold pressure is not | | | |

## Behaviour to try (Explore, unless noted)

| # | Do this | Expected in the model | Accept | Change |
|---|---|---|---|---|
| B1 | Move throttle from idle to full | Airflow and fuel flow rise; float settles slightly lower; needle opens further | | |
| B2 | Mixture to idle cutoff | Engine stops and stays stopped until Reset | | |
| B3 | High altitude, mixture full rich | Rich side | | |
| B4 | Carburetor heat in dry air | RPM falls and stays lower; air source heated | | |
| B5 | Very humid cool air, wait about 10 seconds | Ice forms; RPM trend falls | | |
| B6 | Then carburetor heat | Rough, RPM falls further, may later rise as ice clears | | |
| B7 | Same ice at idle, then heat | Heat may not keep up; engine can still stop | | |
| B8 | Wait about 40 seconds without heat | Engine stops; heat does not restart it | | |

## Content review

| Area | Accept | Change | Note |
|---|---|---|---|
| Part names, functions and "watch for" text | | | |
| Status messages and icing risk text | | | |
| Learn, 8 steps | | | |
| Check, 7 questions and feedback | | | |
| Diagnose, 4 scenarios, feedback and debriefs | | | |
| 3-D and diagram drawings, labels and animation | | | |
| Disclaimer and non-procedural framing on every tab | | | |
| ACS mapping PA.I.G and PA.IX.C, sub-elements | | | |
| Compatibility with the training aircraft's POH/AFM | | | |

## Outcome

- [ ] Accept as is
- [ ] Accept after the changes noted
- [ ] Reject

Signature:

## Separate gate: owner

Visual acceptance and release authorization are the owner's and are **not** given by a CFI signature.
