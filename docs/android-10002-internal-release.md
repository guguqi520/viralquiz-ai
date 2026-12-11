# Android 10002 — Internal testing release

## Published scope

On **11 December 2026 at 16:16 GMT+8 (08:16 UTC)**, the release coordinator observed Google Play accepting and publishing **1.0.0-license-test (10002) - Skill Paths** to the existing Internal testing track. The final track UI showed **Active**, **Available to internal testers**, one version code, and **Not reviewed**. The existing one-user tester list was retained without a list change. The production track showed **Inactive** and no release.

This is a record of the coordinator's live Console observation. It is not a claim of public availability, production approval, paid-purchase success, restore success, or a completed authenticated gameplay test.

- [Internal track](https://play.google.com/console/u/1/developers/5029281732752181477/app/4972601771025307645/tracks/4699040484345232520?tab=releases)
- [Release details](https://play.google.com/console/u/1/developers/5029281732752181477/app/4972601771025307645/tracks/4699040484345232520/releases/2/details)

## Exact binary identity

| Field | Value |
| --- | --- |
| Package | `com.playviralquiz.mobile` |
| versionCode | `10002` |
| versionName | `1.0.0-license-test` |
| Build source | `f1fa11f0289633ac1235ce341f84be53db51f6f8` |
| Build run | [48737483454](https://github.com/guguqi520/viralquiz-ai/actions/runs/48737483454) |
| Signed AAB bytes | 3,806,755 |
| Signed AAB SHA-256 | `4de747deff4e917fc0b783ad80c9e38cbb09774d889b9de2c3bce38609d8fef8` |
| Upload certificate SHA-256 | `51d921758b9e1be35e8b853f765664b856917e317a0aaf0947ccd633343a92fe` |
| Minimum / target API | 26 / 37 |
| Compiled production purchase gate | false |
| Compiled license-test capability | true; still requires authorized fresh server context |

The uploaded bytes were the previously verified signed candidate. Its original filename and provenance intentionally retain their historical `PREPARED` label: those artifacts are immutable build-time evidence, not a current deployment status feed. No new key, new binary, or replacement build was made for this release record.

## Accepted release notes

All seven locale blocks in [the exact release notes](../mobile/release-notes/android-10002.txt) were accepted by the Console: `en-US`, `zh-CN`, `es-ES`, `pt-BR`, `ja-JP`, `de-DE`, `fr-FR`.

Release-notes SHA-256: `6a2944524827e2b4db52bb32a1725d1ad46e4ce025a072fcf7552a10b7615034`.

The notes describe the guided Skill Paths and public worked examples present in this binary, navigation and Japanese copy updates, and unavailable in-app purchases. They do not describe the later matched-course extension as already included.

## Concurrent Premium changes

This binary predates [PR #168](https://github.com/guguqi520/viralquiz-ai/pull/168), merged as `031d6ca34acacde8970924cad5ad165ed9727398`. The later source adds matched Logic and Numbers units and further public methods. Its successful website deployment does not change the resources already packaged in 10002. See [mobile and Premium integration status](mobile-premium-integration-status.md).

## Validation boundary

The build, artifact identity, manifest, compiled flags, packaged source resources, and signature were verified before upload. The release coordinator verified the actual Internal testing publication and inactive production track. Ordinary-account login acceptance, entitled course completion, actual Google Play test purchase, restore and cancellation remain separate work. This record contains no credentials, user sessions, paid question payloads, or receipt tokens.

