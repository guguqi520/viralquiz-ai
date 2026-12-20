# ViralQuiz App Review packet draft

This packet is prepared for the existing membership product. The current native
build is a purchase-disabled preparation build. It has not been uploaded or
submitted to Apple, and this document does not select a free-only launch.

## Company account and app record

The operator shown by the app is ROLY-POLIES PTY LTD. Company-domain forwarding
and Apple's work-email verification are complete, and the organization enrollment
has been submitted. On 12 December 2026 the owner supplied Apple's request for
photo ID, company-association verification and a company registration or ABR
document. A supporting director letter has been prepared privately; its upload
and Apple's acceptance are not established. The last App Store Connect check
reported that the account is not enabled. Active Developer Program membership, the
final team identity and role, and an App Store app record remain unverified. The
public support address is `admin@playviralquiz.com`. The enrollment identifier and contact
phone are retained in the private owner record.

Proposed app name: **ViralQuiz AI**. Existing code bundle ID:
`com.playviralquiz.mobile`. Proposed SKU: `viralquiz-ios`. Proposed first version:
`1.0.0`. Verify identifier registration and name availability in the actual company
team before creating or linking a store record. No Team ID, numerical app ID or
signing identity is fabricated here.

## Review walk-through to execute on the final signed build

| Step | Route and action | Evidence needed |
| --- | --- | --- |
| 1 | Launch, switch English/Simplified Chinese, browse game selection and a public worked example. | Correct layout and local navigation on iPhone and iPad; no blank/error state. |
| 2 | Sign in with an ordinary account supplied privately in App Store Connect. | Successful normal login without an owner inbox/OTP handoff; no admin/editor privilege. |
| 3 | Play a free library round and a visual or memory game, then see the actual result. | Functional gameplay, timers where applicable and correct return navigation. |
| 4 | With legitimate reviewer access, open Skill Paths, choose a unit and complete guided/checkpoint rounds. | Actual server-owned questions, hints and grades; correct private language choice. |
| 5 | Open available “Continue practising this skill”, complete a round and return to saved results. | Unseen/repeat and hint labels match real activity; refresh/resume preserves the record. |
| 6 | Exercise the final Apple purchase and restore flow with the intended account state. | The final implemented StoreKit/server behavior and sandbox lifecycle; the current disabled preview cannot satisfy this step. |
| 7 | Save and withdraw the optional marketing preference. | Separate voluntary choice and a persisted account state; no automatic opt-in. |
| 8 | Start Account and data deletion from My account or Privacy. | A clear receipt/time estimate, then actual authorized removal and completion confirmation through the supported process. |
| 9 | Open Help & contact as a guest and while signed in. Edit and clear the suggested reply email, then change accounts. | No sign-in token on the ticket request, no carryover between users and no address added after clearing it. Use synthetic data in a test inbox for delivery and receipt checks. |
| 10 | Open Community from the home screen and follow an optional profile link. | Correct external destination, safe return to the game and no required sign-in or follow action to continue playing. |

The deletion test needs a separate ordinary disposable account. Deleting the
active App Review account would remove the reviewer’s access. Existing
subscription management and account deletion are separate actions and must be
explained in the final release.

## App Store Connect review information

The plain-text `review_information_draft.notes` in `ios-app-store-draft.json` is
the prepared review-field text. It is within Apple’s 4,000-byte limit and records
the present preparation boundary. Replace that boundary with exact final tested
behavior when the signed release and purchase flow are ready.

Enter the contact person’s real name and international-format phone in App Store
Connect. `viralquizai@gmail.com` is the private App Review contact email.
Credentials must be supplied privately through Apple’s review fields and must
remain valid for review. This repository intentionally stores no password, OTP,
access token or owner's editor account.

## Privacy and age decisions still to record

The separate privacy map distinguishes account identity, aggregate round usage,
individual saved training records, optional preferences, private feedback tickets
and deletion requests. Review direct email support separately from in-app tickets.
Final provider logging, archive APIs/manifests, authentication-service
classification and the final purchase scope still need evidence. Empty SDK
declarations do not establish that the app collects no data.

Complete the actual content/interactive-feature rating questionnaire from the
final app. The owner-selected audience is 13+; no calculated Apple or regional
rating has been saved. Distribution territories, any applicable trader details,
export answers and accessibility claims also remain unset until supported by the
actual company account and tested release.

## Screenshots

`ios-screenshot-plan.json` specifies EN/zh-Hans scenes and retained iPhone/iPad
sizes. [Run 49946621351](https://github.com/guguqi520/viralquiz-ai/actions/runs/49946621351)
produced four signed-out simulator homepage candidates on the PR 253 merge build.
The candidate list records artifact IDs, original JPEG hashes and dimensions.
Retake the home screens on the final source. Capture games and results from real
test activity once the ordinary review account works. Keep the original pixels
and receipts and avoid showing account details.

## Official references

- [Apple metadata and review information](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/)
- [Apple screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/)
- [App Privacy categories and purposes](https://developer.apple.com/app-store/app-privacy-details/)
- [Account deletion guidance](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion)
- [Age rating and overrides](https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating/)
- [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
