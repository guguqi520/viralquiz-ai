# Web AdSense preparation — 13 December 2026

## Dashboard checkpoint

The following values were observed in the live Google AdSense dashboard by the
primary agent on 13 December 2026 and supplied for this preparation. The offline
audit does not query Google or independently confirm that live state.
The structured UI record is
[`web-ads-dashboard-evidence-20261213.json`](web-ads-dashboard-evidence-20261213.json).

| Item | Observed value |
| --- | --- |
| Website | `playviralquiz.com` |
| AdSense publisher | `pub-5562307363801558` |
| Site status | **Getting ready** — approval is still pending |
| Review requested | 6 December 2026, 17:50, UTC+08:00 |
| ads.txt | **Authorised** |
| Profile | Complete |
| Display unit name | `VQ_Web_Home_Bottom_v1` |
| Display slot | `3140285063` |
| Unit format | Responsive display, `auto`, full-width responsive |
| Intended placement | `home_bottom` — bottom of the public game homepage |
| Auto ads | **OFF** |
| Auto optimise | **OFF** — changed from ON and confirmed in the site list |
| EU CMP message | `ViralQuiz Web Privacy v1` — **Draft**, publishing **OFF** |
| EU CMP site / brand | `playviralquiz.com` / `ViralQuiz AI` |
| EU CMP privacy URL | `https://playviralquiz.com/privacy.html` |
| EU CMP languages | English default; zh-CN, en-GB, fr, de, it, ja, pt-PT, es |
| EU CMP actions | Consent, reject and manage options present; **Close (do not consent) ON** |
| Optimise consent message | **OFF** |
| US CMP message | `ViralQuiz Web US Privacy v1` — **Draft**, publishing **OFF** |
| US CMP site / language | `playviralquiz.com` / en-US |
| US CMP coverage option | All current and future supported states **ON** |

The EU and US drafts were created after the initial no-message account observation.
Neither has been published or verified in a real browser, so `cmp_ready` remains
false. On 13 December 2026 the primary agent changed Auto optimise from ON to
OFF, observed the successful save, and confirmed that the site list showed
Auto ads OFF / Auto optimise OFF. This is an account-setting update, not an ad
delivery or CMP publication result.

`monetization-config.json` records this one prepared unit under `adsense.ad_unit`.
`enabled`, `site_approved`, and `cmp_ready` all remain **false**. Creating an ad
unit and having an authorised ads.txt record do not establish site approval,
ad delivery, or revenue. The parallel implementation has now added the disabled
`web-advertising.js` controller and a same-origin lazy-loading entry in
`monetization.js`. Its source preparation does not establish live ad delivery,
CMP publication, browser acceptance or deployment.

### Code preparation and ad activation are separate

The prepared controller can be included in a reviewed PR and deployed as a
disabled website update with all three configuration flags false. Such a
deployment records delivery of preparation code; it does not establish site
approval, publish either CMP draft, enable ad serving, or prove an impression.
Use the actual commit and deployment record to establish whether that website
update has shipped. This document and local tests do not attest to deployment.

The real-browser checks for published consent messages, member isolation and ad
requests remain incomplete, as recorded in the structured UI evidence. Passing
the offline audit tests does not change those independent acceptance fields.

## Separate web and app publisher records

The web `ads.txt` and homepage account meta use `pub-5562307363801558`.
The Android AdMob `app-ads.txt` uses `pub-5375565155568595`. These are separate
publisher records for the web and app preparations; the differing IDs are not a
configuration conflict. Do not copy an AdMob app or ad-unit ID into AdSense.
The native advertising PR and its test APK do not activate website advertising.

## Remaining implementation and acceptance

1. Confirm the AdSense website has reached **Ready** before enabling ad delivery.
   Recheck the publisher and slot before changing release configuration. Keep
   Auto ads OFF and Auto optimise OFF for the intended single-placement
   release configuration. Consent, loader and verification
   preparation can proceed while site approval is pending.
2. Publish and review the EU and US consent-message drafts, validate the
   persistent privacy-choice entry, and publish the reviewed privacy text in all
   supported languages with the release. The current public policy states that
   third-party ads are disabled. Neither account draft is published; the
   controller's CMP code remains a source candidate pending browser acceptance.
   The future privacy section must use `id="web-advertising"`, matching the
   controller's `privacy.html#web-advertising` link.
3. Review and validate the prepared website loader and controlled homepage placement. Loading an
   ad must not interrupt a game, obscure answer or navigation controls, appear
   during login/purchase/recovery, or block free play after no-fill or failure.
   The implementation must exclude the native Capacitor environment.
4. Before any ad-network load, bind the decision to the current verified
   account and obtain a fresh production response from
   `POST /functions/v1/google-play-billing` with only
   `{"action":"ad_entitlement"}` and the current user Bearer token. Independently
   verify the deployed endpoint from `https://playviralquiz.com`; its availability
   is not established by this offline preparation. Do not infer `isAdFree` from
   local Premium state, a checkout return URL, or client-supplied claims.
5. Preserve permanent ad removal after a paid monthly/yearly membership expires;
   a three-day pass suppresses ads only during its verified entitlement period.
   Active memberships also suppress ads. Missing, stale or failed verification
   means no ad-network loading. Recheck identity after asynchronous work and
   cancel pending loads when the player signs out, changes account or leaves an
   eligible surface. These rules do not grant Premium content access.
6. Validate real browser behavior before activation: member and expired-plan
   cases, unknown/offline state, consent refusal/withdrawal, in-game transitions,
   account changes, supported layouts and no-fill. Keep configuration and
   entitlement responses out of service-worker caches. No such runtime
   acceptance is claimed by this change.

The first prepared release deliberately limits consent eligibility: the US path
requires GoogleFC to explicitly report `DOES_NOT_APPLY`, with no unknown
applicable GPP section. Visitors in applicable US-state privacy regions are
skipped for advertising in this version. Creating the US CMP draft does not
establish ad delivery or runtime coverage there. The GDPR path also requires
the strict consent and legitimate-interest checks in the controller; these
conservative rules intentionally admit fewer advertising requests.

## Offline audit

Run `python adsense_readiness.py` and
`python -m unittest tests.test_adsense_readiness -v`.

The audit checks the prepared publisher, homepage meta, exact slot/placement,
strict Boolean switches and public policy-page presence. It scans top-level
website HTML/JS for source indicators of a loader, CMP and account entitlement
gate; native, test and documentation files cannot satisfy website integration.
Source indicators are review candidates, not proof of execution or safety.

The current output is **BLOCKED_NO_ADS**. It identifies `web-advertising.js` as
the source candidate for the loader, CMP and account-entitlement gate. Site
approval, consent readiness, separate loader review and live runtime acceptance
remain blockers. A fixture without the controller still reports each missing
integration separately. Even if someone changes every switch to true
or adds all source keywords, `advertising_activated`, live-state verification,
consent-runtime verification and member-isolation verification remain false.
This audit is a preparation report, not an activation mechanism or deployment
attestation. A future release must add and review independent runtime evidence.
The repository tests now assert this disabled-source preparation stage, while
preserving all separate live-acceptance gates. The localized copy in
`docs/web-ads-privacy-draft-20261213.md` is a draft only; it does not change the
public privacy page or any deployment status.
