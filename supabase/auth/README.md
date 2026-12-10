# ViralQuiz email OTP configuration

Configuration reviewed: 2026-12-10; end-to-end acceptance completed: 2026-12-11 (UTC+8).

## Deployment status

**Production configuration and frontend rollout completed.** The main rollout session saved and verified the settings below; this directory records their non-secret configuration and the limits of the delivery evidence.

| Item | Verified production state |
| --- | --- |
| Custom SMTP | Enabled; `smtp.resend.com:465`; sender name `ViralQuiz AI` |
| SMTP credentials | Preserved; no credential change during this rollout |
| Confirm sign up | Saved with subject **Your ViralQuiz sign-in code** and the body in `email-otp.html`; saved content and preview read back |
| Magic link or OTP | Saved with the same subject and exact body in `email-otp.html` |
| Server OTP length | **6 digits**, saved after the user's explicit at-action confirmation |
| Server OTP expiration | Existing **600 seconds** preserved |
| Frontend | PR **143** merged as `e1adad28458adaabd795b7bb9fb77bcba8364f93` and deployed |
| Code transition | Client accepts new six-digit codes and previously issued eight-digit codes; validity is still determined by the server |
| Existing-account test | Actual six-digit email received and existing administrator account signed in successfully |
| Gameplay and consent test | Completed one five-question Logic round; dashboard showed **1 round, 5 answered, 59 seconds estimated active time**, with marketing consent **false** |

**Spam placement remains unverified.** The user clarified that the tested mailbox had previously marked ViralQuiz mail as non-spam. Its receipt of this message cannot assess inbox placement for a first-time recipient. No independent, untouched test mailbox is available, so that comparison was not performed. No further email test is planned in this turn, and this is not a request for additional user action. Current raw authentication headers have not been inspected.

The implementable configuration fixes are complete. These files contain no SMTP credentials or guessed provider records. Publishing the static site and saving the Supabase Auth settings were separate completed steps.

## Files and intended behavior

- `email-otp.html`: the HTML saved for both **Confirm sign up** and **Magic link or OTP**.
- `email-otp-config.patch.json`: reusable Management API request body for the deployed settings. Both template strings are exact copies of the HTML file.
- This README: deployment evidence, sender observations and verification limits.

Both subjects are **Your ViralQuiz sign-in code**. The code appears only in the body as `{{ .Token }}`. There are no links, images, promotions or codes in the subject. The body uses generic wording: it does **not** claim a particular digit count or expiry. The website states the ten-minute lifetime, matching `mailer_otp_exp: 600`; `mailer_otp_length: 6` determines the new code length.

Supabase uses **Confirm sign up** for new or unconfirmed email addresses when email confirmation is enabled, and **Magic link or OTP** for confirmed accounts. Both templates must contain the token. A separate welcome email is not required for this flow.

This directory is excluded by the existing public build: `build_site.py` selects allowed files at the repository root and the generated public question catalog; it does not copy `supabase/`.

## Configuration maintenance reference

The completed rollout changed both email templates and the OTP length, preserving the existing 600-second expiry and SMTP credentials. There is no outstanding application step for these artifacts.

For a later authorized configuration change, the six fields in `email-otp-config.patch.json` can be read or applied through the Management API:

- Read: `GET https://api.supabase.com/v1/projects/<PROJECT_REF>/config/auth`
- Apply: `PATCH https://api.supabase.com/v1/projects/<PROJECT_REF>/config/auth`

Use the authorized client's authentication mechanism and `Content-Type: application/json`. Compare only the relevant non-secret fields; do not publish a full Auth configuration response or put credentials in version control. The Dashboard equivalent is Authentication → Sign In / Providers → Email for OTP settings and the two corresponding email-template editors.

Preserve email confirmations and server-side request/verification limits. The frontend implements the 60-second resend cooldown and retains compatibility with valid old eight-digit codes during the transition.

**Expiry scope:** Supabase's email OTP expiration also controls magic links and other email links, including confirmation, password recovery, email change and invitations. This rollout preserved that setting. A future expiry change must keep the website's displayed lifetime and configuration consistent.

## SMTP and DNS checks

Use only the actual provider's displayed settings and domain-verification records.

### Recovered setup record — 2026-12-06

The recovered prior-session record reports a Resend screenshot showing `playviralquiz.com` verified, sending enabled, receiving disabled, and Tokyo (`ap-northeast-1`) selected. It identifies the DKIM selector `resend._domainkey` and sending DNS names `rsend` and `send`. The prior assistant also recorded From `noreply@playviralquiz.com`, SMTP host `smtp.resend.com`, port `465`, and username `resend`.

These are historical observations supplied by the parent session. The host, port and username match Resend's official Supabase SMTP guide. Current observations are recorded separately below; the historical From address and username are not independently verified by that readback. No password or API key is recorded here.

### Live Dashboard observations — current task

The main rollout session confirmed that Supabase **custom SMTP is enabled**, with host `smtp.resend.com`, port `465`, and sender name **`ViralQuiz AI`**. SMTP credentials were left untouched. The From field was masked, so the historical `noreply@playviralquiz.com` address was not independently reread from that field.

An actual six-digit message was subsequently received and used to sign in, demonstrating that the configured sending and authentication flow worked for that existing account. This does not establish new-recipient inbox placement or SPF/DKIM/DMARC results: the test mailbox previously marked ViralQuiz non-spam, and current raw authentication headers are unavailable. The Resend domain-verification screenshot remains historical evidence; the current public DNS results are recorded below.

### Future delivery diagnostics, if new evidence becomes available

Use the actual provider's records and message headers rather than guessing DNS changes. A received message's SPF/DKIM/DMARC results, From/Return-Path alignment, and provider bounce or complaint status can distinguish authentication problems from mailbox reputation or filtering. The existing `p=none` policy does not by itself prove either successful alignment or failure. Provider acceptance alone is not proof of inbox placement.

Keep authentication content focused on sign-in. Use separate sending addresses/domains for later marketing and retain the player's independent marketing consent. No additional email test or DNS change is scheduled by this document.

### Current public DNS observations

The known Resend names were queried through Google Public DNS on **2026-12-10 at 23:33 UTC+8 (15:33 UTC)**. All eight queries returned DNS status `0` (NOERROR). The apex and DMARC entries below were checked earlier on the same review date.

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

The project uses custom Resend SMTP, so Supabase's default-provider restrictions do not describe the observed setup. Any future rate-limit change should reflect traffic and the provider allowance, not the shorter OTP length. Correct configuration cannot guarantee that every future email avoids spam folders.

## Verification record and remaining evidence limits

| Check | Result |
| --- | --- |
| New-user template configuration | Confirm sign up saved; token-only body, subject, readback and preview verified |
| Existing-user template configuration | Magic link or OTP saved with the same exact HTML and subject |
| OTP settings | Length 6 saved; existing 600-second expiry preserved |
| Production frontend | PR 143 merge `e1adad28458adaabd795b7bb9fb77bcba8364f93` deployed |
| Actual email and existing-account login | Six-digit email received and login succeeded |
| Production gameplay measurement | Logic round completed; report showed 1 round, 5 answered and 59 seconds estimated active time |
| Optional marketing | Test account remained `marketing_opt_in: false` |
| First-time signup in an untouched mailbox | Not tested: no independent test mailbox available |
| Inbox versus spam for a new recipient | Unverified; existing mailbox had previously marked ViralQuiz non-spam |
| Current message authentication headers | Not inspected; no SPF/DKIM/DMARC pass/fail claim made |

The first-signup **template fix** is verified in configuration and preview; the completed mailbox login test used an existing account. These are different verification scopes. The deployment and working six-digit login are confirmed, while the reported spam outcome remains unverified. There is no further email test planned in this turn and no outstanding request for a mailbox address.

Actual codes, access/refresh tokens and private mailbox details are excluded from this record. Configuration artifacts remain outside the public site build.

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
