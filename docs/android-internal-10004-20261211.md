# Android internal release 10004 — Purchase Recovery

On 11 December 2026, after the owner's explicit approval for this specific
publication, Google Play showed **Active** and **Available to internal testers**
for `1.0.0-license-test (10004) - Purchase Recovery`. The release remained
**Not reviewed**. The displayed release time was `11 Dec 23:40`, preserved as
shown. This publication did not create a production release or enable purchases
in the backend.

## Build and signing evidence

| Item | Value |
| --- | --- |
| Package | `com.playviralquiz.mobile` |
| Version | `1.0.0-license-test` / `10004` |
| Source | `6059c2d72beba15286ab09499eedac208c0dfd45` |
| Build | [Actions run 48813953184](https://github.com/guguqi520/viralquiz-ai/actions/runs/48813953184), run 90, success |
| CI artifact | `16539030032` |
| CI ZIP SHA-256 | `3e37ef0c9169e3eca87ba68a688d302e2385be86a606535dca8bb9381fde73c5` |
| Unsigned AAB SHA-256 | `31de529271787aa5b71252bd3c0e0243a4a1932725712480c6b5d86e81057f2f` |
| Signed AAB SHA-256 | `ed8895c014f77fcb7cbab1d6784a178efca570dc9ce932e8c00ad72e9d953a09` |
| Signed AAB size | 3,869,504 bytes |
| Existing upload certificate SHA-256 | `51d921758b9e1be35e8b853f765664b856917e317a0aaf0947ccd633343a92fe` |
| Compiled purchase mode | License test; production capability false |
| Android | Minimum API 26, target SDK 37, release not debuggable |

The manual build used the reviewed main branch and explicit version code 10004.
The pre-upload Play bundle inventory contained only 10000, 10002 and 10003.
All build steps, packaging tests, actual manifest checks and compiled-mode checks
passed. The downloaded CI ZIP matched GitHub's digest.

The existing upload-key backup was restored in an owner-only directory, and its
public certificate matched the established upload identity. No new key was
created. Java's standard JAR signer used SHA256withRSA and SHA-256; strict
verification passed against that identity. All 469 original unsigned-bundle
payload entries remained byte-identical after signing. No private key or
password was uploaded to GitHub, Google Play or these records.

## Play publication

- [Internal track](https://play.google.com/console/u/1/developers/5029281732752181477/app/4972601771025307645/tracks/4699040484345232520?tab=releases)
- [Release 4](https://play.google.com/console/u/1/developers/5029281732752181477/app/4972601771025307645/tracks/4699040484345232520/releases/4/details)
- The uploaded AAB parsed as `10004 (1.0.0-license-test)`, API 26+, target 37.
- Preview reported **Ready to release**, with no loss of supported devices.
- Automatic approval review initially rejected the final publish action because
  authorization for this exact release was missing. No workaround was used.
  The owner then explicitly approved publication of 10004 to the existing
  internal track. Save and publish and its confirmation completed successfully.
- The selected `ViralQuiz owner internal test` list still contained one user.
  No tester or list was added, removed or broadened.

The English release notes describe purchase/restore reliability, clearer
membership-confirmation progress and recovery on returning to the app.

## Scope of acceptance

The 10004 binary includes the reviewed purchase/restore client improvements.
Its source and signature checks do not establish installation through Play or
actual licensed purchase, restoration, renewal, expiry or refund behavior.

Separately, the authenticated RTDN test was received and encrypted in the
database; the owner's read-only API check successfully read the three active
reviewed products and a voided-purchase sample page (zero rows, no next page).
Earlier Scheduler preparations stopped with `BILLING_NOT_ENABLED`. After the
owner linked a billing account, the next preparation passed billing but stopped
with `IAM_PERMISSION_CHECK_FAILED` before job creation or any IAM grant. The
specific cause still requires the new read-only diagnostic. Actual maintenance
remains unverified.
Post-publication database inspection still found production/test/worker gates
false, zero purchases and zero approved test accounts.

The signed AAB, exact CI ZIP and provenance were retained in the delivery archive
`ViralQuiz_Android_Internal_10004_20261211.zip`; its SHA-256 is
`534df7b949a02fd7a77f43d09e22501b0ab19e64a6e677794557fe8bb050d08f`.
Install through the approved Play invitation for billing acceptance; the CI debug
APK is not equivalent to the Play-distributed signed release.
