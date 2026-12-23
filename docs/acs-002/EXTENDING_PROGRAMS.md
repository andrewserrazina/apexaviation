# Extending ACS-002 to other programs

Private Pilot Airplane (`private_airplane`, FAA-S-ACS-6C) is the first integrated program. Instrument (`instrument_airplane`) and Commercial (`commercial_asel`) already load through the same model. Their coverage reports are in `coverage/`.

## Adding an ACS-based program

1. **Official data.** Add the parsed ACS JSON under `content/checkride-prep/<program>/` in the existing `acs` format (official wording only, unchanged). Register a lazy import in `portal/src/lib/acs/loadAcs.js`.
2. **Publication.** Add an entry to `PROGRAMS` / `PUBLICATIONS` in `portal/src/lib/acs/publications.js`. Give it the publication identifier, the two-letter code prefix, and the class filter for Tasks that do not apply to the aircraft class.
3. **Apex content.** Author questions, scenarios, oral flows and `element_guides` with `acs` code arrays. They enter as `draft` and go through the existing `review_checkride_content` workflow. Run `node scripts/checkride/validate.mjs`.
4. **Resources.** Map Ground School modules and Systems Labs in `content/acs-resources/<program>.json`. Map at Task level unless a resource really covers one element.
5. **Coverage.** Run `node scripts/acs/coverage_report.mjs <program> > docs/acs-002/coverage/<program>.md`.
6. **Release.** The program stays admin-only until a `checkride_products` row is set `is_public` and `ACS_EXPLORER_PUBLIC` is set. Both are owner decisions.

## PTS-based programs (CFI, CFII, MEI)

These programs are listed with `publication: null` and a TODO. Practical Test Standards have no K/R/S element codes, so `identifiers.js` cannot parse them. A PTS program needs:

- its own identifier scheme, for example `FI.<area>.<task>.<objective>`;
- a parser registered next to `parseAcsCode`;
- a confirmed current FAA publication.

Do not invent codes or references. Leave the program `planned` until the owner confirms the source publication.
