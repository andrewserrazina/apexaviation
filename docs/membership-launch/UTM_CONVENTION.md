# UTM convention — MEM-040 / MEM-041

**Status: DRAFT / UNPUBLISHED.** This convention does not change site or analytics code and does not authorize campaign creation.

## Required parameters

Use lowercase keys and controlled values on every approved social, ManyChat, and email link:

```text
utm_source=<channel>
utm_medium=<delivery-medium>
utm_campaign=<initiative>
utm_content=<asset-or-branch>
```

`utm_term` is optional and should be used only for a real search term or an explicitly approved keyword. Do not place customer names, email addresses, account IDs, or other PII in any UTM value.

## Controlled values

| Field | MEM-040 examples | MEM-041 examples |
|---|---|---|
| `utm_source` | `instagram`, `facebook`, `tiktok` | `email` |
| `utm_medium` | `organic_social`, `manychat_dm`, `social_story` | `customer_email` |
| `utm_campaign` | `mem040_membership_interest` | `mem041_existing_customer_upgrade` |
| `utm_content` | `keyword_membership`, `story_reply`, `reel_caption`, `faq_branch` | `standalone_purchaser_v1`, `multi_purchaser_v1` |

Preserve raw values exactly as captured. Reporting may normalize channel labels, but must not rewrite source records.

## Canonical examples

```text
https://[OWNER-APPROVED-MEMBERSHIP-URL]/?utm_source=instagram&utm_medium=manychat_dm&utm_campaign=mem040_membership_interest&utm_content=keyword_membership

https://[OWNER-APPROVED-MEMBERSHIP-URL]/?utm_source=email&utm_medium=customer_email&utm_campaign=mem041_existing_customer_upgrade&utm_content=standalone_purchaser_v1
```

Do not publish URLs containing the bracketed placeholder.

## Attribution rules

- First-touch and last-touch behavior must follow the existing approved site instrumentation; this package does not introduce a competing capture path.
- A ManyChat or email click is not a signup, purchase, or entitlement grant.
- A membership conversion must use the existing backend-confirmed purchase event and its approved reporting join.
- Keep campaign-level reporting aggregate-only for this workstream.
- Do not use UTM values to infer whether someone is a member or standalone purchaser.

## QA checklist

- Keys are lowercase and spelled exactly as shown.
- Values contain no spaces, PII, discount language, or unapproved product claims.
- `utm_campaign` identifies MEM-040 or MEM-041 without implying activation.
- `utm_content` identifies the reviewed asset or branch.
- Destination is the final owner-approved MEM-036 page.
- Link is not scheduled, published, sent, or placed in an active ad during review.
