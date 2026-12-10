# ViralQuiz email OTP configuration

Reviewed: 2026-12-10 (Australia/Perth).

## Deployment status

**Prepared for root review; not applied by this task.**

| Item | Current production state | Proposed state |
| --- | --- | --- |
| Current SMTP provider, host and sender | Live Dashboard confirms custom SMTP enabled, `smtp.resend.com:465`, sender name `ViralQuizAI`; From address is masked and not verified from this readback | Verify the full current From address and actual delivered-message authentication |
| Confirmation and magic-link templates | UNKNOWN — pending Dashboard inspection | Both use `email-otp.html` |
| Server OTP length / expiry | UNKNOWN — pending Dashboard inspection | 6 digits / 600 seconds |
| End-to-end mailbox and authentication verification | Pending | Complete the checks below after applying |

The reported first-signup email/link mismatch and eight-digit UI are not a substitute for a verified production configuration snapshot. These files contain no SMTP credentials or guessed provider records. Changing the static site alone does not apply this Auth configuration.

## Files and intended behavior

- `email-otp.html`: the single reviewed HTML source for both **Confirm sign up** and **Magic link or OTP**.
- `email-otp-config.patch.json`: deployable Management API request body. Both template strings are exact copies of the HTML file.
- This README: application, sender checks and acceptance criteria.

Both subjects are **Your ViralQuiz sign-in code**. The code appears only in the body as `{{ .Token }}`. There is no magic-link button, promotion, tracking image or code in the subject. The stated ten-minute lifetime matches `mailer_otp_exp: 600`; the requested six digits match `mailer_otp_length: 6`.

Supabase uses **Confirm sign up** for new or unconfirmed email addresses when email confirmation is enabled, and **Magic link or OTP** for confirmed accounts. Both templates must contain the token. A separate welcome email is not required for this flow.

This directory is excluded by the existing public build: `build_site.py` selects allowed files at the repository root and the generated public question catalog; it does not copy `supabase/`.

## Apply only after review

1. Inspect the real project's Dashboard configuration and record the non-secret baseline for rollback. Keep any credentials and full configuration response outside version control and public build output.
2. Verify custom SMTP is configured for public users and the From address is approved by that provider. If it is not configured, resolve the actual provider setup before describing public sign-in as ready.
3. Review the six fields in `email-otp-config.patch.json`. Apply only that body through an authorized Management API client:

   `PATCH https://api.supabase.com/v1/projects/<PROJECT_REF>/config/auth`

   Use `Content-Type: application/json` and the client's authorized authentication mechanism. Do not paste access tokens or SMTP secrets into these files.

   Dashboard equivalent: set Email OTP length to **6** and Email OTP expiration to **600** under Authentication → Sign In / Providers → Email. Then paste the same HTML and subject into both email templates.
4. Preserve enabled email confirmations and existing server-side request/verification limits. The frontend resend control should respect the server's 60-second interval.
5. Coordinate rollout with the six-digit frontend. An eight-digit code issued before the change may need to be replaced by requesting a new code after the resend interval.

**Expiry scope:** Supabase's email OTP expiration also controls magic links and other email links, including confirmation, password recovery, email change and invitations. Review that ten-minute lifetime for those enabled flows before applying. If a different expiry is chosen, change the displayed email lifetime and JSON together.

No provider mutations are performed by the files themselves. They do not create a provider account, change DNS, send a test email or publish the site.

## SMTP and DNS checks

Use only the actual provider's displayed settings and domain-verification records.

### Recovered setup record — 2026-12-06

The recovered prior-session record reports a Resend screenshot showing `playviralquiz.com` verified, sending enabled, receiving disabled, and Tokyo (`ap-northeast-1`) selected. It identifies the DKIM selector `resend._domainkey` and sending DNS names `rsend` and `send`. The prior assistant also recorded From `noreply@playviralquiz.com`, SMTP host `smtp.resend.com`, port `465`, and username `resend`.

These are historical observations supplied by the parent session. The host, port and username match Resend's official Supabase SMTP guide. Current observations are recorded separately below; the historical From address and username are not independently verified by that readback. No password or API key is recorded here.

### Live Dashboard observations — current task

The parent session has now confirmed that Supabase **custom SMTP is enabled**, with host `smtp.resend.com`, port `465`, and sender name `ViralQuizAI`. The From field is masked, so the historical `noreply@playviralquiz.com` address has not been reread or independently confirmed as the current sender.

These settings establish that the project is configured to use Resend SMTP; they do not establish current credential validity, the live Resend domain-verification status, delivered-message SPF/DKIM/DMARC results or spam-folder placement. Those delivery checks remain pending. No SMTP or DNS setting was changed by this audit.

### Verify the live service

1. Confirm SMTP host, port, authenticated account, verified From address and sender name in the Dashboard. Keep credentials in the provider/Supabase secret settings.
2. Inspect the provider-specified SPF/Return-Path domain and DKIM selector. Check the exact public records and wait for the provider to report verification. Do not guess selectors or add a second independent SPF record to the same DNS name.
3. Confirm DMARC alignment: the visible From domain must align with the domain authenticated by SPF or DKIM. The existing `p=none` policy does not by itself prove a failure or successful alignment.
4. Check a real delivered message's authentication results for SPF, DKIM and DMARC and inspect the provider's accepted/delivered, bounce and complaint statuses. Provider acceptance alone is not proof of inbox placement.
5. Keep authentication content focused on sign-in. Use separate sending addresses/domains for later marketing and retain the player's independent marketing consent.

### Current public DNS observations

The known Resend names were queried through Google Public DNS on **2026-12-10 at 23:33 Australia/Perth (15:33 UTC)**. All eight queries returned DNS status `0` (NOERROR). The apex and DMARC entries below were checked earlier on the same review date.

| DNS query | Observed result |
| --- | --- |
| `playviralquiz.com` NS | `kara.ns.cloudflare.com`, `david.ns.cloudflare.com` |
| `playviralquiz.com` MX | No answer |
| `playviralquiz.com` TXT | Google site-verification records; no apex SPF observed |
| `_dmarc.playviralquiz.com` TXT | `v=DMARC1; p=none;` |
| `resend._domainkey.playviralquiz.com` TXT | DKIM public-key record present (`p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCB...`); TTL 300 |
| `resend._domainkey.playviralquiz.com` CNAME | No answer; the key is served directly as TXT |
| `rsend.playviralquiz.com` CNAME | `rsend-apne1.forge.rmta.net.` |
| `rsend.playviralquiz.com` TXT, following CNAME | `v=spf1 include:amazonses.com ~all` |
| `rsend.playviralquiz.com` MX, following CNAME | `10 feedback-smtp.ap-northeast-1.amazonses.com.` |
| `send.playviralquiz.com` CNAME | `send.forge.rmta.net.` |
| `send.playviralquiz.com` TXT, following CNAME | `v=spf1 ip4:52.3.252.119 ip4:44.222.39.36 ip4:199.249.231.0/24 ~all` |
| `send.playviralquiz.com` MX, following CNAME | `10 feedback.forge.rmta.net.` |

The `rsend` and `send` TXT/MX answers belong to the CNAME targets; they are not additional records to place next to the existing CNAMEs. Only the selector and names recovered from the prior setup were checked; no other DKIM selectors were guessed.

These records corroborate that the known sending DNS configuration is present. Missing apex SPF is therefore **not evidence of the cause of the reported spam placement**: the actual message may use one of these authenticated Return-Path domains and the published DKIM key. Missing apex MX is also consistent with the prior receiving-disabled setup. Public records alone do not verify which From/Return-Path/DKIM domains the current messages actually use, whether the signatures pass, or inbox placement. Inspect a newly received authentication message and the live provider status before drawing that conclusion.

Reproduce individual lookups with `https://dns.google/resolve?name=<exact-name>&type=TXT` (or `CNAME`/`MX`). Do not replace these records or add a new SPF record solely because the apex has none.

Supabase's default SMTP is not a production mail service: it sends only to organization member addresses and currently allows two emails per hour on every plan. With custom SMTP, verify the actual `rate_limit_email_sent`: Dashboard setup sets a default of 30/hour; Management API setup leaves two/hour until explicitly changed. Choose any rate change from expected traffic and the provider allowance, not from the OTP length.

New Free projects using default SMTP cannot customize templates under the 2026-06-03 policy; custom SMTP enables customization. None of these changes can guarantee that all future messages avoid spam folders.

## Final configuration and flow verification

Read back Auth settings from the Dashboard or:

`GET https://api.supabase.com/v1/projects/<PROJECT_REF>/config/auth`

Compare **only** the six patch fields with the reviewed JSON. Do not publish the full response, which may contain sensitive settings.

Then use authorized test inboxes to check:

- A new email address receives one authentication email with a six-digit code, no conflicting magic-link action, the correct subject and a ten-minute expiry statement.
- An existing confirmed account receives the same code-only format.
- Each code verifies through the real client with `type: "email"`; the intended page opens and the session is authenticated.
- An incorrect, expired or reused code does not sign the user in. The UI gives a useful retry/resend message and respects server rate limits.
- Resending after the allowed interval works. Do not assume how a previous code is invalidated without observing the actual provider behavior.
- Mail headers and provider logs support the delivery observations; record the observed folder separately from authentication success.
- Published site output has no `supabase/auth/` files or configuration response.

Record the final observed length, expiry, both template matches, provider verification status and new/existing user results in the deployment review. Keep actual codes, access/refresh tokens and private mailbox data out of logs and commits. Until these checks complete, retain the pending status rather than claiming delivery or sign-in is fixed.

## Official references

- [Passwordless email sign-in: template selection, tokens and expiry](https://supabase.com/docs/guides/auth/auth-email-passwordless)
- [Email templates and Management API fields](https://supabase.com/docs/guides/auth/auth-email-templates)
- [Update Auth service config](https://supabase.com/docs/reference/api/v1-update-auth-service-config)
- [Auth request and verification rate limits](https://supabase.com/docs/guides/auth/rate-limits)
- [Custom SMTP setup, service limits and deliverability practices](https://supabase.com/docs/guides/auth/auth-smtp)
- [Free-tier email-template customization policy](https://supabase.com/changelog/46599-changes-to-email-template-customisation-on-free-tier)
- [Gmail sender requirements](https://support.google.com/a/answer/81126)
- [Resend: Supabase SMTP integration](https://resend.com/docs/send-with-supabase-smtp)
- [Resend: Verified domains, sender subdomains and tracking](https://resend.com/docs/dashboard/domains/introduction)
