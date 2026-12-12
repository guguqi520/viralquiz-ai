# Android Play Age Signals bridge

The Android bridge uses `com.google.android.play:age-signals:0.0.6`. The existing
Android installer copies and registers `ViralQuizAgeSignalsPlugin` and its
request flow. This is preparation for age-appropriate behavior. It does not
verify the app account's identity, change membership, enable checkout, or
establish that a released binary has received a real Play signal.
The downloaded 0.0.6 AAR declares minimum Android API 24, while the setup page
describes API 23+. Both are below this app's existing API 26 minimum. Its manifest
adds a non-exported consent-wrapper activity and no new requested permission.

## Contract

`ViralQuizAgeSignals.read()` queries `getApplicableAgeFeatures()` first. A
successful empty feature set returns `applicability: "optional"` without
requesting sharing or reading an age range. `MANDATORY_SHARING` returns
`"required"` and performs a passive `checkAgeSignals()` call. `read()` never
invokes the SDK method that can display sharing UI.

`ViralQuizAgeSignals.requestAccess({userInitiated: true})` is reserved for an
explicit user action. It also obtains fresh features and stops for optional
users. For a required user it calls `requestAgeSignalsAccess(Activity)`. Only
an actual `SHARED` result leads to `checkAgeSignals()`. `NOT_SHARED` and
`VERIFICATION_REQUIRED` return without requesting a range. The boolean is a
guard against accidental calls, not proof of a trusted user gesture.

Every response has these fields. Nulls are explicit JSON nulls.

| Field | Values and meaning |
| --- | --- |
| `schemaVersion` | `1` |
| `provider` | `google_play_age_signals` |
| `sdkVersion` | `0.0.6` |
| `applicability` | `required`, `optional`, or `unknown` |
| `accessStatus` | SDK `SHARED`, `NOT_SHARED`, `VERIFICATION_REQUIRED`, or null when not queried |
| `ageLower` | Inclusive lower age bound, 0–18, or null |
| `ageUpper` | Inclusive upper age bound, 2–18, or null for the highest open band / no range |
| `ageRangeSource` | `TIER_A`, `TIER_B`, `TIER_C`, `TIER_D`, or null |
| `significantChangeStatus` | `APPROVED`, `PENDING`, `DECLINED`, or null |
| `errorCode` | Fixed error name, or null |

An error obtaining features stays `unknown`; it is never treated as optional.
A failure after mandatory sharing was established retains `required`. Unknown
enums, missing sources and inconsistent ranges do not yield usable ages. A
passive read with no age returns `AGE_RANGE_UNAVAILABLE` and **does not invent**
`NOT_SHARED` or `VERIFICATION_REQUIRED`. A UI can offer the explicit access
action to obtain that distinction. First-use access and passive behavior still
require validation on a Play-installed build.

The source tiers describe different methods, not interchangeable identity
verification: A is user-provided age, B is guardian-managed age, and C/D use
Google's documented assessment/verification methods. A non-null, valid range
is necessary before using its lower bound to evaluate the app's 13+ policy.
A null significant-change status is not an assertion of parental approval.
`DECLINED` concerns a significant change; `NOT_SHARED` concerns sharing.
Neither is serialized as a generic app-approval revocation.

## Native purchase boundary

The native Billing `purchase()` method runs a fresh, non-UI read through the
same provider/flow after matching the current product and offer, immediately
before the final launch transition. JavaScript age or approval flags are not
accepted. Only an explicitly optional result, or a valid required range with
lower bound at least 13 and no pending/declined significant change, permits
that transition. Unknown/error/missing results reject the new checkout.

This is an additional prerequisite, not a replacement for compiled purchase
mode, server context, account binding, offer, or membership verification. The
original 15-second checkout deadline includes both product lookup and this
age check; an age callback cannot extend it. Backgrounding cancels an
unlaunched preparation and invalidates queued purchase contexts, so an old
click cannot launch after returning to the app. An already-open Play payment
panel keeps its existing exclusivity and restore-recovery behavior. Restore,
receipt delivery, account management and cancellation are not age-gated by
this native new-purchase check.

## Lifecycle and data handling

One request runs at a time, with a 15-second deadline and no automatic retries.
That limit bounds one SDK request chain; it is not a deadline for a person to
complete verification. After `VERIFICATION_REQUIRED`, the user can complete the
Play flow in their own time and request a new check when they return.
Calls started or completed while the activity changes to the background are
invalidated. Late callbacks cannot settle a replacement request. Foregrounding
does not automatically display system UI or query Play; the web controller
must make a fresh read when it needs a decision. This also applies if a sharing
activity causes the app to pause: any provider-side choice may complete, but
the old response is discarded and a fresh foreground read is needed.

Only the current callback carries the range. There is no Preferences/file
storage, cross-request signal cache, analytics, marketing update, custom
backend request, or age-to-account link. The bridge never reads `installId` or
`significantChangeApprovalDate`, never logs a signal, and never forwards SDK
exception messages. Android bridge logging must remain disabled because
Capacitor's debug logger can print successful plugin responses.

The SDK exposes no dedicated Play-account-change callback in this integration.
It also provides no initial parental-consent boolean or generic client-side
revocation field. Google describes revoked approvals through Family Link and
the Console. Console approval handling, significant-change declarations and
any later install-ID matching process remain separate work; this client does
not implement or claim a server revocation feed.

## Validation and remaining release work

Run `python3 -m unittest tests.test_mobile_age_signals -v` for the actual Java
flow with synthetic callbacks and installer contracts. These tests cover
optional non-collection, required sharing states, malformed/unknown results,
all source and significant-change values, under-13 ranges, timeout, concurrent
calls, background transitions and stale responses. They do not contact Play.
The direct native purchase guard is exercised on the JVM with the actual
shipped flow and purchase gate, including fresh-read, deadline and pause
cases. The Android build workflow runs this required module after provisioning
Java; missing Java fails instead of silently skipping the gate.
The Android build must separately compile against the real pinned SDK.

Before activating a new release, review the SDK terms and applicable Play
configuration, then validate on Play-installed devices/accounts that actually
exercise the relevant feature/status. Required verification, supervised
signals, optional regions, returning from Play/Family Link, and any configured
significant-change response need real coverage. Emulator mocks and compilation
cannot establish those provider behaviors or regional compliance. Initial
consent and revoked app approval must not be asserted from an absent field.

## Primary references

- [SDK setup and minimum Android version](https://developer.android.com/google/play/age-signals/use-age-signals-api)
- [SDK release notes](https://developer.android.com/google/play/age-signals/release-notes)
- [Request flow and sharing statuses](https://developer.android.com/google/play/age-signals/request-age-signals)
- [Age range and significant-change response semantics](https://developer.android.com/google/play/age-signals/understand-age-signals-responses)
- [Public manager methods](https://developer.android.com/google/play/age-signals/reference/com/google/android/play/agesignals/AgeSignalsManager)
- [SDK errors](https://developer.android.com/google/play/age-signals/reference/com/google/android/play/agesignals/model/AgeSignalsErrorCode)
- [Fake manager testing](https://developer.android.com/google/play/age-signals/test-age-signals-api)
- [Revoked app approvals](https://developer.android.com/google/play/age-signals/revoked-app-approval)
