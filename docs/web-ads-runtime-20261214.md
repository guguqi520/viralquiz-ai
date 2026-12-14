# Website advertising runtime review — 14 December 2026

## Source changes

The existing production configuration is unchanged: `enabled`, `site_approved`
and `cmp_ready` are all `false`. The controller still checks the current verified
account and a fresh production `ad_entitlement` response before loading the
Google tag, then checks again before one manual ad request. Temporary/permanent
ad-free rights, active membership, unknown state, offline responses and test
contexts suppress advertising. This work does not modify the server contract,
membership records, AdSense account or app advertising.

Two concrete lifecycle issues were repaired:

1. A loaded EU privacy-choice entry used to depend on the five-minute
   entitlement cache and the original account. Once that cache expired, or the
   player signed out, their browser consent could become inaccessible. The
   explicit privacy action now works independently of ad eligibility. It keeps
   ads paused and never reloads an ad or obtains membership. Automatic messages
   still require the original eligible account and homepage. A queued privacy
   action is cancelled by navigation and its one-message permission expires
   after fifteen seconds.
2. The slot's separation and label used to be added only after a `filled`
   mutation. An arriving creative could therefore briefly sit next to game or
   navigation controls. Both 160-pixel margins and the advertisement label now
   exist before the request. A no-fill result or twenty-second timeout removes
   the entire box. No fixed creative height or page overlay is introduced.

The website's `privacy.html#web-advertising` section and ten-language
`web-ads-privacy.js` disclosure were committed separately. They explicitly say
website advertising is off and explain the rules that apply if it is enabled.
The strings do not load Google or turn on either website or native ads.

## Verification and its limits

- `node --test tests/web_advertising_test.cjs`: 23 isolated contract tests pass.
  New regression cases cover privacy withdrawal after entitlement expiry,
  sign-out, account switching and Global Privacy Control, queued messages after
  navigation, and a failed CMP method.
- `python -m unittest tests.test_adsense_readiness
  tests.test_support_pause_privacy -v`: 12 tests pass. Preparation still reports
  `BLOCKED_NO_ADS` and cannot infer approval from source code.
- Static-site build validation passes with the new localized policy asset.
- `tests/web_advertising_browser_test.cjs` exercises the actual homepage,
  account client, advertising controller and privacy page in Chromium. Every
  HTTP request is intercepted and answered from repository bytes or explicit
  local account/CMP/ad fixtures; no request is continued to a live service.
  The suite covers mobile/tablet/desktop layout, the ten privacy translations,
  the real memory-game entry, withdrawal, no-fill, timeouts, identity races and
  member suppression. Its Google and identity replies are **fixtures**, not
  real consent or real membership evidence.

The initial local Chromium attempt could not launch because the preinstalled
wrapper had no browser binary. The fixed Playwright browser download returned
HTTP 403, so the local run did not execute any browser cases.

The independent CI browser run subsequently passed all 33 scenarios:

- PR: <https://github.com/guguqi520/viralquiz-ai/pull/240>
- Run: <https://github.com/guguqi520/viralquiz-ai/actions/runs/49253531003>
- Browser job: `151529328371`, conclusion `success`.
- Reviewed PR head: `596193925835d5e6a3288d77b3704d40ac0b427b`.
- Actual checked-out merge revision: `d08160913500d41cb32654659969022a9e406b91`.
- Artifact: `16733928199`, `web-ads-isolated-browser-49253531003`.
- Artifact ZIP SHA-256:
  `875ebfd917b44efc595cc55d78aba1f50652fef7b1c8a8b9b01c93c7fab2a8e4`.
- Recorded scope: actual Chromium DOM and gameplay with every network request
  intercepted; zero live account or Google ad requests. The result includes
  source hashes and labelled fixture screenshots. It does not certify live
  consent, real membership, site approval or advertising revenue.

## Live checks that remain separate

Only the account owner/operator's live Google dashboard can establish website
approval and published message state. Before activation, the live published
Google consent flow must be reviewed, including refusal, reopening privacy
choices, multilingual fallback and US-state behavior. This version deliberately
skips ads in applicable US-state privacy regions. Production account/member
isolation and the actual ad request must be verified separately. No such live
result or revenue is asserted here.

The `ad_entitlement` contract has no age field. An authenticated email address
must not be represented as verified age, and this change does not invent a local
age permission or expand the server's contract.

## Official contracts reviewed

- [Google Privacy & Messaging API](https://developers.google.com/funding-choices/fc-api-docs):
  callback queue, controlled messaging and reopening EU privacy choices.
- [AdSense paused and non-personalized requests](https://support.google.com/adsense/answer/9042142?hl=en):
  request pause and NPA flags do not prove that the tag did not contact Google.
- [Personalized and non-personalized ads](https://support.google.com/adsense/answer/9007336?hl=en):
  non-personalized ads can still involve cookies and applicable consent.
- [AdSense ad placement policies](https://support.google.com/adsense/answer/1346295?hl=en):
  avoid accidental clicks and keep advertisements separated from game controls.
