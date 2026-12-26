# APEX-ACS-025 Verified Sources

Retrieved/checked: 2026-12-26. These checks establish source availability and identity only; they do not validate every instructional claim in the 286 items.

| Source | Authority / check | Use and limitation |
|---|---|---|
| [FAA Airman Certification Standards index](https://www.faa.gov/training_testing/testing/acs) | Official FAA page reachable; page contains `FAA-S-ACS-6C`. The current index identifies the Private Pilot for Airplane Category ACS. | Use as the FAA ACS index; re-check the page and linked PDF at release time. |
| [FAA-S-ACS-6C PDF](https://www.faa.gov/training_testing/testing/acs/private_airplane_acs_6.pdf) | Official FAA PDF URL identified as Private Pilot for Airplane Category ACS, November 2023. | Governs ACS mapping review; no line-by-line semantic comparison was performed here. |
| [eCFR 14 CFR Part 61, Subpart E](https://www.ecfr.gov/current/title-14/chapter-I/subchapter-D/part-61/subpart-E) | Official current eCFR endpoint. | Verify private-pilot eligibility/certification claims at human review time. |
| [eCFR 14 CFR Part 91](https://www.ecfr.gov/current/title-14/chapter-I/subchapter-F/part-91) | Official current eCFR endpoint. | Verify operating-rule claims item by item. |
| [FAA Aeronautical Information Manual](https://www.faa.gov/air_traffic/publications/aim_html) | Official FAA page reachable; reports Effective 1/22/26, Change 2. | AIM content is revision-sensitive; include applicable current edition/change. |
| [FAA Pilot’s Handbook of Aeronautical Knowledge](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/phak) | Official FAA handbook page identified for FAA-H-8083-25C and addendum references. | Supports general knowledge, not aircraft-specific limitations or regulatory supersession. |

## Source limitations

- The web extractor backend could not retrieve page bodies; availability checks used official URLs plus search results and direct HTTP fetches for FAA ACS/AIM pages.
- The Supabase export contains source labels but not underlying document snapshots, page excerpts, revision dates, or aircraft model manuals.
- No human CFI, DPE, FAA, legal, or technical sign-off was performed.
