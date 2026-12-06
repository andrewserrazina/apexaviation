# Systems Lab v0.2: deployment and rollback plan

**Not executed. Every step below needs explicit owner approval at the time.** Production deploy happens by merging
to `main` (Cloudflare Pages builds `site/`); database changes are separate and manual.

## Order

1. **Preview review** (no production effect): Cloudflare Pages preview of `claude/systems-lab-v0.2`
   (`*.pages.dev`, DRAFT modes visible). Instructor and owner review; physical-device check.
2. **Merge the website PR** (owner). Safe before v172: knowledge checks and lab views keep saving; lesson
   position is kept locally; scenario attempts are not saved (Diagnose is DRAFT and hidden in production anyway).
3. **Apply v172** (owner, via the usual migration path). Additive; re-runnable; no downtime. Afterwards verify with
   read-only checks: the two new columns, the widened `attempt_type` check, the unique index.
4. **Promote content** (owner, after instructor sign-off): change mode status in `content/labs.json`
   (`diagnose: draft → released`) in a small follow-up PR.
5. **APOS PR** merge (owner): tests and documentation only.

## Verification after each step

| Step | Check |
|---|---|
| 2 | `/systems-lab/` loads signed-in; portal menu opens it; pitot lab Explore/Learn/Check work; engine lab not linked; no console errors |
| 3 | A test member completes a lesson step and a scenario on a preview host against production data only with owner consent; otherwise rely on the PGlite record |
| 4 | Diagnose tab visible in production for the promoted lab only |

## Rollback

| Change | Rollback | Data impact |
|---|---|---|
| Website | Revert the merge commit on `main` (Cloudflare redeploys) or roll back the Pages deployment | None; rows stay valid |
| v172 | Normally leave in place (additive; old code ignores new columns). If removal is required: drop the unique index and the two check constraints, restore `attempt_type in ('knowledge_check')` **only after deleting diagnostic rows**, drop the four columns | Deleting diagnostic rows loses those self-check attempts; needs owner approval |
| Content promotion | Set the mode back to `draft` | None |

## Not included

No entitlement, pricing or readiness change; no edge-function deploy; no production data edits.
