# APEX-ACS-031 Version-Locked Candidate Manifest

## Selected candidate

`CORRECTED_9_PLUS_ORIGINAL_277` selects the nine proposed correction hashes from PR #472 and the original hashes for the other 277 items from PR #471. The manifest is version `1`, contains exactly 286 Private Pilot items, and preserves original/proposed hashes for every row.

- Certificate: `private_airplane`
- Product: Private Pilot ACS Mastery
- ACS: FAA-S-ACS-6C
- Manifest SHA-256: `22f69081ccce4a43b263134f4ad512cedc0458257079b4513287420301675aa4`
- Source PRs: #471, #472, #473
- Production writes/publication/billing: forbidden
- Instrument and Commercial: excluded and unreleased
- Final CFI approval: **PENDING** for all nine corrected records; no approval is fabricated

## Release gate

This is a non-production candidate only. The release path must require the exact manifest item key, UUID, version, selected content hash, `status = approved`, Private Pilot certificate/product scope, and explicit final CFI approval before any publication or `is_public` change. Until those facts are recorded, GO/NO-GO is **NO-GO**.
