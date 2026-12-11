# Android 10003: published internal test update

Recorded on 11 December 2026. Google Play showed **Available to internal testers** for `1.0.0-license-test (10003) - Account and Practice`, with Internal testing Active and one version code. The release remained **Not reviewed**. Production was separately read back as **Inactive**, with the message shown before a first production release.

## Exact source and bundle

| Field | Verified value |
| --- | --- |
| Application ID | `com.playviralquiz.mobile` |
| Version name / code | `1.0.0-license-test` / `10003` |
| Source commit | `03a381436be66bbe6d0060c94a292ecf4d80f853` |
| Build workflow / run | `android-debug-device-build.yml` / [48784798554](https://github.com/guguqi520/viralquiz-ai/actions/runs/48784798554) |
| Build event / result | Manual `workflow_dispatch` on `main` / success, first attempt |
| Inputs | `license_test_purchases=true`, `version_code=10003` |
| Artifact ID | `16523855935` |
| CI artifact ZIP bytes / SHA-256 | `10669132` / `2160379689a252f05f996960c02946fc2ecc8016d25b20cbda25215a70396707` |
| Unsigned AAB bytes / SHA-256 | `3823855` / `42848ade76a127b9142f44692fc2cdf7be441453445f6de7b22e47074aaa5f22` |
| Signed AAB bytes / SHA-256 | `3867858` / `65c6e4f2f1cb41042a78ddc8e16466fb1df7c87ebba48ec7cfafb5dc6ce2d044` |
| Existing upload certificate SHA-256 | `51d921758b9e1be35e8b853f765664b856917e317a0aaf0947ccd633343a92fe` |
| Minimum / target SDK | `26` / `37` |
| Release flags | `debuggable=false`, `usesCleartextTraffic=false`, `allowBackup=false` |
| Purchase switches | Production false; gated license-test capability true |

The coordinator matched 33 public source files to the exact Git commit and verified 21 directly copied packaged assets byte-for-byte. The actual AAB protobuf manifest agreed with the independent release manifest. The existing upload key signed the bundle; no key was created or rotated. Strict signature verification passed, the embedded certificate matched, all 469 original entries remained byte-identical and only three signature entries were added. Private signing files were unchanged.

The separately retained preparation receipt has SHA-256 `bf70031cbe6785a45bf590b45981c11af80f6e7054b5f7b655c947712709681a`. Its `PREPARED_NOT_UPLOADED` state is the historical signing checkpoint and has not been rewritten after publication. This later release record documents the subsequent store action.

## Play publication evidence

- [Release 3 details](https://play.google.com/console/u/1/developers/5029281732752181477/app/4972601771025307645/tracks/4699040484345232520/releases/3/details): `1.0.0-license-test (10003) - Account and Practice`; Available to internal testers; Internal testing; `Released on 11 Dec 20:52`, preserved as displayed.
- The signed file was uploaded through the internal-release form. Play parsed version 10003, API 26+, target 37 and all ABIs. The preview reported Ready to release and no lost supported devices.
- Save and publish and its confirmation completed. The internal track showed Active, latest 10003, one version code and Not reviewed. The release details listed 10003 as new and 10002 as deactivated; the original 10002 evidence remains historical.
- The Testers tab still showed the selected `ViralQuiz owner internal test` list and Users 1. No tester was added or removed.
- [Production](https://play.google.com/console/u/1/developers/5029281732752181477/app/4972601771025307645/tracks/production) was read back as Inactive. No production release was created or submitted.

## Changes included

The package includes the normal six-digit-code password-reset screen, the current public Skill Paths curriculum and ongoing-practice interface, the corrected signed-in nonmember message, and the previously prepared account/privacy controls. Seven application languages remain supported. Private question content is not embedded in the app bundle.

The signed-in nonmember screen now has one access notice and a plans link. Signed-out or expired-session paths retain the sign-in action. Authentication, entitlement checks and purchase boundaries were not relaxed.

## Accepted checks and their limits

Final [authenticated run 48784623889](https://github.com/guguqi520/viralquiz-ai/actions/runs/48784623889), job `149981660670`, succeeded on the same source commit. It used the ordinary password form and a non-administrator account, completed five English free questions with feedback and a score of three, verified the real `403 / entitlement_not_available` response, and signed out through the normal UI. JUnit recorded one test, zero failures/errors/skips and 25.747 seconds. The coordinator visually checked the corrected single-notice screenshot.

Curated artifact `16522073582` is 953856 bytes, SHA-256 `aefe51f1ee2186ec0b0e27f6bba54c480412d093916df4e1846db301169bf3ff`. See the [full acceptance record](android-authenticated-acceptance-20261211.md), including the earlier failed and first-success checkpoints.

All six push workflows on the source commit succeeded, including [Pages deployment and exact live version checks](https://github.com/guguqi520/viralquiz-ai/actions/runs/48784330540), Android build, the public seven-language emulator suite, training validation, mobile structure and parallel release quality. These source checks are distinct from the ordinary-account English acceptance.

The authenticated emulator APK was built separately from the uploaded release AAB. These results do not establish Play installation, a physical device run, a paid Premium journey, purchase/restore/renewal/refund behavior, OTP deliverability, completed account deletion or Google review approval. The three Play products, API/RTDN setup and real payment acceptance remain unfinished. Production purchasing stays disabled. No Apple signing, TestFlight or App Store distribution follows from this record.

## Release notes saved in Console

Default locale: `en-US`.

> Internal testing update:
> - Reset your password using a six-digit email code.
> - Clearer member access messages after sign-in.
> - Updated Skill Paths and ongoing practice screens.
> - Updated account and privacy controls.

Remaining work: [Android launch preparation](android-play-launch.md).
