# Activation Checklist — APEX-ACS-024

Status: **blocked / not activated**. Owner authorization is required for every state-changing step.

## Before release

- [ ] FAA/CFI/technical review completed for all 286 manifest rows; each decision recorded.
- [ ] Revisions, if any, created as new versions with regenerated hashes and source references.
- [ ] Automated checks rerun: 286 expected rows, unique keys, valid hashes, non-empty sources, valid FAA-S-ACS-6C prefixes, no unintended statuses.
- [ ] Confirm Private product metadata remains `FAA-S-ACS-6C`; Instrument and Commercial remain `is_public=false`.
- [ ] Review exact release SQL/API payload, explicitly scoped to approved Private Pilot rows/product.
- [ ] Confirm existing Checkride Prep entitlement and membership behavior with local tests and code review.

## Authorized activation sequence (future work)

- [ ] Owner explicitly approves content status transitions; never approve automatically.
- [ ] Publish approved Private Pilot content/product through the reviewed auditable path.
- [ ] Read back exact target rows and product state; verify no draft rows are served and no instrument/commercial state changed.
- [ ] Verify `checkride:private_airplane` resolution for eligible members; denial for anonymous, expired/revoked, and cross-account users.
- [ ] Verify standalone/historical Checkride Prep access remains intact.
- [ ] Verify student endpoint returns only approved Private Pilot content with the existing response shape.
- [ ] Record monitoring and rollback evidence; rollback by disabling/unpublishing, not destructive deletion.

## Explicit non-actions

- [ ] Do not modify production during this review.
- [ ] Do not merge, deploy, enable billing, change enrollment, or activate Instrument/Commercial.
