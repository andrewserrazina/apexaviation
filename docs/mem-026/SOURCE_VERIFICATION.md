# APEX-ACS-026 Source Verification

Checked 2026-12-26 from the documentation worktree. These checks establish URL reachability/identity only; they do not establish item-level FAA accuracy, aircraft applicability, or CFI approval.

## Authoritative sources

| Source | URL | Check | Use / limitation |
|---|---|---|---|
| Private Pilot Airplane ACS, FAA-S-ACS-6C | https://www.faa.gov/training_testing/testing/acs/private_airplane_acs_6.pdf | Direct HTTP fetch returned 200, PDF | ACS-code mapping baseline; not a substitute for aircraft manuals. |
| FAA Pilot's Handbook of Aeronautical Knowledge | https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/phak | Direct HTTP fetch returned 200 | General knowledge only; not aircraft-specific limitations. |
| FAA Airplane Flying Handbook | https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/airplane_handbook | Direct HTTP fetch returned 200 | General maneuver/technique context; aircraft procedures remain manual-dependent. |
| FAA Aeronautical Information Manual | https://www.faa.gov/air_traffic/publications/aim_html/ | Direct HTTP fetch returned 200 | Revision-sensitive; verify current edition/change at human review time. |
| 14 CFR Part 91, eCFR | https://www.ecfr.gov/current/title-14/chapter-I/subchapter-F/part-91 | Endpoint redirected to `unblock.federalregister.gov` in this environment | Current regulatory verification was not independently completed here; CFI must re-check exact sections. |
| 14 CFR Part 61, eCFR | https://www.ecfr.gov/current/title-14/chapter-I/subchapter-D/part-61 | Endpoint redirected to `unblock.federalregister.gov` in this environment | Same limitation; do not treat this packet as a currentness certification. |
| 49 CFR Part 830, eCFR | https://www.ecfr.gov/current/title-49/subtitle-B/chapter-VIII/part-830 | Endpoint redirected to `unblock.federalregister.gov` in this environment | Use for applicable accident/incident reporting claims only after direct current-section review. |

## Export and aircraft-data limitations

- `ITEM_REVIEW_LEDGER.json` preserves source labels and complete original item bodies, but not source snapshots, page excerpts, revision dates, or aircraft make/model POH/AFM documents.
- No aircraft-specific data, performance numbers, limitations, or procedures were invented or inserted.
- AIM, ACS, handbook, eCFR, NOTAM, Chart Supplement, and aircraft-manual currentness must be checked at CFI review time.
- No CFI, DPE, FAA, legal, or technical approval was performed or implied.
