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

## Payment profile completed; bank verification pending

Google offered the existing **ROLY-POLIES PTY LTD** Organisation profile used
for Play and Cloud. The owner completed its association. After a full page
reload, AdMob Home visibly confirms **Your payment profile is complete** and
**Your account is being verified**. The previous incomplete-profile banner is
gone. Company-profile submission is no longer an outstanding owner action.

The bank account separately awaits its actual Google test deposit. The deposit
amount was not entered, guessed or submitted by the agent; the unfilled verify
dialog was cancelled. This bank step is a prerequisite to EFT payouts and must
not be conflated with publisher or application approval. No bank identifier,
private address, deposit amount or payments-profile identifier is stored here.

The official guide allows 1–5 business days for the test deposit and asks the
owner to wait for the actual amount. After 10 working days without a deposit,
the owner should verify the banking details with the bank before changing them.
Do not recreate the company profile or duplicate the bank entry simply because
the deposit has not arrived during the first weekend. Bank verification remains
an owner action after actual receipt; no future bank access is scheduled.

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

It is saved as `docs/admob/app-ads.txt.prepared` and was independently published
by PR 232. That change adds exactly three lines across the root `app-ads.txt`,
the public-text build allowlist and the Pages push-path filter. Its reviewed
merge is `638e13f68b02a13b4f76ccd27882aa11b04d685f`; website workflow
`49102859908` completed successfully. Live verification confirmed:

- `https://playviralquiz.com/app-ads.txt`: HTTPS 200, text/plain, exact 59 bytes.
- SHA-256 `a5fe1b0da2d4f79360d17ef332719ad3f779fe9368be08f0af5ebd096c14c70d`.
- `deployment.json` reports the same reviewed merge commit.
- The original web `ads.txt` remains byte-for-byte unchanged.

This establishes public availability, not an AdMob crawler-verification result.
No ad requests were made to force discovery. Google verification and the public
store association remain pending; the SDK and runtime advertising gates are off.

After the public Play listing is available, link the correct package
`com.playviralquiz.mobile` and finish app readiness. Account approval, app
approval, domain authorization, tested app integration and a new store release
are separate unfinished steps; an issued ad unit ID does not mean ads are live.

## Validation checkpoint

At code head `c0bba3bc2e51dc9cb927a9077f4806ccf282e597`, 16 of 17 Actions runs
completed successfully, including real Google Ads/UMP compilation, Android
build/emulator, iOS archive/simulator, billing, entitlement and UI checks.
The iOS screenshot-candidate run `49099743190` initially timed out waiting for
the en-US iPhone home page. After the one requested retry, all four Capture jobs
succeeded; new en-US iPhone artifact `16670594205` has a passing original receipt
and smoke report. Collection job `151043169192` still failed because the download
step selected the identically named old failed artifact `16671140051` from the
earlier attempt, validating only 3 of 4 cases. The complete collection remains
unaccepted (`store_submission_ready=false`). No second retry or relaxed check
was used. This checkpoint does not claim all CI checks are green or device
acceptance is complete. Its files do not change runtime behaviour.

## Official references

- https://support.google.com/admob/answer/12835021?hl=en — payment profile type and payee details.
- https://support.google.com/admob/answer/15525707?hl=en — high-engagement ad setting.
- https://support.google.com/admob/answer/10564477?hl=en — store association and app readiness.
- https://support.google.com/admob/answer/7357776?hl=en — bank test-deposit verification.
