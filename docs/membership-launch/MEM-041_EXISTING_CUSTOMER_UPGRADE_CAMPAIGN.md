# MEM-041 — Existing-customer upgrade campaign

**Status: UNPUBLISHED / DRAFT FOR APPROVAL.** No audience was queried, no customer PII was accessed, and no email or message was sent or scheduled.

## Objective

Offer Apex Advantage membership as an additive option to existing customers while preserving every historical standalone purchase. This package defines aggregate segment logic and copy for review; it does not create a broadcast, snapshot, or send job.

## Segment design (aggregate-only)

The campaign owner should use an approved, privacy-safe audience builder and expose only counts and suppression results to this workstream.

| Segment | Inclusion concept | Message treatment | Suppression |
|---|---|---|---|
| `E1_STANDALONE_PURCHASER` | Customer has a verified historical standalone purchase and no active membership | Primary upgrade message; emphasize additive membership and $19.99/month | Marketing opt-out, invalid/absent consent, active member, unresolved account state |
| `E2_MULTI_STANDALONE_PURCHASER` | Customer has two or more verified standalone purchases and no active membership | Same message, with “one place to review eligible released resources” only if catalog is approved | Same as E1; do not infer product entitlements from email behavior |
| `E3_ACTIVE_MEMBER` | Active membership | Exclude from upgrade acquisition campaign; use only approved service/billing communications | Exclude from promotional upgrade copy |
| `E4_STANDALONE_STATUS_UNKNOWN` | Account or purchase state cannot be verified | Exclude; route to support/account review | Never guess from a click, email address, or social identity |
| `E5_REFUNDED_OR_DISPUTED` | Historical purchase exists but current financial state is unresolved/refunded/disputed | Exclude until owner-approved status resolution | No entitlement or billing claim |

**Important:** Do not include a person in E1/E2 based only on a lead, readiness assessment, site visit, social interaction, or email-domain inference. A verified purchase state is required outside this package.

## Recommended campaign controls

- One approval snapshot, one reviewable recipient count, and one final suppression count before any send.
- Suppress active members and anyone opted out of marketing.
- Use existing lifecycle email consent, deduplication, cooldown, and unsubscribe controls if the owner later authorizes implementation; do not bypass them with a separate sender.
- Do not send to a test or internal address until the owner explicitly authorizes a test-send procedure.
- One campaign touch is sufficient for the initial review; no automated follow-up is authorized here.

## Draft email — E1/E2

**Subject:** An additional way to access Apex training resources

**Preheader:** Apex Advantage membership is $19.99/month.

> If you have purchased an Apex digital training product before, that purchase remains yours. Apex Advantage is a separate, optional membership at **$19.99/month** for access to approved, released digital training resources.
>
> Membership does not replace or revoke a historical standalone purchase. It also does not represent flight hours, aircraft rental, instructor time, or personalized flight instruction as included.
>
> Review the current membership details here: **[OWNER-APPROVED MEMBERSHIP URL]**
>
> If you have an account or billing question, please use the support route on that page. Do not reply with payment details or passwords.

**CTA:** `Review membership details`

The URL is intentionally a placeholder until MEM-036 supplies the approved destination and copy.

## Draft short message / DM handoff

> You can keep your existing standalone Apex purchase. Apex Advantage is an optional **$19.99/month** membership for approved, released digital training resources. Review the current details here: **[OWNER-APPROVED MEMBERSHIP URL]**

Do not send this short message through a social automation to an account-specific customer unless platform identity, consent, and suppression status are approved.

## Entitlement-safe wording rules

Use:

- “additional, optional membership”;
- “historical standalone purchases remain yours”;
- “approved, released digital training resources”;
- “$19.99/month.”

Do not use:

- “upgrade your purchase” when it could imply the old purchase is replaced;
- “everything forever,” “lifetime,” “free trial,” “discount,” “save,” or “founding price”;
- “all products included” until the owner-approved eligible catalog is attached;
- “you already have access” or “you are not entitled” without an authoritative account-level check;
- claims about flight training, aircraft, instructor time, or personalized services being included.

## Measurement and review output

Before any send, the review packet must show aggregate values only:

- eligible count by E1/E2;
- active-member suppression count;
- marketing-opt-out suppression count;
- unknown/refunded/disputed suppression count;
- duplicate/contactability suppression count;
- final approved recipient count;
- UTM campaign identifier and destination URL;
- approval owner and timestamp.

Open/click metrics are engagement signals. Membership conversion is counted only from the existing backend-confirmed purchase event and must not be inferred from a campaign click.

## Stop conditions

Stop and return to owner review if the catalog is unresolved, price differs from $19.99/month, a discount/trial is proposed, a standalone purchase cannot be preserved in copy, suppression cannot be verified, or the destination URL is not final.
