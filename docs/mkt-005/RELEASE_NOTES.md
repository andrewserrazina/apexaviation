# APEX-MKT-005: Broadcast mailer modernization

**Status: implemented, not deployed.** No function, secret, migration or site change has been applied to
production, and no email was sent.

## What changed

- One renderer (`portal/supabase/functions/_shared/broadcastEmail.ts`) builds the preview, the test email
  and the delivered broadcast. It adds the logo header, Apex Advantage wordmark, subject heading and
  marketing footer, and sanitizes administrator HTML with an allow-list.
- Composer: plain text / HTML modes, gold button insert, side-by-side or stacked preview, desktop and
  mobile widths, full preview, Copy HTML, Send Test Email in both tabs, and visible From, Reply-To,
  mailing address and configuration errors.
- `send-broadcast` (new, administrator only) delivers broadcasts. It re-reads opt-out, applies the
  shared 24-hour marketing cooldown, adds Reply-To and one-click unsubscribe headers, and retries.
- `email-unsubscribe` (new, public) and `site/unsubscribe.html`: unsubscribe without signing in.
- Transactional and lifecycle email, `send-email`, `emailTemplate()`, Stripe and billing are unchanged.
  No database migration.

## Behaviour changes to know about

- Manual broadcasts did not honor the marketing cooldown before. They do now, so a recipient emailed by
  a broadcast or lifecycle campaign in the last 24 hours is skipped, and a broadcast delays that
  person's lifecycle email the same way.
- The Students and Nonbuyers "Email" actions use the same marketing path, so they now carry the
  marketing footer, respect the cooldown and say when a message was not sent.
- A test email no longer depends on the browser to choose its recipient: it goes to the signed-in
  administrator's profile address.

## Configuration required before any broadcast can be sent

| Secret | Required | Value |
|---|---|---|
| `MARKETING_MAILING_ADDRESS` | yes | Apex's valid postal address (street, registered USPS PO box or commercial mailbox). None was found in the repository. Owner to supply. |
| `UNSUBSCRIBE_SECRET` | yes | A random value of 32+ bytes. Changing it later breaks links in email already sent. |
| `BROADCAST_REPLY_TO` | no | Monitored inbox. Owner to confirm the candidate in the APEX-MKT-005 brief. If unset, replies go to the sender address. |

`FROM_EMAIL` and `RESEND_API_KEY` are existing and unchanged.

## Release order (each step needs owner approval)

1. Set the secrets above.
2. Deploy `email-unsubscribe` (with JWT verification **off**) and `send-broadcast` (JWT verification on).
3. Merge the PR, which publishes `unsubscribe.html` and the portal.
4. Send a test from Broadcast; check the inbox rendering and that Reply goes to the intended address.
5. With a test account, click Unsubscribe and confirm the profile shows marketing opt-out.

Merging before step 2 is safe but leaves broadcast sending switched off with an on-screen error.
Transactional email is unaffected either way.

## CAN-SPAM

Checked against the FTC's
[compliance guide](https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business):
accurate sender and reply details, identification as marketing, a postal address, a clear opt-out that
asks for no login, fee or extra information and needs one web page, and an opt-out link that keeps
working (the token does not expire). Opt-outs apply immediately. This is an engineering check, not
legal advice.

## Verification

- `npx vitest run`, `npm run lint` (existing warnings only), `npm run build`, `git diff --check`.
- Screenshots use a local dev server with mocked Supabase responses and a fake administrator.
  Before: `before-desktop.png`, `before-mobile.png`. After: `after-desktop.png`, `after-mobile.png`.
  Delivered document: `email-desktop.png`, `email-mobile.png`.
- The announcement in the screenshots is a **representative draft** written from claims on
  `site/membership.html`. The approved founder announcement text was not found. It is not approved copy.

## Known limitations

- Not tested against real mail clients or the real email provider; not run in Deno.
- A recipient whose send fails after the cooldown is claimed waits 24 hours, as lifecycle email does.
- Sending still runs from the administrator's browser, so closing the tab stops a broadcast.
- No visual editor: it would need a new dependency.
- The existing logo file (`site/apexwhite.png`) is about 2 MB, heavy for email. Not changed here.
- No independent model review was run.
