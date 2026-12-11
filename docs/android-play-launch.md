# Android first release: Google Play launch preparation

Status: preparation only; no store upload, review approval, or public release is claimed. The owner's prior instruction remains binding: finish Premium, native payments and release tests before uploading an unfinished app.

Research and source review checked: 11 December 2026. The existing developer account is an organization account, as confirmed by the owner, and the ViralQuiz AI app already exists. The release owner has now saved the Console declarations for no ads, nongovernment, no financial functionality, no health functionality, Game / Trivia, five tags, support email and the HTTPS website. No duplicate account or app registration is needed. These saved setup fields are not a review submission or approval.

The existing ROLY-POLIES merchant profile has not yet been associated with this developer account. The form is prepared, but its agreement submission remains with the account owner. Native product registration, deployment and real purchase validation must not be marked complete because the source code or merchant form is prepared.

## Release scope

Use the existing application ID `com.playviralquiz.mobile`. Keep Android development independent of iOS readiness.

The selected first release is the full Android experience: reviewed free quizzes, email account access, seven supported languages, working Premium content and native Google Play purchases. Android-first changes the platform priority; it does not lower the earlier quality requirement. Do not upload an unfinished app to a test or production track merely to make the release appear further along. Keep the website's existing Stripe checkout unchanged.

Sell digital memberships inside the Play-distributed application using Google Play Billing. Do not embed or link to the website's Stripe membership checkout. Links to account, help, privacy, or other pages must not lead onward to an alternative purchase flow prohibited by the payments policy. Audit indirect navigation as well as buttons. Google has a narrow exception for qualifying direct tips, but no exception should be assumed from the word “support”; exclude that external support-payment route from the native candidate until its exact treatment is reviewed.

Google permits consumption-only applications as a policy matter, but that is not the release scope selected for this project and must not be used to bypass the owner's instruction to complete native payments first.

Source: [Google Play Payments FAQ](https://support.google.com/googleplay/android-developer/answer/10281818?hl=en).

## Native purchase completion

The current candidate contains a native purchase/restore bridge, localized Play offer selection, server-side account binding and verification, token-hash deduplication, acknowledgement handling and authenticated notification processing. The release switches remain gated by environment and database configuration. This is implementation evidence, not evidence of a configured Play catalog, deployed production billing service or successful license-tester transaction.

The existing product identifiers are development contracts, not evidence of registered or active Play products:

| Product | Planned Google Play product ID | Release behavior to verify |
| --- | --- | --- |
| Monthly membership | `general_premium_monthly_google` | Localized Play price, recurring period, initial purchase, renewal and cancellation. |
| Annual membership | `general_premium_annual_google` | Localized Play price, recurring period, initial purchase, renewal and cancellation. |
| Three-day pass | `general_pass_3d_google` | One-time charge, server-controlled 72-hour entitlement, expiry and a deliberate repeat-purchase policy. |

Do not copy Stripe prices into the native purchase screen as if they came from Google. Show the current Play product details, eligible offer and renewal terms before launching billing. Verify real Console product IDs and base plans before enabling purchases.

Send purchase tokens to a trusted backend, validate against the Google Play Developer API, bind purchases to the authenticated account, and deduplicate tokens. Grant access only for verified purchased/eligible states, never for pending or cancelled purchases or a client success message. For subscriptions, use the current `purchases.subscriptionsv2.get` state; replacement/linked tokens need explicit ownership and entitlement handling. Acknowledge the initial purchase promptly after entitlement is recorded; otherwise Google may refund unacknowledged purchases. Consumable processing must not double-grant a three-day pass on retries.

Implement authenticated real-time developer notifications (RTDN), deduplication, provider-state refresh, expiry/refund/revocation updates and recovery when the app closes during payment. Keep service-account credentials and purchase tokens out of client assets and public logs. Provider test accounts and actual Play test purchases must establish end-to-end behavior; mocked reader tests and catalog queries are not substitutes.

Required payment scenarios include successful purchase, user cancellation, delayed payment approved and declined, interrupted client response, repeat callback, token replay across accounts, restore/reinstall, renewal, failed renewal, cancellation with remaining access, expiry, refund and revocation. Run the appropriate license-tester flows without real customer charges. Record which scenarios were actually exercised.

Sources: [purchase security and verification](https://developer.android.com/google/play/billing/security), [purchase processing and acknowledgement](https://developer.android.com/google/play/billing/integrate), [subscription lifecycle](https://developer.android.com/google/play/billing/lifecycle/subscriptions), [billing tests](https://developer.android.com/google/play/billing/test).

## Verified requirements

### Android package

- New mobile apps and updates must target Android 16 / API 36 or higher from 31 August 2026. The November 2026 extension date has already passed. The current release configuration expects the generated API 37 template, which is above this floor; do not downgrade it to 36 merely because the policy says “or higher.” Check the built artifact's manifest; a successful build on an older emulator does not establish the target SDK.
- New Google Play apps use Android App Bundles and Play App Signing. Sign the upload bundle with the real upload key; do not present a debug-signed APK as store-ready.
- Preserve the application ID and use monotonically increasing Android version codes.
- Inspect the final merged permissions and all packaged native libraries. All-Java/Kotlin applications support 16 KB page sizes, while any bundled native shared libraries need their compatibility checked. Run a representative device/emulator test rather than relying only on the dependency list.

Sources: [Target API requirements](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en), [app signing](https://developer.android.com/studio/publish/app-signing), [16 KB compatibility](https://developer.android.com/guide/practices/page-sizes).

### Account access and deletion

The existing email verification experience creates an app account, so the deletion policy applies. The current candidate now provides a prominent account/privacy entry and an `account-deletion.html` page that is accessible before login. It prepares an email to `viralquizai@gmail.com`, explains ownership verification, identifies removed data and retained exceptions, and separates account deletion from Google Play subscription cancellation. The proposed public resource is `https://playviralquiz.com/account-deletion.html`. Confirm deployment and actual staff fulfilment before marking that live path verified.

A customer-service email or request form is an acceptable web request method; automated deletion is not required by the cited policy. Opening the mail draft, disabling an account or clearing local storage does not itself delete the account. Test a controlled account through the complete staff-assisted deletion process, including associated profile, preference, consent, game and membership records.

Provide reusable reviewer access in Play Console. The native candidate now supports normal password authentication for an existing confirmed account, while retaining normal email-code login. A dedicated reviewer account and its entitlements still need to be configured and tested; the existence of the login method does not establish that access. A code delivered to the owner's inbox is not reliable review access. Do not embed a universal OTP, privileged token or account bypass in the client. Keep the private review credentials out of Git, store-listing files, screenshots and CI logs.

Sources: [account deletion requirements and acceptable web request methods](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en), [reviewer sign-in requirements](https://support.google.com/googleplay/android-developer/answer/15748846?hl=en).

### Privacy and declarations

`mobile/store-listing/data-safety-draft.json` now maps the current candidate and non-PII production aggregates to eight Google data types. It contains proposed Console answers, exact purposes, evidence, provider exceptions and remaining release checks. It is not a submitted declaration. The selected full release includes native purchases even though their real configuration and tests remain release gates.

| Google data type | Collection choice | Candidate-specific evidence |
| --- | --- | --- |
| Email address | Required; retained | Verified-email login and authorized email-linked player reports. |
| User IDs | Required; retained | Account UUID, authenticated profile and gameplay links, entitlement ownership and obfuscated Play account reference. |
| App interactions | Required; retained | Categories/surfaces, round starts and completion, last activity and estimated active play time. |
| Other actions | Required; retained | Gameplay counts, structured survey/consent choices, and the separate Premium answer-check requests. |
| Purchase history | Optional for free app use; retained | Encrypted purchase tokens and RTDN notifications, token/linked-token hashes, order/product records, membership periods, renewal and refund/revocation state. |
| Device or other IDs | Required; retained | Auth and gateway IP/user-agent/session records used for delivery and security. |
| Approximate location | Required; retained | City/country derived from IP in actual production gateway records. |
| Diagnostics | Required; retained | Service execution duration and response-status records used for operation, troubleshooting and security. |

The release owner checked only nonempty-field counts, not private values: all 14 inspected auth sessions had IP and user-agent fields; all four recent gateway entries had IP, user agent, derived city and country; execution duration was populated in 26 records and response status in 30. These observations resolve the earlier technical-log uncertainty. They do not establish retention duration, and they are not evidence of GPS or advertising-ID access.

The gameplay analytics payload contains aggregate counters rather than individual answers. The Premium gameplay API is a different flow: it sends the question identifier, selected option and locale to the server for answer checking. Its activity disclosure therefore includes app functionality. Similarly, storing a language choice locally does not make it wholly local when the content request sends that locale. Do not turn a narrowly correct statement about analytics event bodies into a claim that the entire app never transmits selected answers or question IDs.

**Marketing and mandatory reporting are separate.** Email/account and game reporting are required for normal play. The preference survey is skippable and promotional consent starts unchecked and can be withdrawn. The operator's requested and publicly disclosed promotional use, plus the implemented opted-in cohort report, supports selecting “Advertising or marketing” for email, account identifiers and relevant game/category choices. App-news email also has “Developer communications” as a purpose. There is no automated campaign sender in the reviewed analytics service, and no campaign completion is claimed. The form describes intended use of collected data; it does not authorize sending a message without consent. Technical IP/location/diagnostic records have no marketing purpose.

Do not select in-app “Personalization” solely because a preference survey exists. The current survey does not automatically change the game timer, difficulty or recommendations. Do not mark required game reporting optional because one additional use is consensual. Purchase history is optional at app level because free quizzes work without buying; once a player owns a paid membership, validation/restoration is necessary for that entitlement.

Native transaction data is purchase history, not a card number. The candidate persists AES-256-GCM-encrypted purchase tokens in the private PostgreSQL `purchases.token_envelope` field and encrypted RTDN notification payloads, which may contain tokens, in `notifications.envelope`. A server-only keyring lets the trusted backend decrypt these records for provider reconciliation; the key is not stored in those database envelopes or client assets. No plaintext purchase-token column or explicit token logging is implemented. Encrypted retention remains collection of non-ephemeral purchase history; it is not anonymization. Account deletion cascades through owner-linked purchases and their token envelopes, orders, receipt history and pass-consumption records. Encrypted notifications, order/replacement fences and voided-purchase audits currently have no automatic deletion TTL or auth-account cascade, so their operational retention policy remains to be confirmed. Do not promise that every token-bearing record is erased immediately on account deletion.

An obfuscated account reference belongs to user identity; a purchase token or per-round UUID is not automatically a device identifier. IP is classified by actual use here: network/session identification and an independently confirmed derivation of approximate location. No precise-location collection is evidenced.

The proposed sharing answer relies on service-provider processing for Supabase, transactional email and hosting, plus the expected user-initiated Play purchase/restore flow. Collection still applies. Confirm the actual provider terms, any configured log exports and the final SDK before finalizing that answer; “no sharing” under Google's exceptions does not mean no provider receives data. No advertising SDK or advertising-network destination was found in the reviewed source.

The proposed transport answer is yes based on HTTPS endpoints and cleartext-disabled release configuration, subject to the final artifact check. Do not claim an independent security-review badge. Do not promise automatic deletion of all data within 90 days: game cleanup is bounded and activity-triggered, account data persists, and provider/session/billing retention is separate.

Keep `https://playviralquiz.com/privacy.html` publicly readable and ensure its Android purchase, network-log, approximate-location and Premium answer-check disclosures match the submitted build. The candidate has native-specific privacy text and deletion links. Public deployment and actual deletion fulfilment remain to be verified. Ads, government, financial and health declarations are saved; target audience, content rating and the Data safety preview still need their own accurate completion. “No financial functionality” does not remove the Purchase history disclosure for membership transactions. Do not invent an age rating or target children merely because the content is general-audience.

Policy definitions: [Google Data safety](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en), [Android data-use examples](https://developer.android.com/privacy-and-security/declare-data-use). Provider field evidence: [Supabase auth audit records](https://supabase.com/docs/guides/auth/audit-logs), [Supabase technical log fields](https://supabase.com/docs/guides/observability/log-field-reference). The specific classifications above are this project's source/production assessment, not a Google certification.

### Organization account and testing

The 12-testers / 14-continuous-days production-access requirement cited by Google applies to personal developer accounts created after 13 November 2023. The owner has confirmed an existing organization account, so do not present that personal-account requirement as a fixed wait for this project. Verify the organization account's actual status, app registration, upload permissions, and any applicable restrictions in Play Console.

An organization account requires verified business identity and contact information, including a D-U-N-S number where applicable. Do not re-register the account or replace the legal entity without checking the existing Console record. The known website operator is ROLY-POLIES PTY LTD; its public support email is `viralquizai@gmail.com`.

After the full release candidate meets the owner's pre-upload requirement, use internal testing and then the Console's appropriate release track. If Console product setup or real Play billing tests require a prior artifact upload, report that specific dependency and obtain the owner's direction rather than uploading an unfinished package contrary to the existing instruction. Internal testing and technical build success are not Google approval for production. Record real feedback and the exact tested artifact. OTP login, network recovery, Android back navigation, keyboard behavior, page layout, and the account deletion path need functional checks.

Sources: [personal account testing scope](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en), [developer identity requirements](https://support.google.com/googleplay/android-developer/answer/13628312?hl=en).

## Store listing materials

`mobile/store-listing/listings.json` contains seven language drafts. Each name is at most 30 characters, each short description at most 80, and each full description at most 4,000. The planned membership paragraph in each language must be included only after native purchases, renewal disclosure and Premium access are enabled and verified in the submitted build. The source file is a preparation artifact, not permission to publish unfinished capabilities.

Prepare actual Android screenshots from the release candidate. Do not present browser mock-ups as device-tested app screenshots. Required store assets include a 512 × 512 app icon, a 1024 × 500 feature graphic, and at least two phone screenshots. Keep textual screenshots localized for each store language. Avoid unsupported rankings, incentives, and claims that every historic question is available in all seven languages.

Sources: [listing fields and limits](https://support.google.com/googleplay/android-developer/answer/9859152?hl=en), [preview assets](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en), [listing best practices](https://support.google.com/googleplay/android-developer/answer/13393723?hl=en).

## Candidate progress and remaining evidence

This table separates implemented source from deployment, configuration and real device evidence. Read the release record before marking a remaining gate complete.

| Area | Current candidate | Remaining release evidence |
| --- | --- | --- |
| Native payment navigation | Native UI and navigation controls replace the old website purchase route. | Inspect the final package and indirect links for prohibited external purchase paths. |
| Local origin | Gameplay and analytics source accepts the native HTTPS origin while preserving authenticated server identity. | Deployed endpoints and actual Android authentication, Premium reads and reporting must succeed. |
| Google Play Billing | Purchase/restore bridge, server validation, account binding, token deduplication, acknowledgement and notification handlers exist. | Merchant association, active products/base plans, release configuration and real lifecycle tests. |
| Release packaging | Release configuration supports protected signing inputs and disables cleartext/backup. | Real signed AAB, package/version/target SDK inspection, persistent upload-key custody and final dependency audit. |
| Reviewer access | Existing confirmed accounts can use normal password login. | Configure a private review account with the needed access and verify repeated sign-in. |
| Privacy and deletion | Native privacy, prominent entry and public-page source explain Google purchases, logs and a staff-assisted deletion request. | Live URLs, exact final statements and a fulfilled controlled-account deletion. |
| Functional readiness | Expanded native runtime, navigation, online/offline handling and smoke-test source exist. | Complete real quizzes, purchase/restore, score/feedback, languages, keyboard/back and network-recovery checks in the candidate. |
| Data safety | Eight data types mapped to source and aggregate production-log evidence. | Final artifact/provider reconciliation and saved form preview; no review submission is claimed. |

## Minimum functionality assessment

An owned WebView implementation is not automatically prohibited. Google's policy prohibits unauthorized website wrappers, low-value repetitive apps, and broken or insufficient functionality. ViralQuiz has interactive quizzes and original game flows, but the submitted package still has to work as an Android application. A blank screen, login loop, unreachable questions, broken back button, or placeholder payment button would be a concrete launch failure.

Sources: [functionality policy](https://support.google.com/googleplay/android-developer/answer/9898783?hl=en), [spam and WebView policy](https://support.google.com/googleplay/android-developer/answer/9899034?hl=en).

## Release evidence record

Before calling this release submitted or live, record all of the following in the release record, without secrets: source commit, AAB SHA-256, application ID, version name/code, target SDK, signing-certificate fingerprint, track, tested devices, test outcome, public privacy/deletion URLs, selected listing languages, and actual Play Console review/publication state.

No date for public availability should be promised before the Console state and Google review outcome are known.
