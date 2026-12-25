# APEX-MEM-013 Recovery Risk Exception

- **Scope:** v198 checkout-reservation migration and disabled-mode membership deployment only.
- **Owner decision:** The owner explicitly accepts proceeding without a verified production backup, PITR recovery point, or isolated restore rehearsal.
- **Excluded:** This exception does not authorize unrelated database changes, live charges, public membership activation, scheduler activation, or billing changes.
- **Migration:** `20261225020000_v198_membership_checkout_reservations.sql`
- **Migration SHA-256:** `f476de8fcbdef3ac44785ee3035116292ba3220fad91764cb2b85b875a8d1304`
- **Recovery consequence:** If the migration fails or causes an unforeseen production issue, no independently verified point-in-time restore has been established. Forward recovery and operator assessment are required; the v197 rollback must not be used for v198.
- **Required controls:** Recheck the migration ledger and schema before application; apply only v198; stop on any preflight or post-migration verification failure; do not automatically execute rollback SQL; keep all membership, billing, and scheduler flags disabled.
- **Expiration:** This exception ends after the APEX-MEM-013 migration and disabled-mode deployment window. It does not carry forward to later migrations or public activation.
