# Public games and navigation acceptance — 2026-12-12

## Result and evidence boundary

This pass inspected the public player routes and completed the locally reproducible fixes listed below. The public UI work started from `a61890bf3b138e71750f375f2be1e78c4e32131d`. It does not change scoring, question content, account permissions, membership decisions, purchases, or production release gates.

The browser checks used freshly prepared Android web assets in Chromium, a loopback HTTP server, and blocked all external requests. The 200% runs enlarged each element's computed font once; this is a **local text-size proxy**, not Android WebView `setTextZoom`, an Android device, a Play-installed build, or iOS device evidence. The integrated Android reflow run is a separate acceptance gate owned by the release workstream.

Game click checks replaced only the free-game account/aggregate-analytics interface and captured share payloads locally. They do not prove real account authentication, real analytics persistence, membership, billing, native sharing, external delivery, or a completed Play restore. Separate signed-out checks retained the real client gate and reached the normal login page without requesting an OTP.

## Fixes delivered

| Finding | Change | Verification |
| --- | --- | --- |
| Extended-locale free-library ready/error text could be overwritten by a later translation pass, leaving a false loading message. | The player owns the live status element and explicitly renders its initial loading state. The HTML no longer supplies a competing declarative status translation. | A runtime test calls the real locale API after ready/error transitions. It failed before the fix and passed after it. |
| Free-library category cards and round-length choices cramped long text on narrow screens. | Category text can shrink and wrap; category columns use available width; round-size buttons wrap. | The affected category-card cases passed the stricter containment probe after the change. |
| Standalone public language controls clipped selected labels. | The top-level language picker wraps its label, sizes the select to its content, and reserves only the needed arrow space. | The same seven-language public-page layout matrix passed after the change. |
| Offline layout used a body grid, and a global anchor style colored native tab links as the main retry action. | The offline body uses normal vertical flex layout; the main retry-link style is scoped to `main > a`. | Offline horizontal overflow and tab-style pollution were removed in the local layout checks. |
| About, Contact and Privacy had no semantic `main`, so native shell bottom spacing did not protect their last links. | Added only the `main` wrapper, preserving the existing policy/support text. | The original text was compared unchanged; German 320px at 100%/200% showed the final links above the tab bar. The integrated shell owns dynamic bar-height spacing. |
| Ordinary result actions appeared far below coaching and the image canvas. | Moved the existing share/save/replay/Home group and status message directly after the score. | In the captured German 320px/200% round, the action group moved from about 3,016px to 213px below the result-panel top. Existing handlers and scores were retained. |
| Returning Home retained an old scroll position; synchronous focus was lost when the native shell moved the new hero DOM. | On an actual return, focus and scrolling run in the next animation frame, only while the current mode is still Home. First result entry focuses the score; coach refresh does not repeat that focus jump. | Real DOM: result focus → Tab to share; Home → `scrollY = 0`, hero focus → Tab to daily play. A queued Home callback does not steal focus after a new game starts. Initial load does not force hero focus. |
| A German trivia answer containing “Kunststofflineal” overflowed its flex button at 200%. | The public answer rule uses `overflow-wrap:anywhere`, which permits the flex text's minimum width to shrink. | Same question and seed: page width 343px → 320px; answer content remained inside its button. |
| Memory, reflex and speed sharing used the native WebView origin. | Native preparation changes `shareExtra` to the public `https://playviralquiz.com/` base. iOS inherits the same preparation. | Before/after failing regression; 189 native/web URL cases cover seven locales, three games, share/clipboard/cancel branches. Actual local button clicks capture public URLs after the fix. |
| The legacy social question URL builder had the same native-origin problem. | Native preparation also changes `sUrl` to the public base. Ordinary website source remains unchanged. | 294 native/web cases preserve play mode, question index, locale and allowed query fields. Android/iOS outputs contain no localhost origin. |
| The default English video voice option was too long at 200%. | Shortened the visible option to “Automatic” / “自动”; the adjacent narration label still explains the voice. The script reference is versioned. | Both offered video locales passed the selected-label check at 320px/200%. No audio or external speech service was exercised. |
| Web/community Spanish social links expanded beyond the viewport. | Community flex links and their text can shrink; long text wraps. | Exact Spanish case: 340px → 320px, with both social links contained. |
| Web/community and sponsor Portuguese language controls lost width to duplicate body/picker padding. | Scoped removal of the picker’s duplicate inline padding on these two pages only. | Both exact Portuguese 320px/200% cases passed. Android does not package these pages. |

The original 252-case page matrix contained **42 failing combinations**, not 42 independent bugs. Those combinations were 8 free-library cases, 5 each for About/Contact/Privacy, and 19 Offline cases. The matching matrix after the first layout fixes had **0 failing combinations**. Later findings used targeted before/after checks instead of repeatedly expanding that matrix.

## Executed public gameplay coverage

| Surface / mode | Actual local clicks | Result and limits |
| --- | --- | --- |
| Homepage daily, random, featured, logic, trivia, visual, personality, and “More puzzles” | 112 language/size candidates; **102 offered five-question rounds completed**, including answer feedback, result, share payload capture and Home. | No functional failures. Personality was intentionally absent in five extended locales at both sizes (10 candidates). One German long-answer geometry case was found and fixed separately. |
| Published daily “Try five more” / `aiDailyStart` | English and Chinese: both offered buttons completed five questions, results, share and Home. All seven locales were checked for presence. | Two completed rounds; no functional/geometry failures. `dailyMount()` intentionally omits this extra button in es/pt-BR/ja/de/fr. Their main daily challenge was already covered above. No hidden button was forced. |
| Memory | All seven locales: ready, displayed sequence, timed input, deliberate wrong response, result, captured share, replay, Home. | Branch coverage is the wrong-answer completion path, not all eight winning levels. |
| Reflex | All seven locales: ready and completion; English used the visible green state, the others exercised the early-tap outcome. | Real local timers were used. No physical reaction-time accuracy claim. |
| Five-second symbol find | All seven locales: ready, visible target click, result, captured share, replay, Home. | Correct visible-symbol path exercised. |
| Visual arcade | All seven locales: five choices with feedback, result, replay and Home. | Local content and timer UI covered; this is separate from the ordinary visual quiz. |
| Mystery doors and playful luck | Both offered locales, English and Chinese: five selections/reveals, result, switch to the other mode, Home. | The five extended locales do not offer these controls. No prediction or reward service is involved. |
| Two-player matching | English and Chinese: intro, five first-player choices, handoff, five second-player choices, result, replay and Home. | Local two-player interaction covered; no remote player or messaging. |
| Video challenge | English and Chinese: video controls/metadata, answer, feedback, replay and Home. | Local `orbit.mp4` reported a 12-second duration with no media error. Full video playback, audibility, speech synthesis and device codec behavior were not certified. |
| Free library | All five categories in all seven locales, five questions per round; English additionally tested 10 and 20 questions. **37 scenarios completed.** | Question/result layout, score denominator, replay and cancel-to-category all passed. No remaining geometry findings in those scenarios. |
| Device records | German 320px/200%: open local records, clear synthetic browser-local counters, return Home. | Only the isolated browser’s counters were cleared. No real account history was touched. |

The extra-game table from Memory through Video represents **36 complete interaction scenarios**. All had working progression/replay/return; the original captures exposed the 21 extra-game native share-origin cases and one English voice-label clipping case described above. Their targeted follow-ups passed after the fixes. The 483 sharing regression cases are URL/handler checks, not 483 external shares.

## Reachable public route inventory

“Local UI covered” below means the page was rendered/inspected locally; it does not imply a live-account or external-service check.

| Route | Availability | Coverage |
| --- | --- | --- |
| `index.html` and its offered in-page game/result/records states | Web, Android, iOS bundle | Local UI covered as above. Real signed-out Logic click reached login with German locale and continuation preserved. Premium links were inventoried; paid/member execution belongs to the other acceptance workstreams. |
| `free-library.html` | Web, Android, iOS bundle | Local UI and all category/round controls covered. A real signed-out category click reached login with category/size continuation; no OTP requested. |
| `about.html` | Web, Android, iOS bundle | Seven-language page layout, bottom links and route inventory covered. Main-wrapper integration verified locally. Sponsorship links map to Contact in Android. |
| `contact.html` | Web, Android, iOS bundle | Seven-language layout, support/deletion/billing-route inventory and bottom content covered. No support email or public issue was sent. Account deletion itself belongs to the separate account acceptance record. |
| `privacy.html` | Web, Android, iOS bundle | Seven-language layout and bottom links covered. Community → Privacy was actually clicked. Policy text was not rewritten in this UI patch. |
| `offline.html` | Web, Android, iOS bundle | Seven-language layout, retry target and native tab presentation inspected. This pass does not certify fresh-install offline availability or network-loss recovery. |
| `community.html` | Public website and optional iOS page; excluded from Android | All seven languages rendered at 320px/200%; Privacy navigation clicked. Social URL/target/rel attributes inspected. Facebook/Instagram destinations were not visited; no follow state or login was queried. |
| `sponsor.html` | Public website; excluded from native package | All seven languages rendered; the partnership-brief anchor clicked; no submission form exists. Native routing sends sponsorship links to Contact. No enquiry or payment sent. |
| `share-daily.html` | Public website landing | Actual redirect reached normal sign-in with `play=1`, `quiz=aidaily` continuation. Post-login social gameplay was not executed in this browser check. |
| `share-visual.html` | Public website landing | Actual redirect reached normal sign-in with `play=1`, `quiz=visual` continuation. |
| `share-trivia.html` | Public website landing | Actual redirect reached normal sign-in with `play=1`, `quiz=trivia` continuation. |
| `share-logic.html` | Public website landing | Actual redirect reached normal sign-in with `play=1`, `quiz=logic` continuation. |

`member-login.html`, `password-reset.html`, `account-deletion.html`, `plans.html`, `premium-billing-terms.html`, `premium-library.html`, and `premium-curriculum.html` are reachable but owned by the account/billing and member/training review threads. This document does not duplicate their pass claims. Administrator tools are outside this public-player audit.

## Focused automated checks

- `tests/public_game_navigation_test.cjs`: actual homepage game script, score preservation, result action placement, first-result focus, coach-refresh behavior, deferred Home focus, stale-callback guard.
- `tests/free_library_ready_locale_test.cjs`: actual late locale application against ready/error status, including five extended locales.
- `tests/native_public_sharing_test.cjs` and `tests/native_social_sharing_test.cjs`: prepared Android, prepared iOS and ordinary website handlers; 483 combinations total.
- `tests/test_free_homepage_engagement.py`: 9 checks passed, including the navigation runtime and inline JavaScript parsing.
- Focused `tests/test_mobile_scaffold.py` preparation/sharing checks passed. The existing account/payment tests were not broadened for these public-layout changes.
- `tests/locale_surface_test.cjs`: 280 rendered questions plus seven-language feedback/results/sharing and accessible-label coverage passed after the changes.
- The existing free-library player/lazy-deck and quick-daily/visual-arcade/coach/native-navigation tests also passed during the initial audit. Their results are supplementary to the actual DOM clicks above.

## Local evidence index

The accompanying public-only working evidence uses these filenames. It contains no account binding, credentials, purchase token, customer email or private question bank:

- `public-page-layout-baseline.json`, `public-page-layout-after.json` — 252-case layout matrices.
- `bottom-before.json`, `navigation-detail-results.json` — public-page final-link containment and the original result/Home convenience observations.
- `public-game-flow-results.json` — 102 completed offered ordinary rounds; 10 not-offered candidates.
- `result-navigation-before-after.json` — exact long-answer, result-action and keyboard/Home checks.
- `remaining-game-flows.json` — 36 extra-game scenarios, including the original findings.
- `free-library-clicks.json` — 37 category/round scenarios.
- `published-daily-visible-ui-results.json` — corrected presence-aware daily-button coverage: two completed, five not offered.
- `public-route-checks.json` — 26 route/entry/voice/share/records checks; the three original website-only layout findings remain in this baseline record.
- `web-route-before-after.json` — those three precise website-only cases after the scoped corrections.

The earlier scratch harness that waited for a non-existent published-daily button in extended locales is not a product failure and is not used as acceptance evidence. The presence-aware record above is the final result.

## Merge and release status

Public UI fixes are split into reviewable commits: `f914a9b` (first layout/status batch), `88b1135` (result/Home and answer wrapping), `7ea0157` (extra-game shares/voice label), `2596484` (legacy social shares), followed by this scoped community/picker and coverage-record commit. These checks establish local code behavior. They do not themselves prove that the integrated PR, a newly signed app, a store upload, production review, or publication has completed.
