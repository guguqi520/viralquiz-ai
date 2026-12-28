# Question feedback and help

The shared client opens a private feedback form beside a question. The contact
page uses the same form and transport for technical problems, account and
membership help, complaints and suggestions. Both routes work without signing
in. The public GitHub issue link was removed from the contact page.

## Request and receipt

`question-feedback.js` sends an explicit `POST` to `player-feedback` only after
the visitor submits the form. It sends the publishable API key and omits the
Authorization header. It does not read login storage or extend gameplay
analytics.

Allowed fields are `action`, `request_id`, `topic`, `locale`, `mode`, `platform`,
`version`, and optional `question_id`, `message`, `reply_email`,
`question_snapshot`, `screenshot_jpeg` and `diagnostics`. **Every new
report requires a nonblank description or valid evidence**: a user-selected
PNG/JPEG screenshot (converted locally to bounded JPEG) or the already-supported
displayed-public-question snapshot. Category, reference, reply email and
diagnostics alone are never sufficient. The edge and v3 database gateway reject
empty submissions even for old clients. A snapshot may be omitted on retry only
if a description or selected screenshot remains. Existing old tickets are
preserved, not re-notified. The four question topics still require a reference.

The screenshot picker is explicit, shows a preview and allows removal; no
automatic screen capture, persistent draft, image URL, SVG or EXIF upload. The
client accepts PNG/JPEG up to 8 MB, decodes/resizes to JPEG with max 1440 pixels
per side and max 192,000 base64 characters. The Edge validates the decoded JPEG
structure; the private ticket stores it under existing retention and access
controls, with the image returned only from authorized admin detail, never a
receipt or list. Players must redact private/payment information before upload.
The optional diagnostics checkbox adds a page basename, local device model and
OS version where available, never a URL query, device ID, login token or raw
user-agent. Support email remains optional and is prefilled from the verified
session where available. The new Android native bridge reports its installed
build number on explicit submission; legacy builds retain the module label.

Only a successful response containing a valid `VQ-` ticket, timestamp and
duplicate flag displays a received confirmation. Failed requests preserve the
draft in page memory. Retrying the same normalized payload reuses its UUID;
editing the submitted payload creates a new UUID. There is no persistent draft,
offline queue or automatic retry. Closing a dialog does not submit it. The
email alternative clearly opens a draft in the visitor's email app.

## Stable references

| Surface | Reference |
| --- | --- |
| Home and social quizzes, authored localized questions | Existing `q.id` |
| Home and social quizzes, legacy public arrays | `legacy:v1:` plus SHA-256 of the original `[English, Chinese, options, answerIndex]` array |
| Free library | Original catalog row `id` |
| Premium and courses | Server-provided question ID |
| Visual Arcade | `visual-arcade:v1:<authored-item-id>` |
| Puzzle Lab | `puzzle-lab:v1:<kind>:<seed>:<zero-based-index>` |
| Fortune | `fortune:v1:<scenario-id>` |
| Couple questions | Same legacy public-array digest |
| Reaction, memory and speed activities | Game-level feedback without a question reference |

The public-array digest is computed before any display-option shuffle. The
seeded Puzzle Lab reference reproduces the original question **and** option
order through `makeRound(kind, seed)`. Its former signature alone does not
include option order.

## Rendering and course hook

Call `VQQuestionFeedback.attach(container, context)` after the question is in the
document. This replaces the direct toolbar child in that container. The dialog
is mounted under `document.body` and captures the rendered question reference.
An underlying timer, language render or next question cannot retarget an open
report or erase its draft. The component never stops, resets or changes a game
timer. Timed questions show an explicit timer-continues note. Answered questions
retain the report button; Premium locks only its answer buttons.

The reference is hidden in question dialogs and prefilled contact forms. A
manual reference field appears only on the general contact page when a visitor
selects a question topic without a supplied reference. Game-level dialogs offer
general topics. Timer notes disappear when the original question is answered,
expires, or is replaced; the report stays bound to that original question.

The contact page uses five topic buttons in two columns on narrow screens.
They set the shared form's hidden topic selector, expose their selected state
with `aria-pressed`, and focus the message. Question dialogs keep a visible
topic selector. Purchase guidance is collapsed with its account, refund,
deletion and privacy links retained. The email fallback is a small link that
explicitly opens a draft for the visitor to send.

The course owner can add this exact line at the end of `renderQuestion()` after
the question/options have been inserted. This change intentionally leaves
`training.js` and `training-copy.js` to that owner:

```js
window.VQQuestionFeedback?.attach(w,{surface:"training",mode:"training-"+session.mode,questionRef:q.question_id,locale:locale()});
```

`premium-curriculum.html` already loads the shared script, style and copy.

The dialog supports Escape, keyboard focus containment and returning focus to
the original report button. If gameplay replaced that button, focus returns to
the current report button. A completed asynchronous request does not refocus a
closed dialog. All ten interface languages use authored copy.

## Assets and verification

Public build verification and the service-worker shell include the shared
assets and contact page assets. Android preparation inherits these assets from
the public build. Its existing native privacy, session and age adapters remain
in place. This work changes no store billing or voucher implementation.

Local checks:

```sh
node tests/question_feedback_test.cjs
node tests/question_feedback_dom_test.cjs
python -m unittest tests.test_customer_support_contact
node tests/premium_learning_modes_test.cjs
node tests/puzzle_lab_test.cjs
node tests/player_entry_gates_test.cjs
node tests/locale_surface_test.cjs
```

The dedicated `Question feedback UI` workflow installs pinned Playwright
1.62.1 and Chromium, then executes `tests/question_feedback_browser_test.cjs`.
It intercepts every remote request, uses only synthetic accounts/tickets, and
never delivers a production message. Its artifact includes contact-page and
dialog screenshots at 320 pixels in all ten languages, plus `result.json`.
Each screenshot also has layout measurements. Failures save the current page
and dialog before closing the browser, with the test checkpoint and overflowing
element dimensions in `failure-context.json`. Presentation screenshots are taken
with the dialog scrolled to its heading, before keyboard focus checks.
The browser test also covers actual timeout re-rendering, reference retention,
answer locks, learning mode, focus return and localized account redemption
links. These screenshots require separate visual review; DOM fixtures alone
are not narrow-screen acceptance.

This change does not claim deployment, production delivery, email delivery or
native store acceptance. The local environment's Chromium download was blocked
by HTTP 403, so actual browser acceptance is delegated to the workflow.


### Deploying this change
Deploy the reviewed, additive v3 migration before the Edge Function (keep its
existing guest access, manager-only detail and service-only RPC), then publish
the website. If the website is still cached, the Edge still rejects blank
submissions. The current installed-store releases cannot acquire the new
picker or native build bridge until a separately approved Android update.
Before that update, reconcile the Google Play Data Safety declaration for
optional user-chosen images and optional diagnostics; do not change or resubmit
the current 10026 review. Existing billing, ads and iOS suspension are untouched.
