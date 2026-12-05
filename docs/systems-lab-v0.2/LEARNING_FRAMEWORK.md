# Systems Lab v0.2: learning framework

One framework for every lab, extending the v0.1 tabs rather than replacing them.

## Modes

| Mode | Purpose | Student action | Evidence produced |
|---|---|---|---|
| Explore | Free play with the model | Change state, select parts, move the crank / fly the airplane | Exposure (lab view row) |
| Learn | Guided, ordered explanation | Step through 8 steps with objectives; resumes where left | Completion (lesson row, sticky) |
| Check | Knowledge self-check | Answer 6–7 questions, see explanations | Knowledge (attempt row, `knowledge_check`) |
| Diagnose | Interpret evidence | Read the setup and observations, choose the best explanation, read the debrief | Application (attempt row, `diagnostic_scenario`, needs v169) |

Pitot-static also keeps its "Aircraft" tab (3-D aircraft tour). Old URL hashes (`#lab`, `#guided`, `#quiz`) still work.

## Mastery levels (shown on the hub; never ACS evidence)

| Level | Reached when |
|---|---|
| Exposure | Lab opened while signed in |
| Completion | Last Learn step reached (sticky; going back does not undo it) |
| Knowledge | A Check attempt passed |
| Application | Reported as a count: scenarios attempted, and scenarios "interpreted" (an attempt with every step answered "best"), out of those available |

Levels are computed in `progress.js` `learningLevels()` from the rows the member already owns. They are
self-checks scored in the browser: they never write `task_evidence` and never change checkride readiness.

## Release gating per mode

`labs.json` gives each lab and each mode a status. `released` is shown everywhere; `candidate` is shown on
production only when the lab is released; `draft` is shown only on preview hosts. v0.2 state: pitot Explore,
Learn, Check released, Diagnose draft; engine lab candidate (not linked on production), Diagnose draft.

## Shared schemas

`apex.systems-lab-registry/1` (labs.json) and `apex.systems-lab-diagnose/1` (scenario files). Both are validated
in unit tests; every machine-checkable observation in a simulated scenario is verified against the simulator.

## Design rules

Navy #0B1F3A and gold #F4B400 from the existing lab stylesheet; existing fonts only; no new components outside
`site/systems-lab`; every interactive control is keyboard operable and at least 36 px tall; reduced motion
disables autoplay; a text alternative replaces 3-D when WebGL is unavailable.
