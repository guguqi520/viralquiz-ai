# Google advertising preparation — observed 14 December 2026

This is an operator record from the signed-in Google dashboards, not a claim
that source-code configuration has approved an app or enabled ad serving.

## Completed configuration

- AdMob's existing European message for ViralQuiz: Brain Challenges was updated
  so **Do not consent** and **Close (do not consent)** are on. The dashboard
  showed Published and a 14 December modification date. English and 31 additional
  languages remained selected. A publisher message is not an SDK acceptance run.
- AdSense **ViralQuiz Web Privacy v1** is Published for playviralquiz.com, in
  English plus the eight previously selected supported languages. Consent,
  Manage options, Do not consent and Close are available. Consent-message
  optimization is off. The separate account-level automatic fallback/message
  coverage setting was turned off and saved, so it does not substitute an
  optimized message for the controlled flow. Unsupported locale choices must
  use the CMP's documented language fallback; ten site translations do not
  imply ten native CMP translations.
- AdSense **ViralQuiz Web US Privacy v1** is Published, English (en-US), with
  all current and future supported US states selected. The optional header
  logo was disabled after the service reported a missing logo. No upload is
  claimed: the attempted file-chooser upload did not complete. The actual
  published message retains the opt-out link and confirmation controls.
- The ten-language website privacy disclosure is deployed via PR239, followed
  by the privacy lifecycle repair via PR240. Both deployment workflows passed.
  The public privacy page and configuration were read back successfully.

## Latest independent approval observations

At approximately **22:29 AWST on 14 December 2026**, Google Play's Production
page still showed release **10020 — Dark menus and app update checks — In review**,
one version code and 177 countries/regions. The review was not cancelled,
replaced or resubmitted. No new Play upload was made in this work.

At the same check, AdSense still showed **Getting ready**, ads.txt **Authorised**,
and its last site-status update as 6 December 2026. Bank verification reported
by the owner does not change this independently observed site approval status.

AdMob's earlier same-day observation remained **Requires review / Limited ad
serving**, with no linked public store listing. No store was linked, review
requested or production serving switch changed in this work.

## Deliberately separate readiness evidence

The shipped website settings `enabled`, `site_approved`, and `cmp_ready` remain
false. Applicable US-state privacy signals are conservatively suppressed by
the web controller. Publishing an opt-out message does not remove that guard.

The new Android test lanes use Google demo identifiers and no purchase
capability. The SDK probe, existing member suppression, publisher consent UI,
eligible free-player flow, permanent purchase/refund lifecycle and public Play
release are separate results. A successful isolated browser/SDK check cannot
stand in for a Google review or a real production entitlement.

In particular, UMP's under-consent treatment may return NOT_REQUIRED without
writing an explicit GDPR-applicability preference. The current product guard
treats that missing signal as unknown and skips ads. The SDK probe records
bounded enum/boolean observations of the real callback to diagnose this path;
it does not invent an adult age or authorize serving from a missing value.

No Google Ads campaign was created or enabled, and no promotional-credit
spending commitment was made.
