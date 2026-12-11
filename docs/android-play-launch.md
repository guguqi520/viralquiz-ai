# Android first release: Google Play launch preparation

Status: the signed setup bundle `1.0.0` / `10000` is published and available to the sole authorized internal tester, `viralquizai@gmail.com`. Play Console shows the internal track Active and the release Not reviewed; production remains Inactive and unpublished. The owner explicitly approved the reusable account-level tester list for ViralQuiz internal testing only. The invitation has not been accepted and no installation, app sign-in or purchase/test completion is claimed. This limited internal release does not waive completion and verification of Premium, native payments and release tests before production.

Research and source review checked: 11 December 2026. The existing developer account is an organization account, as confirmed by the owner, and the ViralQuiz AI app already exists. The release owner has now saved the Console declarations for no ads, nongovernment, no financial functionality, no health functionality, Game / Trivia, five tags, support email and the HTTPS website. No duplicate account or app registration is needed. These saved setup fields are not a review submission or approval.

The existing ROLY-POLIES merchant profile is associated with the developer account. All three native products and their seven-language details have been saved as drafts, with actual option IDs recorded below. A payout bank/payment method, Google service-account/API/RTDN configuration and real purchase validation remain incomplete. Merchant association and draft product registration are not payment activation.

The owner approved correcting the previously submitted Australian GST declaration. Google Payments now shows GST registered **Yes**, ABN **63 619 779 378**, and status **Accepted**. The separate Digital app sales transaction-tax setting was then changed from No tax to seller-configured **10% GST**. Each saved Australian product row was read back with the unchanged final price: A$2.99, A$9.99 and A$79.99. No product was activated and no purchase occurred. Sources: [Google transaction-tax responsibilities](https://support.google.com/googleplay/android-developer/answer/138000?hl=en), [ATO GST](https://www.ato.gov.au/businesses-and-organisations/gst-excise-and-indirect-taxes/gst/how-gst-works?page_id=5739).

Current state reported by the release owner: PR #160 is merged, with baseline main commit `cfda3ea309d2c3bbcfea1f2a2efa252132beae83`, and GitHub sign-in succeeded. The signed setup AAB is version `1.0.0`, version code `10000`, SHA-256 `06baeffe3007d38d07b1ea9b37f94dacc5bbd81482bea00e2af6bedaac87d0ac`; its private signing identity is persisted outside Git. Google Play parsed the exact artifact as `10000 (1.0.0)`, min API 26, target SDK 37. After explicit owner approval, the reusable account-level list `ViralQuiz owner internal test` was created with only `viralquizai@gmail.com`, selected for this app and saved; reloading confirmed the checked list and Users 1. This resolved the earlier automatic approval-review block. Release 1 refreshed as Ready to release without warnings, and Save and publish plus the final confirmation succeeded. The [internal track](https://play.google.com/console/u/1/developers/5029281732752181477/app/4972601771025307645/tracks/4699040484345232520?tab=releases) now shows Active, latest `1.0.0 (10000) - internal setup`, Available to internal testers, one version code and Not reviewed. The UI release time is `11 Dec 14:01`, preserved as displayed without timezone conversion. Its seven-language release notes state that purchases are disabled. Google Cloud Console returned HTTP 403 after one recovery attempt, so no service-account, API authorization or RTDN setup is claimed.

## Release scope

PR #161 is merged as `21317642286660a4c18420de686f744f66d8db4b`, tree `0b46b89dd07c17fedd45a4381fcdd6ac788e30c7`. Its exact PR head passed Android compilation, three instrumentation tests on one emulator covering seven languages and billing backend verification (55 Node tests plus the composed PostgreSQL fixture). The actual PR test checkout was `4188e2c34fec4206db5e7ac7a012f5f3a099f7e9`. These checks are not real login or Play purchase evidence. All five main push workflows passed at `21317642286660a4c18420de686f744f66d8db4b`. The separate manual license-test build, run `48716866375`, succeeded on that main commit with version code `10001`. Its release BuildConfig has license-test purchasing enabled and production purchasing disabled. The unsigned AAB SHA-256 is `de95ce56f5581beda952847ba9d923289d960476878847ce6341f764813acc46`. It was signed offline with the existing upload certificate; signed AAB SHA-256 is `25fca1e1fb315a87c71415bb070acbcc52c3417ebacc535843dea7c2ecbc6ff1`, with all 457 original ZIP entries byte-identical. This `10001` candidate has not been uploaded or released and has not passed a real purchase test. It does not authorize publication or production purchases.

Use the existing application ID `com.playviralquiz.mobile`. Keep Android development independent of iOS readiness.

The selected production release is the full Android experience: reviewed free quizzes, email account access, seven supported languages, working Premium content and native Google Play purchases. Android-first changes the platform priority; it does not lower the production quality requirement. The owner has separately authorized the signed setup candidate for the internal track and sole tester `viralquizai@gmail.com` to complete the Play setup and test dependency. Production release remains unauthorized and disabled. Keep the website's existing Stripe checkout unchanged.

Sell digital memberships inside the Play-distributed application using Google Play Billing. Do not embed or link to the website's Stripe membership checkout. Links to account, help, privacy, or other pages must not lead onward to an alternative purchase flow prohibited by the payments policy. Audit indirect navigation as well as buttons. Google has a narrow exception for qualifying direct tips, but no exception should be assumed from the word “support”; exclude that external support-payment route from the native candidate until its exact treatment is reviewed.

Google permits consumption-only applications as a policy matter, but that is not the release scope selected for this project and must not be used to bypass the owner's instruction to complete native payments first.

Source: [Google Play Payments FAQ](https://support.google.com/googleplay/android-developer/answer/10281818?hl=en).

## Native purchase completion

The current candidate contains a native purchase/restore bridge, localized Play offer selection, server-side account binding and verification, token-hash deduplication, acknowledgement handling and authenticated notification processing. The release switches remain gated by environment and database configuration. This is implementation evidence, not evidence of a configured Play catalog, deployed production billing service or successful license-tester transaction.

The following identifiers were read from saved Play Console drafts. They are registered but not activated:

| Product | Registered Google Play product ID / option | Release behavior to verify |
| --- | --- | --- |
| Monthly membership | `general_premium_monthly_google` / base plan `monthly`; A$9.99 including GST | Localized Play price, monthly recurring period, initial purchase, renewal and cancellation. |
| Annual membership | `general_premium_annual_google` / base plan `annual`; A$79.99 including GST | Localized Play price, yearly recurring period, initial purchase, renewal and cancellation. |
| Three-day pass | `general_pass_3d_google` / BUY option `three-day`; A$2.99 including GST | One-time charge, server-controlled 72-hour entitlement, expiry and a deliberate repeat-purchase policy. |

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

The existing email verification experience creates an app account, so the deletion policy applies. The current candidate now provides a prominent account/privacy entry and an `account-deletion.html` page that is accessible before login. It prepares an email to `viralquizai@gmail.com`, explains ownership verification, identifies removed data and retained exceptions, and separates account deletion from Google Play subscription cancellation. The public resource `https://playviralquiz.com/account-deletion.html` is deployed and was verified to return HTTP 200. Actual staff fulfilment of a controlled deletion request remains to be verified; a live page is not proof of completed deletion.

A customer-service email or request form is an acceptable web request method; automated deletion is not required by the cited policy. Opening the mail draft, disabling an account or clearing local storage does not itself delete the account. Test a controlled account through the complete staff-assisted deletion process, including associated profile, preference, consent, game and membership records.

Two reviewed, inactive database deltas are installed: `20261211045824_google_play_license_test_access_disabled_v1` and `20261211050002_google_play_reviewer_access_disabled_v1`. Both policies remain false with null approval fields, and both approval-account tables are empty. Private helpers and forced RLS were verified; original Stripe and production Google function bodies/full definitions and existing shared gates are unchanged. No reviewer account, receipt, credential, catalog, worker or schedule was created or enabled. Reviewer windows are limited to 90 days and require explicit maintenance for every continuing review period; this installation alone is not reusable reviewer access.

Provide reusable reviewer access in Play Console. The native candidate now supports normal password authentication for an existing confirmed account, while retaining normal email-code login. A dedicated reviewer account and its entitlements still need to be configured and tested; the existence of the login method does not establish that access. A code delivered to the owner's inbox is not reliable review access. Do not embed a universal OTP, privileged token or account bypass in the client. Keep the private review credentials out of Git, store-listing files, screenshots and CI logs.

Sources: [account deletion requirements and acceptable web request methods](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en), [reviewer sign-in requirements](https://support.google.com/googleplay/android-developer/answer/15748846?hl=en).

### Privacy and declarations

`mobile/store-listing/data-safety-draft.json` now maps the current candidate and non-PII production aggregates to eight Google data types. It contains proposed Console answers, exact purposes, evidence, provider exceptions and remaining release checks. The eight-type Console form is saved as a draft, not submitted for final review. The selected full release includes native purchases even though their real configuration and tests remain release gates.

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

The public privacy and account-deletion URLs are deployed and verified HTTP 200; the seven-language pages and native privacy/deletion links are present. Keep their Android purchase, network-log, approximate-location and Premium answer-check disclosures aligned with the submitted build. Actual deletion fulfilment remains unverified. Ads, government, financial and health declarations and the eight-type Data safety draft are saved; no final review submission is claimed. The owner explicitly chose a 13+ target audience, but that age selection has not been saved in Console because reviewer access is a prerequisite. Content rating/IARC remains separate and must not be inferred from the 13+ marketing audience. “No financial functionality” does not remove the Purchase history disclosure for membership transactions.

Policy definitions: [Google Data safety](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en), [Android data-use examples](https://developer.android.com/privacy-and-security/declare-data-use). Provider field evidence: [Supabase auth audit records](https://supabase.com/docs/guides/auth/audit-logs), [Supabase technical log fields](https://supabase.com/docs/guides/observability/log-field-reference). The specific classifications above are this project's source/production assessment, not a Google certification.

### Organization account and testing

The 12-testers / 14-continuous-days production-access requirement cited by Google applies to personal developer accounts created after 13 November 2023. The owner has confirmed an existing organization account, so do not present that personal-account requirement as a fixed wait for this project. Verify the organization account's actual status, app registration, upload permissions, and any applicable restrictions in Play Console.

An organization account requires verified business identity and contact information, including a D-U-N-S number where applicable. Do not re-register the account or replace the legal entity without checking the existing Console record. The known website operator is ROLY-POLIES PTY LTD; its public support email is `viralquizai@gmail.com`.

Console required a Billing-capable artifact before the first one-time product could be created. Uploading the approved signed `10000` bundle unlocked draft product setup; that setup bundle is now published only to the authorized internal track. The account-level reusable list is approved for ViralQuiz internal testing only, with a single selected tester. The [internal testing invitation](https://play.google.com/apps/internaltest/4699040484345232520), opened under `viralquizai@gmail.com`, showed an invitation for `com.playviralquiz.mobile (unreviewed)` and an Accept invite control. The default non-listed Google account was denied access. Accept invite has not been selected: installation, app sign-in, gameplay and purchase acceptance remain unverified. Do not broaden the tester group or enable production. Internal availability and technical build success are not Google review approval. Record real feedback and the exact tested artifact. OTP login, network recovery, Android back navigation, keyboard behavior, page layout and the account deletion path still need functional checks. An internal tester is not automatically a Google Play license tester; license-tester setup remains incomplete and the test payment instrument must be verified before a test purchase.

Sources: [personal account testing scope](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en), [developer identity requirements](https://support.google.com/googleplay/android-developer/answer/13628312?hl=en).

## Store listing materials

`mobile/store-listing/listings.json` contains the seven-language copy; those listing texts and the existing app icon have been saved in Console. `mobile/store-listing/products.json` records the actual three draft products, seven product-localization sets, saved option IDs and verified Australian GST-inclusive prices. Other regions, activation and the runtime catalog seal still require review. Each listing name is at most 30 characters, each short description at most 80, and each full description at most 4,000. The planned membership paragraph in each language must be included only after native purchases, renewal disclosure and Premium access are enabled and verified in the submitted build. The source file is a status/preparation artifact, not permission to publish unfinished capabilities.

Prepare actual Android screenshots from the release candidate. Do not present browser mock-ups as device-tested app screenshots. Required store assets include a 512 × 512 app icon, a 1024 × 500 feature graphic, and at least two phone screenshots. Keep textual screenshots localized for each store language. Avoid unsupported rankings, incentives, and claims that every historic question is available in all seven languages.

Existing seven-language emulator screenshots cover home, empty sign-in/password, signed-out plans and account deletion. They do not show actual gameplay or successful membership access. The owner approved local size normalization of the generated brand-only feature graphic. The final `mobile/store-listing/assets/feature-graphic-1024x500.png` is exactly 1024 × 500 RGB PNG with no alpha, SHA-256 `b0a9f8ec656531e588d1f152568fe8a62cd3ec2054ecf4483d46328c031f640f`. It has been uploaded, its dimensions accepted by Play, attached to the default store listing and saved as a draft. The image contains only the shared ViralQuiz brand name; translations without graphic overrides inherit the default graphic. It is promotional art, not a gameplay screenshot. Genuine gameplay capture must use normal authenticated play in the same persistent WebView, then capture the question, explanation and real result for each language; do not inject a session or bypass the email gate to manufacture screenshots.

Sources: [listing fields and limits](https://support.google.com/googleplay/android-developer/answer/9859152?hl=en), [preview assets](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en), [listing best practices](https://support.google.com/googleplay/android-developer/answer/13393723?hl=en).

## Candidate progress and remaining evidence

This table separates implemented source from deployment, configuration and real device evidence. Read the release record before marking a remaining gate complete.

| Area | Current candidate | Remaining release evidence |
| --- | --- | --- |
| Native payment navigation | Native UI and navigation controls replace the old website purchase route. | Inspect the final package and indirect links for prohibited external purchase paths. |
| Local origin | Gameplay and analytics source accepts the native HTTPS origin while preserving authenticated server identity. | Deployed endpoints and actual Android authentication, Premium reads and reporting must succeed. |
| Google Play Billing | Purchase/restore and server lifecycle implementation exist; merchant is associated; all three draft products and actual option IDs exist; AU GST and unchanged final prices verified. | Payout bank method, regional/product activation, service-account/API/RTDN setup, release configuration and real lifecycle tests. Google Cloud Console remains blocked by HTTP 403 after one recovery attempt. |
| Release packaging | Exact signed setup AAB `1.0.0` / `10000` is published on the Active internal track and Available to internal testers; Not reviewed. | The invitation has not been accepted; installation and real app acceptance remain pending. Signed license-test candidate `10001` has not been uploaded. Production remains Inactive and unpublished. |
| Reviewer access | Existing confirmed accounts can use normal password login. | Configure a private review account with the needed access and verify repeated sign-in. |
| Privacy and deletion | Seven-language pages and native entries are present; public privacy/deletion URLs are deployed and verified HTTP 200. | Keep statements aligned with the final artifact and verify a fulfilled controlled-account deletion. |
| Functional readiness | Expanded native runtime, navigation, online/offline handling and smoke-test source exist. | Complete real quizzes, purchase/restore, score/feedback, languages, keyboard/back and network-recovery checks in the candidate. |
| Data safety | Eight data types mapped to source and aggregate production-log evidence; Console draft saved. | Final artifact/provider reconciliation and final preview; no final review submission is claimed. |
| Target audience | Owner explicitly chose 13+. | Console selection is not saved because reviewer access is a prerequisite; IARC/content rating remains a separate step. |
| Internal tester access | Owner explicitly approved the reusable account-level list for ViralQuiz only. `ViralQuiz owner internal test` is saved, selected and reload-verified with one user, `viralquizai@gmail.com`; that account can view its invitation. | Accept invite, installation and app tests remain pending. Non-listed default account access was denied. No Google Play license-tester configuration or backend account approval is claimed. |

## Minimum functionality assessment

An owned WebView implementation is not automatically prohibited. Google's policy prohibits unauthorized website wrappers, low-value repetitive apps, and broken or insufficient functionality. ViralQuiz has interactive quizzes and original game flows, but the submitted package still has to work as an Android application. A blank screen, login loop, unreachable questions, broken back button, or placeholder payment button would be a concrete launch failure.

Sources: [functionality policy](https://support.google.com/googleplay/android-developer/answer/9898783?hl=en), [spam and WebView policy](https://support.google.com/googleplay/android-developer/answer/9899034?hl=en).

## Release evidence record

Before calling this release submitted or live, record all of the following in the release record, without secrets: source commit, AAB SHA-256, application ID, version name/code, target SDK, signing-certificate fingerprint, track, tested devices, test outcome, public privacy/deletion URLs, selected listing languages, and actual Play Console review/publication state.

No date for public availability should be promised before the Console state and Google review outcome are known.
