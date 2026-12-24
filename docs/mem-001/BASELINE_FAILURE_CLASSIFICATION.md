# APEX-MEM-001 baseline failure classification

**Scope:** local diagnostic only. No production data, migration, deployment, or scheduler action.

## Evidence

The earlier full portal run reported 2,255 passed and 7 failures across 5 files. The failures were outside the membership change set. The current full rerun on head `8e72b08` reports 2,261 passed and 1 failure. A targeted rerun of the previously implicated families passed **79/79** across six files.

## Classification

| Failure family from the earlier run | Classification | Evidence / disposition |
|---|---|---|
| `centralTexasConversionSprint.test.js` CRLF-sensitive assertion | Deterministic pre-existing test portability defect | The SQL contains the expected text with CRLF line endings; the test searches for an LF-only boundary. It is unrelated to membership. Normalize the fixture in a separate maintenance change or make the assertion line-ending agnostic. Do not alter v194 production SQL for this release. |
| Analytics inventory/exclusion failures | Transient or baseline test-harness failure, not membership-related | The targeted analytics files passed 79-file family rerun: `analyticsEventsIngestion.pglite.test.js`, `analyticsExclusions.pglite.test.js`, `analyticsRetention.pglite.test.js`, and `analyticsWriterInventory.test.js`. No membership files or shared entitlement files changed in this diagnostic. |
| Instructor-compensation PGlite hook timeouts | Transient resource/contention failure, not membership-related | `instructorCompMaintenance.pglite.test.js` passed in the targeted rerun. The earlier failure was a timeout, not an assertion against membership behavior. Re-run serially or with increased isolation before treating it as a product defect. |
| Lab evidence isolation timeout | Transient isolation/parallel-run failure, not membership-related | `labEvidenceIsolation.test.js` passed in the targeted rerun. Preserve its isolation contract; do not relax the test or mix it with membership fixtures. |

## Release interpretation

- Membership focused acceptance remains green.
- The one remaining full-suite failure is a pre-existing CRLF-sensitive test defect.
- The six other failures from the earlier run did not reproduce in targeted reruns and are classified as baseline/flaky harness issues pending separate maintenance.
- No baseline failure authorizes changing membership behavior, migration v197, ACS work, or production data.
