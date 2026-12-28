# MEM-040 — ManyChat / social funnel specification

**Status: UNPUBLISHED / DRAFT FOR APPROVAL.** No ManyChat flow exists or is activated by this document. No social post, DM, ad, or follow-up message has been sent.

## Objective

Provide a consent-aware path from an approved social post or story to membership information, without creating a parallel website funnel or claiming access that has not been confirmed. The flow is a specification for an external ManyChat workspace; it is not an implementation change.

## Proposed entry points

Use one owner-approved social CTA at a time:

- Comment keyword: `MEMBERSHIP`
- Story/reel reply keyword: `MEMBERSHIP`
- Optional button/link CTA: `See membership details`

The keyword is a routing token, not a promise of eligibility or a discount. Do not use words such as `FREE`, `TRIAL`, `DEAL`, `LIFETIME`, `FOUNDING`, or `SAVE` unless separately approved.

## Flow states

| State | Purpose | Allowed content |
|---|---|---|
| `M040_ENTRY` | Acknowledge the interaction | “Thanks for your interest in Apex Advantage.” |
| `M040_CONSENT` | Ask permission before an automated follow-up | Identify that the next message is automated and offer `Continue` / `No thanks`. |
| `M040_OVERVIEW` | Give a bounded offer summary | “Apex Advantage is $19.99/month and includes Systems Lab for active, canceling, and grace members; free, expired, and revoked accounts do not receive interactive access. Historical purchases and admin preview remain separate.” |
| `M040_SCOPE` | Prevent service confusion | State that flight hours, aircraft rental, instructor time, and personalized services are not represented as included. |
| `M040_LINK` | Hand off to owner-approved membership information page | Use only the final MEM-036 URL supplied for review. Append the UTM contract below. |
| `M040_SUPPORT` | Route questions | Offer “Ask a question” and “Stop messages.” No customer-specific entitlement decision in ManyChat. |
| `M040_STOPPED` | Confirm suppression | “Understood — we will not send more automated messages in this flow.” |

## Draft message sequence

### Message 1 — consent gate

> Thanks for your interest in Apex Advantage. I can share a short overview and the official membership details. This is an automated message. Would you like to continue?
>
> **Buttons:** `Continue` · `No thanks`

If `No thanks`, enter `M040_STOPPED` and do not send further flow messages.

### Message 2 — bounded overview

> Apex Advantage membership is **$19.99/month**. It is designed around access to approved, released digital training resources. The membership does not replace historical standalone purchases, and it does not represent flight hours, aircraft rental, instructor time, or personalized flight instruction as included.
>
> **Buttons:** `See official details` · `Ask a question` · `Stop messages`

### Message 3 — official-details handoff

> The official membership details are here: **[OWNER-APPROVED MEMBERSHIP URL]**
>
> Please review the current terms and access description there. If you already own a standalone product, keep using that purchase as before; membership is an additional option, not a replacement.

The link is a draft placeholder until MEM-036 supplies the approved destination. Do not publish this placeholder.

### Message 4 — support branch

> I can capture your question for the Apex team. Please do not send payment details or account passwords in chat. For access or billing questions, use the support route listed on the official membership page.

**Operational rule:** ManyChat may collect a non-sensitive question for handoff only after the owner approves the external support workflow. It must not expose customer records or make an account-specific entitlement determination.

## No-response and frequency rules

- One automated follow-up maximum after the consented overview; no repeated nudges in this flow.
- Do not re-enter a person into this flow from the same keyword within the platform's deduplication window.
- Respect the platform's opt-out/stop state immediately.
- Never send a customer-specific “you are entitled” or “you are missing” statement from a social automation.
- Do not cross-enroll a person into email or SMS from ManyChat without separately approved consent and provider configuration.

## Handoff and suppression requirements

Before activation, the owner must define, outside this document:

- the approved ManyChat workspace and channel identity;
- the official destination URL;
- the human support owner and response-time language;
- platform-native stop/unsubscribe behavior;
- how existing customers are suppressed from acquisition messaging when their segment is known;
- aggregate reporting access with no exported PII in this workstream.

## Measurement contract

Track only aggregate funnel events available from the approved platform and site instrumentation:

1. entry interaction;
2. consent accepted / declined;
3. overview delivered;
4. official-details link clicked;
5. support branch selected;
6. stop/opt-out selected.

A click is not a purchase or membership activation. Membership conversion must be attributed only to a backend-confirmed purchase event in the existing approved reporting path.

## QA cases before any activation

- Keyword entry routes to the consent gate, not directly to a sales claim.
- `No thanks` and `Stop messages` terminate the flow.
- The details link contains only approved UTM values and the final MEM-036 destination.
- The flow never states a discount, trial, lifetime access, guaranteed result, or unapproved catalog item.
- Existing-purchase language says “additional option” and does not imply loss of prior access.
- Support branch does not ask for payment data, passwords, or other sensitive information.
- No message is scheduled, published, or sent during review.
