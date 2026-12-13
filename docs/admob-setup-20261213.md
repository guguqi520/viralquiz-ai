# AdMob setup checkpoint — 13 December 2026

## Completed in the live console

The owner accepted the AdMob agreement and completed phone verification in the
`viralquizai@gmail.com` account. The agent then created only the Android app
record and one interstitial ad unit under the existing request to prepare ads.
No campaign, advertising spend, store upload or real ad request was made.

| Field | Observed value |
| --- | --- |
| App | ViralQuiz: Brain Challenges |
| Platform | Android |
| AdMob App ID | `ca-app-pub-5375565155568595~3118756268` |
| Interstitial unit | `Android_Free_Round_Exit_Interstitial_v1` |
| Ad unit ID | `ca-app-pub-5375565155568595/7797861163` |
| Publisher | `pub-5375565155568595` |
| Store association | Not linked; prepared as unpublished while Play approval is pending |
| App approval | Requires review |
| Ad-unit frequency cap | 3 impressions per user per 24 hours |
| Application frequency cap | 1 impression per user per 5 minutes |
| High-engagement ads | Off |
| Partner bidding | Off |
| eCPM floor | Google optimized, all prices |

The unit list visibly confirmed the 3/24-hour cap, and the application settings
visibly confirmed the 1/5-minute cap and disabled high-engagement setting. These
are additional provider-side limits. Existing native first-session, free-round,
membership, consent, freshness and daily-count controls remain unchanged.

High-engagement ads were disabled because the visible setting explicitly allows
longer required viewing and more steps to close ads. No promise is made that all
creatives close immediately or that a provider cap replaces client enforcement.

## Exact remaining payment step

The console displays `Payment setup incomplete`. Under Payments → Add payments
account, Google automatically offered the existing **ROLY-POLIES PTY LTD**
organization profile described as being used for Play and Cloud. Account type
is already **Organisation**. The company address and contact are populated.

The agent did not edit the shared profile or press **Submit**. The owner must
review the currently shown organization/address/contact and submit the association.
Do not create a second profile merely because signup did not ask for the company.
This is a payee/profile step, not a purchase or campaign-budget charge. The live
payment page is preserved for the owner's confirmation. No private address or
payments-profile identifier is stored in this repository.

## IDs and app-ads.txt

`docs/admob/android-prepared.json` records actual console values. It is review
metadata only: no build or runtime loads it, `productionAdsEnabled` remains
false, and normal build flags remain disabled. When a separately reviewed
production build is authorized, its existing Gradle input names are
`viralquizAdMobAppId` and `viralquizAdMobInterstitialId`; no loader/default change
is required to prepare the IDs.

The exact line shown by AdMob's **How to set up app-ads.txt** dialog is:

```text
google.com, pub-5375565155568595, DIRECT, f08c47fec0942fa0
```

It is saved as `docs/admob/app-ads.txt.prepared`. It still needs to be published
at `https://playviralquiz.com/app-ads.txt` through the normal site deployment,
followed by crawler verification. Do not copy the separately observed personal
web AdSense publisher into this application file. Do not replace the existing
web `ads.txt` as part of this preparation.

After the public Play listing is available, link the correct package
`com.playviralquiz.mobile` and finish app readiness. Account approval, app
approval, domain authorization, tested app integration and a new store release
are separate unfinished steps; an issued ad unit ID does not mean ads are live.

## Validation checkpoint

At code head `c0bba3bc2e51dc9cb927a9077f4806ccf282e597`, 16 of 17 Actions runs
completed successfully, including real Google Ads/UMP compilation, Android
build/emulator, iOS archive/simulator, billing, entitlement and UI checks.
The iOS screenshot-candidate run `49099743190` failed only its en-US iPhone
homepage check (3 of 4 device/language cases succeeded). It is being diagnosed;
this checkpoint does not claim all CI checks are green or device acceptance is
complete. The files added in this checkpoint do not change runtime behaviour.

## Official references

- https://support.google.com/admob/answer/12835021?hl=en — payment profile type and payee details.
- https://support.google.com/admob/answer/15525707?hl=en — high-engagement ad setting.
- https://support.google.com/admob/answer/10564477?hl=en — store association and app readiness.
