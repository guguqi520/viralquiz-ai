# Offline AdMob configuration check for Android

This tool reads local files only. It does not sign an app, change Gradle settings,
grant approval, request an ad, or upload anything. The signed release
workflow defaults to disabled ads even for production purchase builds. For demo APK and device evidence use the existing
[demo acceptance procedure](../mobile/ANDROID_AD_DEVICE_ACCEPTANCE.md).

## Check an existing signed candidate

Obtain the original artifact ZIP, its SHA-256 from the trusted GitHub Actions
artifact record, and the reviewed main SHA from the same signed run. Keep the
ZIP outside the repository. Supply all three inputs together.

```sh
python tools/verify_android_admob_candidate.py \
  --candidate "$CANDIDATE_ZIP" --artifact-sha256 "$GITHUB_DIGEST" --commit "$MAIN_SHA"
```

This checks the expected disabled mode by default. It verifies the ZIP digest,
member checksums and bundle size/hash, main dispatch metadata, and the release
BuildConfig and APK manifest reported by the workflow. It checks the app package,
version, mode, unit, app ID, delayed measurement and absence of the AD_ID
permission. A mismatch exits nonzero with a fixed reason code. No ID is printed.

## Compare a privately reviewed production plan

Use the flag below only with an existing reviewed plan. Keep the file outside the
checkout and out of logs. Supply just these keys as a JSON object on stdin.

| Key | Required value |
| --- | --- |
| viralquizAdsMode | String `production` |
| viralquizEnableProductionAds | JSON boolean true reflecting existing approval |
| viralquizAdMobAppId | Reviewed Android AdMob app ID |
| viralquizAdMobInterstitialId | Reviewed Android interstitial unit ID |

```sh
python tools/verify_android_admob_candidate.py --plan-stdin < "$PRIVATE_PLAN"
```

Add the three candidate options above to compare that plan against an artifact.
The tool rejects missing approval, demo IDs, mismatched publishers, and a
publisher absent from the Google DIRECT records of the local app-ads.txt.
Use `--app-ads PATH` for a separately verified snapshot of that file.
The current ads-disabled candidate must fail a production comparison.

A plan-only result checks input consistency. Candidate mode also checks the
workflow's exported evidence. Neither result authenticates an approval, inspects
the AAB's compiled DEX or signing certificate, verifies the live seller file or
publisher console, demonstrates consent or ad display, or authorizes release.
Retain all existing review, SDK/device, privacy and store requirements.

## Optional signed candidate with AdMob

The signed workflow remains manual on the reviewed main branch in the
`android-release-signing` environment. A normal dispatch leaves
`production_ads` unchecked. No plan is needed for that path.

To prepare an advertising candidate after reviewing current AdMob readiness,
device display, privacy and paid-player suppression, keep the approved plan in
the release environment's `ANDROID_ADS_REVIEW` secret. Use a JSON object with
exactly these keys:

* `source_commit` — the 40-character lowercase main revision reviewed.
* `version_code` — the exact unused numeric Play version code.
* `ad_plan` — the four-field production plan described above, as an object.

The plan has no use for a password, API key or signing credentials. Do not place
those values in it. App and unit IDs are public identifiers compiled into the
application. Never put the review document into a dispatch field or the repo.
Remove or replace the environment plan if the review is withdrawn.

Keep the normal signing confirmation and select a production purchase build
with `production_ads` checked. The workflow rejects a missing or mismatched
approval, a test purchase build, demo IDs, or a mismatched seller before the
signing step. It checks the release APK's manifest and generated release
configuration against the same plan before uploading the CI artifact. The
receipt records the advertising mode separately from purchase settings and
leaves ad display and store readiness unverified. No Play publication occurs.
