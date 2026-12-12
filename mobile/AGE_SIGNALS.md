# Android Play Age Signals

The Android package uses the official Play Age Signals SDK `0.0.6`. This is
an in-memory suitability check for new play, protected content, account
creation and new purchases. Membership remains a server decision. The
website and iOS retain their existing behavior.

## Decision and lifecycle

The native bridge reads the supported feature set before requesting any age
range. An explicitly empty feature set permits the existing baseline flow.
Mandatory sharing requires a valid range with a lower bound of at least 13,
a recognized source and no pending or declined significant change. Unknown
features, incomplete ranges, provider errors and timeouts remain restricted.
An age range is not an identity, an adult label or proof of initial parental
approval. A null significant-change state is not a parental-consent result.

Passive reads never open verification UI. Authenticated entry into a protected
page may make one passive read; interactive access requests require an
explicit user action. Decisions last at most 60 seconds in memory. Background,
account and navigation changes invalidate them, and stale callbacks cannot
resume a previous account or game. Native checkout independently obtains a
fresh decision immediately before launching the Play purchase flow.

Restricted play pauses actual answers, advancement, countdowns, reaction-time
measurement and automatic media. It also fences protected reads, training
writes and the gameplay analytics queue. Resuming does not charge the player
for time spent waiting. No raw age signal is stored in the profile, analytics,
marketing preferences or membership tables. Android Capacitor bridge payload
logging is disabled.

## Existing account access

The account-management route remains available for sign-in to an existing
account, Restore, subscription management and account deletion. Management
OTP requests use `create_user:false` and do not collect new profile age or
marketing preferences. Membership display uses the content-free billing
context; failures remain unavailable rather than displaying a false Free or
Premium result. These exceptions do not grant new protected content or a new
purchase. Ordinary authentication and server authorization still apply.

## Validation boundary

Local policy fixtures, Java flow tests, prepared-asset interaction tests and
Android WebView layout tests exercise the implementation without creating
real identities, purchases or Play age-verification results. Synthetic lesson
prerequisites and notice-layout evidence are explicitly labeled. Real provider
verification, supervised-account behavior, significant-change decisions and
app-approval withdrawal operations require separate acceptance. The code does
not configure Play Console age ranges or product age ratings, notify families,
or establish regional legal compliance.

Adding this code, building it or signing an AAB does not upload to Play or
activate production billing. Existing release approvals and store-submission
gates remain in force.

## Official references

- [SDK setup](https://developer.android.com/google/play/age-signals/use-age-signals-api)
- [Request age signals](https://developer.android.com/google/play/age-signals/request-age-signals)
- [Response meanings](https://developer.android.com/google/play/age-signals/understand-age-signals-responses)
- [Data-use terms](https://developer.android.com/google/play/age-signals/overview)
- [Revoked app approval](https://developer.android.com/google/play/age-signals/revoked-app-approval)
