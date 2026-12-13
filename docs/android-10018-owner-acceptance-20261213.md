# Android 10018: internal publication and owner confirmation

Updated 13 December 2026 (Australia/Perth). This record adds the owner's
confirmation after the completed Internal testing publication. It does not
change the production release or purchase approval gates.

## Published artifact

The existing Google Play Internal testing track published version **10018 /
1.0.0** of `com.playviralquiz.mobile`. The release was named **10018 - Fresh
puzzles, progress and languages**. Console showed **Available to internal
testers**, with its last update displayed as **13 Dec 14:56, UTC+08:00**.
The Production track was not changed.

The published bundle was built from reviewed main commit
`0ae74fff2c1e4ca1f351a927a804931f439fee52`, source tree
`dd7812179996676cafa6bbf43e0a8ad8d673f45d`, by
[Android build run 49078629759](https://github.com/guguqi520/viralquiz-ai/actions/runs/49078629759).
Artifact ID: `16661326618`.

| Artifact binding | Recorded result |
| --- | --- |
| Signed AAB size | 4,504,473 bytes |
| Signed AAB SHA-256 | `422bdfd9ef3510713d560e5d2a0f6a64fb7402d2b9044f7efd0699bc5bf758d1` |
| Original upload certificate SHA-256 | `51d921758b9e1be35e8b853f765664b856917e317a0aaf0947ccd633343a92fe` |
| Strict signature verification | Passed; original upload identity retained |
| Asset verification | All 129 prepared public assets matched; all 508 nonsignature entries remained identical through signing |

An earlier candidate using the same version number was superseded before
upload and was never published. The source and bundle hashes above identify
the final published artifact.

## Acceptance evidence and its limits

| Evidence | Result and scope |
| --- | --- |
| Automated Android checks | [Run 49078186191](https://github.com/guguqi520/viralquiz-ai/actions/runs/49078186191) passed all 14 tests and 100 public page layout combinations. Its checked-out source tree matches the final published tree above. Coverage includes the ten UI languages and the daily entry with enlarged text. |
| Internal publication | The completed publication receipt recorded the exact bundle and the existing Internal testing track as available. |
| Owner confirmation | On 13 December 2026, the owner reported that the 10018 update was installed and working normally. Installation and general operation are **passed, owner-reported**. A precise device action time and a separate device log were not supplied. |

The owner confirmation is newer than the publication receipt, which had still
listed device installation as pending. Do not continue to describe the owner's
10018 update as unconfirmed. The general report does not separately establish
physical notification delivery, a new purchase, renewal, Restore, expiry or
account-deletion acceptance for this version. Earlier specific observations
remain attributed to their original version and evidence record.

## Shipped scope and subsequent work

Version 10018 includes ten UI languages, expanded public free puzzles, daily
progress, milestone badges and optional reminder controls. Traditional
Chinese, Indonesian and Korean have reviewed public free content; their
private Premium question and course pools remain closed. Social sign-in
providers remain disabled. iOS has no App Store publication claim.

The requested **Follow system** language behavior is subsequent development.
It is not part of the fixed 10018 artifact above, and this record does not
claim that another Android version has been built or released.

This evidence update requires no rebuild or repeated upload. Future source
changes continue through the existing reviewed-source, signing, verification
and release approval process. Payment and membership remain subject to their
unchanged server gates.
