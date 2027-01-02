# Systems Lab production standard

Canonical standard for producing a Systems Lab. Owner directive, recorded 2027-01-02: **every future mechanical
Systems Lab includes Blender from initial specification through acceptance, and this includes LAB005.**

This is a requirements document. It approves nothing, releases nothing and changes no lab's status.

## 1. Applicability

| Labs | Applies? |
|---|---|
| LAB005 (Aircraft Fuel Systems) | Yes |
| Every later mechanical lab | Yes |
| LAB001, LAB002 (released) | No. Nothing here reopens, re-exports or re-gates them |
| LAB003, LAB004 (in progress on their own branches) | Not changed by this document. Whether they adopt it is an owner decision |

A lab is **mechanical** when it teaches how physical parts move, fit, flow or fail. If that is unclear for a
planned lab, the owner decides at specification time, and the decision is recorded in the lab's spec. The default
is that Blender is required.

## 2. Companion files

| File | Use |
|---|---|
| [templates/BLENDER_APOS_PRODUCTION_STANDARD.md](templates/BLENDER_APOS_PRODUCTION_STANDARD.md) | Blender/APOS requirements, copied into each lab's spec |
| [templates/blender-asset-manifest.template.json](templates/blender-asset-manifest.template.json) | Asset provenance, moving parts, cutaways, web budgets |
| [templates/acceptance-checklist.template.json](templates/acceptance-checklist.template.json) | Machine-readable gates and evidence |
| [lab005/PREPRODUCTION.md](lab005/PREPRODUCTION.md) | LAB005 preproduction requirements |

Existing architecture and delivery rules still apply: [../SYSTEMS_LAB.md](../SYSTEMS_LAB.md) (APOS is the source
of truth; premium delivery boundary) and [../systems-lab-v0.2/LEARNING_FRAMEWORK.md](../systems-lab-v0.2/LEARNING_FRAMEWORK.md)
(modes, mastery, accessibility design rules).

## 3. Stages and gates

Blender has a required deliverable at every stage. A gate passes only with linked evidence and a named approver.
Gates are passed in order.

| Gate | Stage | Blender deliverable | Approver |
|---|---|---|---|
| G0 | Specification | Blender scope in the spec: part list, moving parts, cutaway views, fallback plan, budgets | Owner |
| G1 | Sources and facts | Reference register covering every modelled part and motion | Reviewer |
| G2 | Blockout | Versioned `.blend` blockout with final part names and hierarchy; draft export | Reviewer |
| G3 | Model and motion | Final geometry, pivots, animations and cutaways; APOS model and tests | Reviewer |
| G4 | Export and optimization | Deterministic export of optimized web assets with a completed manifest | Reviewer |
| G5 | Web integration | Lab loads the exported assets; accessibility fallback works; browser evidence captured | Reviewer |
| G6 | Instructor technical review | Review of the exported model as students see it | Instructor |
| G7 | Release acceptance | All evidence complete and tied to the released file hashes | Owner |

## 4. Rules

- No value, part, dimension or motion is invented. Each is **sourced**, or labelled **educational** or
  **representative**. Unknown values stay unknown.
- Software does not record instructor or owner approval on a person's behalf.
- A changed asset gets a new package version. Released package versions are immutable.
- Any change to a `.blend`, export script or optimizer setting reopens G4 and every later gate.
- Aircraft-specific claims need owner confirmation of the aircraft's equipment and the matching approved
  documents. N3939K remains conditional (see the [roadmap](../systems-lab-v0.2/PRODUCT_ROADMAP.md)).
- Passing G7 records acceptance only. Merge, migration, deployment, entitlement and registry changes each need
  their own authorization.
