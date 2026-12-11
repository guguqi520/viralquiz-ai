# Android first release: Google Play launch preparation

Status: preparation only; no store upload, review approval, or public release is claimed. The owner's prior instruction remains binding: finish Premium, native payments and release tests before uploading an unfinished app.

Research checked: 11 December 2026. The existing developer account is an organization account, as confirmed by the owner. Earlier project context records that the ViralQuiz AI app exists and identity, website and privacy setup have been completed; these records need a fresh Console check before relying on their current status. No duplicate account or app registration is needed.

## Release scope

Use the existing application ID `com.playviralquiz.mobile`. Keep Android development independent of iOS readiness.

The selected first release is the full Android experience: reviewed free quizzes, email account access, seven supported languages, working Premium content and native Google Play purchases. Android-first changes the platform priority; it does not lower the earlier quality requirement. Do not upload an unfinished app to a test or production track merely to make the release appear further along. Keep the website's existing Stripe checkout unchanged.

Sell digital memberships inside the Play-distributed application using Google Play Billing. Do not embed or link to the website's Stripe membership checkout. Links to account, help, privacy, or other pages must not lead onward to an alternative purchase flow prohibited by the payments policy. Audit indirect navigation as well as buttons. Google has a narrow exception for qualifying direct tips, but no exception should be assumed from the word “support”; exclude that external support-payment route from the native candidate until its exact treatment is reviewed.

Google permits consumption-only applications as a policy matter, but that is not the release scope selected for this project and must not be used to bypass the owner's instruction to complete native payments first.

Source: [Google Play Payments FAQ](https://support.google.com/googleplay/android-developer/answer/10281818?hl=en).

## Native purchase completion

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

- New mobile apps and updates must target Android 16 / API 36 or higher from 31 August 2026. The November 2026 extension date has already passed. Check the built artifact's manifest; a successful build on an API 35 emulator does not establish the target SDK.
- New Google Play apps use Android App Bundles and Play App Signing. Sign the upload bundle with the real upload key; do not present a debug-signed APK as store-ready.
- Preserve the application ID and use monotonically increasing Android version codes.
- Inspect the final merged permissions and all packaged native libraries. All-Java/Kotlin applications support 16 KB page sizes, while any bundled native shared libraries need their compatibility checked. Run a representative device/emulator test rather than relying only on the dependency list.

Sources: [Target API requirements](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en), [app signing](https://developer.android.com/studio/publish/app-signing), [16 KB compatibility](https://developer.android.com/guide/practices/page-sizes).

### Account access and deletion

The existing email verification experience creates an app account, so the deletion policy applies. Provide a prominent “Delete account” or “Request account deletion” entry in the account screen and a public web resource that remains usable after uninstalling the app. The web resource may offer a customer-service email or request form; automated deletion is not required by the cited policy. Name ViralQuiz and the operator, explain the request steps, and state which associated data is deleted or retained and why. Account disabling or clearing local storage is not account deletion. Ensure the operator can actually fulfill requests.

Provide reusable reviewer access in Play Console. A code delivered to the owner's inbox is not reliable review access. Do not embed a universal OTP, privileged token, or account bypass in the client. An ordinary dedicated review account with appropriate access, documented in the private Play Console fields, is the preferred route. Keep credentials out of Git, store-listing files, screenshots, and CI logs.

Sources: [account deletion requirements and acceptable web request methods](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en), [reviewer sign-in requirements](https://support.google.com/googleplay/android-developer/answer/15748846?hl=en).

### Privacy and declarations

Complete Data safety from the final Android build and deployed services. The draft in `mobile/store-listing/data-safety-draft.json` is a source-backed worksheet, not a submitted declaration. Existing code sends email/account authentication data and account-linked gameplay aggregates. The ordinary play flow requires login, so these collections must not be described as optional simply because promotional email is optional.

Data collected by owned WebViews and SDKs counts. Service providers processing only on the developer's behalf can be excluded from “sharing,” but not from “collection.” Verify each provider and purpose before selecting that exception. Local-only language and score storage is distinct from account-linked gameplay reporting. Do not declare collection of card numbers when the app neither handles nor stores them; separately inspect any purchase-history handling in the chosen profile.

Keep the privacy policy publicly accessible, non-geofenced, and readable without login. Complete the ads declaration, target-audience selection, content-rating questionnaire, and any Console-specific declarations accurately. There is no advertising network enabled in the source baseline; confirm the final package does not introduce one. Do not invent an age rating or select children as a target audience merely because the content is general-audience.

Sources: [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en), [prepare for review](https://support.google.com/googleplay/android-developer/answer/9859455?hl=en).

### Organization account and testing

The 12-testers / 14-continuous-days production-access requirement cited by Google applies to personal developer accounts created after 13 November 2023. The owner has confirmed an existing organization account, so do not present that personal-account requirement as a fixed wait for this project. Verify the organization account's actual status, app registration, upload permissions, and any applicable restrictions in Play Console.

An organization account requires verified business identity and contact information, including a D-U-N-S number where applicable. Do not re-register the account or replace the legal entity without checking the existing Console record. The known website operator is ROLY-POLIES PTY LTD; its public support email is `viralquizai@gmail.com`.

After the full release candidate meets the owner's pre-upload requirement, use internal testing and then the Console's appropriate release track. If Console product setup or real Play billing tests require a prior artifact upload, report that specific dependency and obtain the owner's direction rather than uploading an unfinished package contrary to the existing instruction. Internal testing and technical build success are not Google approval for production. Record real feedback and the exact tested artifact. OTP login, network recovery, Android back navigation, keyboard behavior, page layout, and the account deletion path need functional checks.

Sources: [personal account testing scope](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en), [developer identity requirements](https://support.google.com/googleplay/android-developer/answer/13628312?hl=en).

## Store listing materials

`mobile/store-listing/listings.json` contains seven language drafts. Each name is at most 30 characters, each short description at most 80, and each full description at most 4,000. The planned membership paragraph in each language must be included only after native purchases, renewal disclosure and Premium access are enabled and verified in the submitted build. The source file is a preparation artifact, not permission to publish unfinished capabilities.

Prepare actual Android screenshots from the release candidate. Do not present browser mock-ups as device-tested app screenshots. Required store assets include a 512 × 512 app icon, a 1024 × 500 feature graphic, and at least two phone screenshots. Keep textual screenshots localized for each store language. Avoid unsupported rankings, incentives, and claims that every historic question is available in all seven languages.

Sources: [listing fields and limits](https://support.google.com/googleplay/android-developer/answer/9859152?hl=en), [preview assets](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en), [listing best practices](https://support.google.com/googleplay/android-developer/answer/13393723?hl=en).

## Baseline findings to resolve before upload

These findings describe the source inspected before this Android release work and are not assertions that later fixes failed.

| Finding | Required evidence |
| --- | --- |
| The old preparation script copied the public website and retained purchase navigation. | Native package and runtime navigation use Play Billing and contain no prohibited external purchase route. |
| Capacitor used its local HTTPS origin, while gameplay/analytics edges accepted website origins only. | Actual Android authentication, gameplay reads, and aggregate reporting succeed with unchanged server authorization checks. |
| Google Billing bridge was catalog-only with purchases permanently disabled. | Real native purchase flow, provider verification, acknowledgement, notifications and Premium access pass the full release tests before upload. |
| No store upload key or release AAB was evidenced in the source baseline. | Real signed AAB, verified package/version/target SDK, and protected persistent upload-key custody. |
| Email OTP was the only visible login method. | Reviewer can repeatedly access submitted functionality without waiting for the owner to forward a code. |
| Privacy text mentioned requests but no prominent account deletion control existed. | Visible in-app entry and public deletion resource with an operational request path. |
| Existing emulator workflow proved activity launch, not real play. | Complete a quiz, inspect score/feedback, language continuity, login recovery, and device navigation in the candidate. |

## Minimum functionality assessment

An owned WebView implementation is not automatically prohibited. Google's policy prohibits unauthorized website wrappers, low-value repetitive apps, and broken or insufficient functionality. ViralQuiz has interactive quizzes and original game flows, but the submitted package still has to work as an Android application. A blank screen, login loop, unreachable questions, broken back button, or placeholder payment button would be a concrete launch failure.

Sources: [functionality policy](https://support.google.com/googleplay/android-developer/answer/9898783?hl=en), [spam and WebView policy](https://support.google.com/googleplay/android-developer/answer/9899034?hl=en).

## Release evidence record

Before calling this release submitted or live, record all of the following in the release record, without secrets: source commit, AAB SHA-256, application ID, version name/code, target SDK, signing-certificate fingerprint, track, tested devices, test outcome, public privacy/deletion URLs, selected listing languages, and actual Play Console review/publication state.

No date for public availability should be promised before the Console state and Google review outcome are known.
