# iOS / App Store preparation

Checkpoint: 12 December 2026. This is a preparation record, not a submission or
claim that the app is ready for sale. The existing Premium release remains available while this preparation focuses on iOS.

## Established state

| Area | State at this checkpoint |
| --- | --- |
| Operator | ROLY-POLIES PTY LTD, ABN 63 619 779 378; `admin@playviralquiz.com`; `https://playviralquiz.com` |
| Audience / language | Owner-selected audience: 13+. Seven interface languages: English, Simplified Chinese, Spanish, Brazilian Portuguese, Japanese, German and French. Apple's rating questionnaire is not completed. |
| Source | Current iOS integration preserves main `ae1547aa3b83e5294db4a1af47f70454e63642fd`, including the illustrated native home and latest saved-answer training feedback. Earlier exact simulator receipts remain historical evidence for their own source below. This workstream owns iOS; Android implementation continues separately. |
| iOS foundation | [PR174](https://github.com/guguqi520/viralquiz-ai/pull/174) is merged. Final [run 48751278360](https://github.com/guguqi520/viralquiz-ai/actions/runs/48751278360) passed actual Xcode compilation, iPhone 17 launch, anonymous public-runtime checks and a real homepage screenshot. The receipt is `preview_complete`. This does not establish authenticated gameplay, Apple purchases or signed distribution. Earlier failed-run evidence is retained unchanged below. |
| Shared APIs | Root reports exact `capacitor://localhost` support deployed to three APIs, with 15 actual HTTP origin and authentication checks passed. Successful authenticated iOS gameplay is not established by those checks. |
| Apple purchases | Off. The bridge exposes catalogue/readiness scaffolding and rejects purchases. Server verification helpers are not a complete deployed purchase, entitlement, restore or notification lifecycle. |
| Deletion intake | [PR175](https://github.com/guguqi520/viralquiz-ai/pull/175) merged as `01c0ace34562feec9e77498dafaae7860295c4aa` with all six CI checks successful. Root reports migration `20261211084240`, three empty private FORCE RLS tables at installation, Edge v1 ACTIVE with source readback, and nine real HTTP origin/authentication/RPC checks passed. The earlier checkpoint awaited website deployment; root subsequently verified the published page, four resources matching their reviewed hashes, and its Chinese layout/anonymous sign-in gate in the browser. No real user deletion or completion email has been performed. |
| Apple account | The company enrollment was submitted on 11 December 2026 after successful work-email verification. On 12 December, the owner supplied Apple's request for applicant photo ID, employment/association verification and a company registration or ABR document. A director verification letter has been prepared privately for the owner to sign; upload and Apple's acceptance are not established. Active membership, publishing team and app record remain unverified. The last App Store Connect observation was account not enabled. No new legal agreement or enrollment payment was completed in this preparation. |

## Next concrete work

1. **Extend the completed public simulator check** to normal account login, free play,
   authorized training access, navigation and each language's layout. The project
   uses Capacitor 9, requiring Xcode 27+ and iOS 16+; do not confuse that framework
   requirement with Apple's upload minimum. Public preview screens alone do not
   establish authenticated or paid-content behavior.
   [Capacitor requirements](https://capacitorjs.com/docs/ios) ·
   [Apple upload requirements](https://developer.apple.com/support/upcoming-requirements/)
2. **Complete Apple's requested identity and company-association verification**, then verify the company account's publishing identity:
   appropriate company team, registered bundle ID, app record, review contact and
   distribution signing. Complete the applicable agreements, tax and banking
   details before offering paid products. Google merchant setup does not establish
   these Apple records.
   [App Store Connect workflow](https://developer.apple.com/help/app-store-connect/get-started/app-store-connect-workflow/)
3. **Complete and test StoreKit before offering purchases**: product registration,
   authenticated transaction binding, server verification, durable entitlements,
   restore, renewal and refund/revocation handling. Exercise the configured app
   with Apple's real sandbox and server notifications. A catalogue lookup or local
   StoreKit test file is insufficient. Production purchasing remains off.
   [Sandbox testing](https://developer.apple.com/documentation/storekit/testing-in-app-purchases-with-sandbox)
4. **Review privacy against the actual archive**: app/SDK manifests,
   required-reason APIs, and Apple-specific data declarations. Source-confirmed
   application flows include email/account identity, aggregate round statistics,
   individual training answers, hint use, confidence and review records, and
   marketing consent/preferences explicitly saved by the user. Training records
   are not limited to aggregate statistics.

   `privacy.html` discloses possible provider network/security logs, which may
   include IP-derived region and technical information. The providers' actual
   logging configuration, retention, and Apple classifications still need
   verification; do not present coarse location or diagnostics as established
   application collection from that disclosure alone. Also review the new
   deletion-request records and any shared purchase/entitlement data against
   the final release, using Apple's categories rather than Google's labels.

   Root's read-only audit of the locked 9.1.1 SDK found `PrivacyInfo.xcprivacy`
   files for both Capacitor and Cordova. Each declares empty collected-data and
   accessed-API lists, with tracking false. These are SDK declarations only:
   which resources appear in the final archive and the complete app declaration
   remain pending. They do not mean ViralQuiz collects no data. First-party
   marketing consent is also separate from Apple's cross-company tracking
   definition.
   [App Privacy](https://developer.apple.com/app-store/app-privacy-details/) ·
   [Privacy manifests](https://developer.apple.com/documentation/bundleresources/privacy-manifest-files)
5. **Exercise actual deletion fulfillment** now that intake is published. The queue's
   normal 30-day target requires operator handling, authorized account/data
   removal and a final confirmation. A queued receipt is not completed deletion.
   Apple permits reasonable manual processing with stated timing and completion
   confirmation; normal initiation must not require a support email, call or chat.
   [Apple deletion guidance](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion)
6. **Complete assets and review access**: the branded 1024 × 1024 icon source is
   prepared. Verify its compiled archive inclusion and capture real iOS
   gameplay/training screenshots separately for each listing language. The Play
   feature graphic is a different asset. Use current accepted screenshot sizes,
   including the required iPhone display and 13-inch iPad display if iPad support
   is retained. Provide ordinary nonadmin review credentials privately in App
   Store Connect, with sufficient legitimate feature access. Never use the
   owner's editor account or store a password in Git.
   [App icon](https://developer.apple.com/help/app-store-connect/manage-app-information/add-an-app-icon/) ·
   [Screenshots](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/) ·
   [Review information](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/)

App Review should see working games and guided interactions. Native packaging
alone does not prove the utility or app-like experience assessed under Guideline
4.2. Complete Apple's content/age questionnaire from actual behavior, then check
review access, privacy/support links and the final purchase behavior.
[App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)

## Draft metadata

`mobile/store-listing/ios-app-store-draft.json` contains English and Simplified
Chinese copy only; Apple's `zh-Hans` maps to the app's `zh-CN`. It describes free
logic, number, visual and memory games plus optional guided practice. It does not
promise Apple purchasing, daily counts, unlimited/offline access, medical
benefits or guaranteed intelligence gains. Retained current Premium release evidence covers 18 units/180 fixed exercises
and 60 additional practice exercises across six units in English and Chinese.
Seven interface languages do not establish equal private content availability;
this metadata refresh performed no production database mutation.

Validate the draft against the final signed app before publishing. Name/subtitle
use a 30-character ceiling, promotional text 170 characters, description 4,000,
and keywords a conservative **100 UTF-8 bytes**. The first version has no
“What's New” field. Apple IDs, final rating/privacy answers, reviewer name/phone,
credentials and approved assets remain unset rather than invented.
[Apple metadata reference](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/)

## Integrated simulator checkpoint — 11 December 2026

[Run 48748596748](https://github.com/guguqi520/viralquiz-ai/actions/runs/48748596748) compiled and launched source `4799c4ad5e9194380b585a363447721121113c3e` on iPhone Duo / iOS 27.1 using Xcode 27.1. The actual public-runtime report passed its signed-out homepage, layout, local routing and native closed-purchase/navigation checks. The final screenshot command returned exit code 22, so the complete preview workflow did not pass and no screenshot was produced. The historical receipt retained `built_not_launched` after this later failure; the separate original public-smoke report is the evidence of the successful runtime checks. Do not rewrite either original artifact.

Inspection of that actual compiled simulator archive found `Capacitor_Capacitor.bundle/PrivacyInfo.xcprivacy` with empty required-reason API/data/domain arrays and tracking false. No Cordova privacy manifest was found in this archive. These SDK declarations do not replace the operator's final App Privacy answers or the final signed distribution audit.

## Final public simulator acceptance — 11 December 2026

[Run 48751278360](https://github.com/guguqi520/viralquiz-ai/actions/runs/48751278360) completed successfully for the exact tested merge source `be06b51699a9c8df11dfe6960e70c9315c2f4382`. Xcode 27.1 (27A9275), Simulator SDK 27.1, and an installed ordinary iPhone 17 / iOS 27.0 runtime produced the actual launch and 1206 × 2622 screenshot. Runtime and SDK versions are recorded separately; the workflow downloaded no new runtime.

The final receipt reports `preview_complete`, with `app_launched`, `public_launch_passed` and `screenshot_captured` all true and simulator cleanup completed. The public report confirms `capacitor://localhost`, English locale, no active account session, no horizontal overflow, valid local routes, the actual native navigation boundary and the closed native purchase gate. Both the implementation reviewer and the integrating reviewer viewed the screenshot. The earlier failed artifacts remain historical records and are not relabeled.

Final Android [build 48751278371](https://github.com/guguqi520/viralquiz-ai/actions/runs/48751278371) and [emulator 48751278378](https://github.com/guguqi520/viralquiz-ai/actions/runs/48751278378) also passed. The resulting reviewed PR174 head `305a53733f42a963bc3b36cb94f349fc892069c9` was then merged as `c2884ee3a4ef4b427f6e735dcd8074754de40943`.

Artifact `16503562468` has SHA-256 `325632d6b1aed51dc65a0039ef938bb621e412e3e699d8840b3eed78fa3565d1`. The inner simulator `.app` archive has SHA-256 `bac08fed7e3540cfdc30a6cbb9371417bfc27657e3345407672f173fbf84081f`. The screenshot, simulator archive, original final build receipt and original public-smoke report are retained separately. The archive is an unsigned simulator package, not an iPhone-installable IPA or a store upload.

Authenticated play, actual member-course completion, StoreKit purchase/restore, signed distribution and store readiness remain unverified/false in this receipt. No user account, purchase, subscription, deletion, credential or Apple account was created or changed by this simulator acceptance.

## Current store packet — preparation, not submission

The stale JSON foundation failure checkpoint is now preserved under history; its
current fields reflect the later successful simulator work and merged courses.
The Apple account entry records the successfully verified work email, submitted
company enrollment and subsequent request for identity/company-association
documents separately from an active publishing membership.
The enrollment identifier and contact phone remain in the private owner record;
no team ID, app ID, signing completion or credential has been invented.

The concrete packet contains:

- `mobile/store-listing/ios-app-store-draft.json`: updated EN/zh-Hans copy,
  private-language limits, public links, an App Review note draft and unresolved
  account, contact, distribution and review-access fields.
- `mobile/store-listing/ios-app-privacy-map.json`: seven confirmed source flows
  mapped to proposed Apple categories/purposes. Account-linked records remain
  linked in the proposal. Provider logs, authentication-secret classification,
  final Apple purchases and optional support processing are separate unresolved
  checks. This is not a submitted privacy label or a complete app manifest.
- `mobile/store-listing/ios-screenshot-plan.json`: actual capture requirements,
  localized scenes and evidence rules for the retained iPhone+iPad family.
  The signed-out EN/ZH homepage candidate lane uses the
  `ios-store-screenshot-evidence` artifact with `capture-receipt.json` and
  locale-specific `iphone-home.jpg` / `ipad-home.jpg` files. It does not prove
  member gameplay or supply the final approved screenshot portfolio.
- `mobile/store-listing/ios-review-notes.md`: a reviewer walk-through and the
  exact items still needed before the public draft can become a final review packet.

The canonical `mobile/native/ios/assets/AppIcon-1024.png` is now a reviewed
1024×1024 RGB source with no alpha, derived from the existing brand asset. Its
inclusion and compiled icon representation must still be verified in the actual
device archive. It is not a screenshot and is not evidence of signed distribution.

Run `python mobile/validate_ios_store_packet.py` to validate the local draft.
It checks field limits, UTF-8 keyword/review-note bytes, language mappings,
credential exclusion, source-backed privacy references and any declared actual
screenshot headers/hashes. A passing draft produces `submission_ready: false`.
`--require-submission-ready` therefore fails this unfinished preparation packet;
the validator cannot authorize an Apple upload or submission.

Current Apple screenshot guidance calls for a Dynamic Island medium iPhone image
(1179×2556 or 1206×2622 portrait) and, for the retained iPad support, a 13-inch image
(2064×2752 or 2048×2732 portrait). Provide between one and ten PNG/JPEG screenshots
per required display, without alpha. Capture the real app in the stated language;
do not stretch an unrelated image into a device-size claim.
[Current screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/)

Apple's version reference limits keywords to 100 UTF-8 bytes, review notes to 4000
bytes, promotional text to 170 characters and descriptions to 4000 characters.
The account used by App Review must work throughout review; the ordinary-account
walk-through must not depend on the reviewer obtaining a code from the owner's
inbox. Keep any credentials private in App Store Connect rather than this repo.
[Metadata and review fields](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/)

The owner-selected 13+ audience is not a saved Apple rating. Complete the actual
questionnaire and apply a higher-rating override if the final terms require it;
regional results are determined by Apple. No Kids-category selection is made by
this preparation.
[Age rating and override](https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating/)

StoreKit remains a material membership-release dependency. The current game is
not transformed into a free-only release by this packet. The separate
[Apple purchase readiness audit](apple-purchase-readiness.md) records the
native/server lifecycle and current policy questions. No store-upload readiness
is inferred from a successful simulator run or from existing web membership.

## Organization enrollment checkpoint — 11 December 2026

The owner-authorized domain forwarding rule was created and its destination was verified. The Apple work-email verification message was received through that route and its code was accepted. The existing company record, website and owner-provided contact phone were then submitted through Apple’s organization enrollment form. Apple now reports that the enrollment is being processed and will send instructions after verifying signing authority. This is a submitted enrollment, not completed paid membership or an App Store app submission. No new contract was accepted and no enrollment charge was paid in this step.

## Actual unsigned device archive and preview checkpoint

PR181 head `3e5917abeac6cd5e8119d064bf02f0b5f9e27047` was tested as merge source `be62e9d700194eb76e0c89d1e8cada4be7d8d7ea`. [Device run48786332216](https://github.com/guguqi520/viralquiz-ai/actions/runs/48786332216) succeeded with Xcode27.1/SDK27.1, arm64 iPhoneOS, iOS16 minimum and device families1/2. The original unsigned archive receipt verifies compiled opaque1024 AppIcon entries for phone and pad. Artifact16523923173 was downloaded and checked against SHA256 `2569ef7a064c4c9bb80948deccb5ed8f7acdcb6090c67299195fff9b2fdd8a21` and ZIP integrity. The archived Capacitor privacy manifest is present; a completed first-party manifest and final App Privacy review remain absent. This is not a signed IPA or physical-device acceptance.

[Preview run48786332223](https://github.com/guguqi520/viralquiz-ai/actions/runs/48786332223) also passed on an ordinary iPhone17/iOS27.0, retaining the original `preview_complete` receipt, public-runtime checks and clear English homepage PNG. Android build48786332242 and emulator48786332213 passed for that same candidate.

The separate four-capture run48786332253 produced an actual EN iPhone JPEG on generic iOS27.2 before timing out reading global simulator identity after iPad boot. Its failed aggregate receipt and partial image remain failed-run evidence. Visual review of that partial JPEG found header content overlapping the status bar; the cause is not established because both runtime and explicit locale reload differ from the clear27.0 preview. Cross-runtime/reload safe-area behavior remains a final-release QA item. No final store screenshot is approved from that partial run.

The next capture run48790010269 compiled successfully but created no screenshots: CoreSimulator rejected the numeric-compatible iPhone17/iOS27.1 combination with `Incompatible device`. Its original zero-capture receipt remains unchanged. Runtime selection now requires an actually observed available installed device-type/runtime pair, in addition to the app minimum, generic-runtime, actual Simulator SDK ceiling and accepted display-size guards. The inventory is read-only; captures still create and clean up only new owned simulators. This is a conservative CI selection policy, not a statement that an unobserved pair or newer runtime is unsupported. The post-boot read retains one bounded timeout-only retry and both real attempt outcomes.

The historical DEBUG observer added read-only native inset/scroll and JavaScript viewport/header geometry. The newer main observer adds seven-language illustrated-home, native safe-area and navigation checks. The current integration preserves those stronger checks while adding the optional EN/ZH capture path. The observer remains excluded from device distribution. Actual image review and same-source/runtime language-reload checks remain necessary.

## Company verification and iOS integration — 12 December 2026

The owner's Apple email requests additional identity and company-association
documents. The prepared director letter is a private, unsigned supporting
document. This repository contains neither the letter nor applicant identity
documents, phone number or enrollment identifier. Document upload and approval
have not been observed; account-dependent signing and real Apple Sandbox tests
remain pending.

The user-approved illustrated native home was added in `99dc09e2d426435e5ca15cd321777b0b0b5bffb6`
and synchronized to iOS in `c2938f75de7037b57d3ef777dbc501884d5a3b73`.
The current preparation integrates the existing PR181 distribution/metadata
work onto that newer main. It does not restore the older text-only home or the
older, less complete simulator observer.

The former PR181 head `9004564181fbba880ce2d6ab6b25ecbeb10a8b3d`
has no executed macOS acceptance result: device run `48791651943`, preview
`48791651987` and screenshot run `48791651932` were cancelled without artifacts.
The device job had no allocated runner or executed steps. Those observations do
not establish a native compile failure. Earlier successful unsigned archives
remain evidence for their original source only.

Current-main [preview 48914580475](https://github.com/guguqi520/viralquiz-ai/actions/runs/48914580475)
built and launched source `648c557474266de64271eed3d42a9cc09baca6fd`
on iPhone 17 / iOS 27.0 with Xcode 27.1 / SDK 27.1, then failed
`safe_area_overlap_en`. Artifact `16590758014` contains the actual simulator
app and failed receipts, with no screenshot or retained geometry. The current
candidate therefore preserves failure geometry and original diagnostic system
screenshots while retaining the safety predicate. These diagnostics do not
turn a failed run into accepted visual evidence; a native layout fix remains
dependent on the measured edge and actual rendered result.

The first integrated candidate `2108fcb1405ae6e5bf28c983968546b037e53969`
was tested as merge source `29c5a69c7199e6634dc1a0fbcfdad6f11fd89c5e`.
Its [unsigned device archive](https://github.com/guguqi520/viralquiz-ai/actions/runs/48916152647)
passed, including the compiled phone/pad icons and exclusion of simulator
instrumentation. Artifact `16591057362` has SHA-256
`b5463e5fc2ad1642170009a9d36478d50bb09099d6c5e6c945e137d53a1ecb0e`.
Its [Apple evidence CI](https://github.com/guguqi520/viralquiz-ai/actions/runs/48916152609)
passed 32 offline policy tests and installed-SDK malformed-signature checks in
both environments. Neither result establishes real Apple purchasing or signing.

The instrumented [ordinary preview](https://github.com/guguqi520/viralquiz-ai/actions/runs/48916152571)
and [explicit English capture](https://github.com/guguqi520/viralquiz-ai/actions/runs/48916152547)
both failed the existing safe-area assertion on that same source and iPhone 17 /
iOS 27.0. Their original full screenshots now distinguish two issues: ordinary
launch is visually clear despite the assertion, while the explicit language
reload places the header under the status bar and tab content in the bottom
unsafe region. Flow content moves upward while fixed tabs move downward; a
single compensating offset is not justified. The before/after reports were
identical and did not establish a completed new document or its final rendered
geometry. The query-only navigation guard could admit an old ready document;
the captured images and the earlier sampled geometry must not be treated as
simultaneous observations.

The follow-up correction constrains the generated iOS container to the native
top and bottom safe areas, preserves the existing keyboard policy, and requires
a new document generation before inspecting a language reload. It retains the
existing numerical safety requirement and shared CSS. New runtime images and
geometry must verify the corrected candidate; the preceding failed artifacts
remain unchanged and are not approved store images.

## Bounded native required-reason API review

The actual unsigned archive from source `29c5a69c...` was compared with the pinned
Capacitor 9.1.1 sources and the app's native Swift files. A bounded source and
Mach-O import/string review found no concrete covered API call requiring an
additional reason entry. In this SDK version, `KeyValueStore` persists JSON in
an app-local file store; its name does not establish `UserDefaults` use.
The local HTTP Range handler reads `.fileSizeKey`, which is distinct from the
covered file-timestamp and available-disk-space APIs. This observation does not
justify adding unrelated reason codes.

The packaged Capacitor manifest matches the pinned SDK resource, SHA-256
`1bac827f49b2b8a5358491b9698203bf191791a6f1ba3a3ace3b1285d52d2d17`.
Preserve that manifest. This bounded review does not establish complete app data
collection, provider logging, tracking answers or final signed-archive
compliance. SDK and app required-reason declarations must describe their actual
respective usage; an SDK cannot rely on an unrelated app declaration.
[Apple required-reason guidance](https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api) ·
[Apple listed SDK requirements](https://developer.apple.com/support/third-party-SDK-requirements/)

## Native safe-area follow-up — 12 December 2026

Candidate `7ac086849bd38b017d560df3cf83dcec054d7a1b` was tested as
`383fa09be8a1f9b916bb16ba6e9bb5d489ffc88b`; both have tree
`a7a01e017bee33c648abe26c19a1bce887c403fd`.
The [device archive](https://github.com/guguqi520/viralquiz-ai/actions/runs/48918369235)
and [Apple evidence tests](https://github.com/guguqi520/viralquiz-ai/actions/runs/48918369144)
passed. Direct archive inspection confirmed arm64 iOS, both device families,
compiled opaque phone/pad icons, the unchanged closed purchase gate and exclusion
of the simulator observer. The generated wrapper hash matches the compiled
source provenance; it is not a substitute for rendering evidence.

The [ordinary preview](https://github.com/guguqi520/viralquiz-ai/actions/runs/48918369170)
produced all seven locale WebView snapshots after their individual checks, then
failed a later English home inspection. The native WebView now occupies
`y=62`, height `778` within the `402 x 874` window and has zero internal adjusted
insets. Its bottom tabs satisfy the original safety criterion. The later report
records `scrollY=34`, header top `-20` CSS pixels / `42` window points and three
stable samples. The original system screenshot visibly confirms top clipping.
The failed report did not retain the precise post-loop phase, so attribution to
a particular navigation action remains an inference. The seven `1206 x 2334`
WebView-only images are not full-system store screenshots or evidence of complete
navigation/focus acceptance.

The [store capture](https://github.com/guguqi520/viralquiz-ai/actions/runs/48918369184)
timed out waiting for the first English iPhone observer report. Its original
artifact contains only the failed capture receipt. No Chinese/iPad case,
accepted image, geometry or crash diagnosis is established by that run.
These two failures remain separate observations. The follow-up adds explicit
iOS game-to-home scroll behavior and bounded observer phase/failure evidence;
it preserves the native wrapper and numeric safety criterion. Runtime acceptance
of that follow-up remains pending.

That candidate's iOS game-back handler schedules one return-to-top after the native shell
rebuilds the homepage. New user input or a changed route/game cancels that pending
reset. It does not impose a global scroll position on the homepage or alter
Android's runtime. The integrated local checks pass 55 Python tests and seven
actual-JavaScript navigation tests. The observer records separate progress and
primary failures before optional WebKit diagnostics; callback deadlines bound
JavaScript/polling work, while the outer runner retains its 90/180-second report
deadlines. The existing snapshot await still relies on that outer deadline.

## Recorded navigation and inspection failures — 12 December 2026

Candidate `25ca1f170b74efc3e7f8ce069c3fe9bb1133c77e` was tested as
`8d64951973067686f087e43ca76a9b19df9074e7`, with identical tree
`7a83ccb44b62bff76918853ebeadba46e559ae52`.
The [ordinary preview](https://github.com/guguqi520/viralquiz-ai/actions/runs/48920350833)
compiled successfully and passed all seven initial locale inspections. Its new
phase record establishes a later failure at `memory_back_inspect`, after both
More-menu back checks and the memory entry/return controls completed. The native
wrapper remains correct; the homepage instead retains `scrollY=193`, placing its
header at `-117` window points. The original system image confirms the header is
out of view. The intended return helper is present byte-for-byte in the actual
simulator package. Login/focus and final navigation acceptance were not reached.

The separate [capture run](https://github.com/guguqi520/viralquiz-ai/actions/runs/48920350844)
also compiled successfully. It completed the forced English reload and confirmed
a replacement document, then failed at `capture_inspect` after 40.198 seconds.
The retained original diagnostic image has a clear header and tabs, with zero
scroll offset. No individual readiness predicate was recorded, so a native
bridge race or a geometry cause is not established. There are zero accepted
captures; Chinese and iPad cases were not attempted.

The same source passed the [unsigned device archive](https://github.com/guguqi520/viralquiz-ai/actions/runs/48920350855)
and [Apple offline verification](https://github.com/guguqi520/viralquiz-ai/actions/runs/48920350836).
These passes do not supersede the two runtime failures. The follow-up retains
bounded readiness booleans/enums and document identity in progress and final
failure reports, explicitly distinguishes missing readiness methods from an
invoked pending call, and checks initial homepage readiness before the deliberate
capture reload. Existing safety checks and report deadlines remain in place.
Runtime acceptance of that follow-up must be recorded against its actual CI source.

The follow-up return handler queues its single reset after the synchronous
homepage replacement and the already-queued native-shell mutation delivery. It
checks the exact rebuilt hero and completed shell compaction instead of waiting
for two rendering frames. New input, page exit, another transition, or a changed
page/game cancels or invalidates the reset. This is a source-defined transition
boundary; the historical receipt does not prove why its frame callbacks failed.
Read-only lifecycle diagnostics distinguish a skipped/cancelled transition, a
scroll request, its immediate return value and the currently observed offset.
They stay outside the geometry stability hash and never grant acceptance.

## Post-reset drift and isolated iOS scroll policy — 12 December 2026

Candidate `f739bb490906697eb6c2dedbe3afab4d17544985` was tested as
`f5ec6c725f04378d4c017de03de1d32f4797f498`, with identical tree
`ef23be2665f3f25bb08b6a89a29ad8dd2e4e71cb`.
Its [ordinary preview](https://github.com/guguqi520/viralquiz-ai/actions/runs/48922429808)
passed the seven initial home inspections, then failed at `memory_back_inspect`.
The lifecycle receipt now proves that the microtask executed: the single instant
scroll request returned at zero, followed by an observed scroll of 33 CSS pixels
and native offset 33.333 points. The header reached 43 window points, outside the
unchanged 62-point top safe area. Readiness was complete with no blocked predicate;
the actual original system image confirms clipping. This is post-reset drift,
not evidence that the reset failed to run. Login and focus checks were not reached.

The source exposes default-scrolling `summary.focus()` in the shared More-back
handler and root `scroll-behavior:smooth` in the website theme. The next iOS-only
packaging change adds `ios-home.css` after the shared stylesheet on `index.html`
only, setting root programmatic scrolling to `auto`. It preserves the single
guarded return reset, normal user scrolling, the shared shell and every other
route. Independent before/after packaging comparison found only the homepage
changed, the one stylesheet added and all other 94 files unchanged. This removes
a concrete scrolling contributor; neither the receipt nor that comparison proves
the exact WebKit mechanism or successful runtime repair. Native checks decide it.

The same tested source passed [device archive verification](https://github.com/guguqi520/viralquiz-ai/actions/runs/48922430035)
and [Apple offline verification](https://github.com/guguqi520/viralquiz-ai/actions/runs/48922429819).
The [four-home capture](https://github.com/guguqi520/viralquiz-ai/actions/runs/48922429861)
reached English iPhone JPEG capture, then remained at the English iPad simulator
identity query long beyond its advertised 180-second command timeout. The visible
live log's last attempt began at 03:08:58 UTC. Normal cancellation was requested
at approximately 03:27:48 UTC; the capture step ended cancelled at 03:28:57 and
the existing `always()` artifact uploader started. The run ended cancelled at
03:32:48 with no finalized capture artifact; completed-job logs were unavailable.
The English iPhone progress is therefore live-log evidence only, not a recovered
image or receipt. No complete four-image result is claimed, and no exact
operating-system cause is inferred from that boundary. The separate ordinary
preview artifact and its seven initial images plus failure image remain intact.

[CSS scrolling behavior](https://drafts.csswg.org/css-overflow-3/#scroll-behavior)
and [HTML focus behavior](https://html.spec.whatwg.org/multipage/interaction.html#dom-focus)
support this limited policy change. No extra correction loop or weaker safe-area
acceptance has been introduced.

The English/Simplified Chinese preparation metadata now explicitly labels guided
practice, checkpoints and skill exercises as requiring paid Premium membership.
The two planned member screenshots carry the same disclosure. This addresses
[App Review Guideline 2.3.2](https://developer.apple.com/app-store/review/guidelines/#accurate-metadata)
without adding a price, purchase capability, new content promise or approved
screenshot. Six existing metadata tests and the draft validator pass; the packet
remains `submission_ready=false` and cannot authorize an upload.

The store-capture command wrapper now creates an owned client process session,
keeps the existing command deadline, and bounds direct-child cleanup to five
seconds after a timeout or cancellation. It does not use an implicit context
manager wait or a second output-pipe drain. Only the owned, unreaped process group
can be signaled; an already-reaped leader cannot authorize a group signal.
The primary exception and limited stderr survive cleanup errors. Exact simulator
identity, image, locale, readiness and safe-area acceptance remain unchanged.
Five new process regressions include a real stuck client and descendant, direct
child reaping and unrelated-process survival. The integrated local suite passes
64 Python checks and 10 JavaScript navigation checks; these are not macOS runtime
acceptance. The workflow retains its 45-minute job limit with a 35-minute capture
step and five-minute `always()` upload step. Initial process creation and kernel
stalls are not claimed to have an absolute Python deadline, and the prior missing
capture artifact is not relabeled as recovered.

## Document identity in simulator evidence — 12 December 2026

Candidate `ef3eb800e027dc5cb0ccefa4f5ba91802cd9369a` was tested as
`2e2d06d39d0c5baf1ceea361073dec8bf48f705a`, with identical tree
`bdb3d1ef16c12662a549e70d688755aa23e5db11`. Its
[ordinary preview](https://github.com/guguqi520/viralquiz-ai/actions/runs/48926091310)
stopped at the initial English inspection, before game navigation. The only
readiness blocker was the timestamp identity comparison: the selected
`performance.timeOrigin` was 1797046844873, while a later sample was
1797046844893. All other predicates were ready, the native bridge was closed,
navigation had zero attempts and scroll was zero. The original diagnostic image
shows the full header and tabs inside the native safe frame. This failed run does
not establish that the preceding game-return repair works.

[WebKit bug 258572](https://bugs.webkit.org/show_bug.cgi?id=258572) documents
`timeOrigin` drift within a Document; the current WebKit implementation computes
an approximate wall-clock projection on each getter. That supports removing a
clock value from the identity contract, without proving the exact cause of this
run's 20-millisecond difference. The simulator observer now uses an immutable
Document-owned UUID, checks readiness and identity in one JavaScript evaluation,
and requires the selected document's exact identifier throughout inspection.
Forced locale reloads must expose a different Document identifier; a changed
query string or time value alone cannot satisfy that requirement. Clock values
remain diagnostic and do not determine geometry stability. The capture runner
validates matching canonical UUIDs and distinct before/after documents while
retaining the original locale, route, safe-area and three-sample criteria.

The same candidate's [unsigned device archive](https://github.com/guguqi520/viralquiz-ai/actions/runs/48926091248)
and [Apple offline verification](https://github.com/guguqi520/viralquiz-ai/actions/runs/48926091246)
passed. The actual archive includes the reviewed iOS-only homepage stylesheet;
it remains unsigned with purchase, membership and upload gates closed. Direct
unauthenticated HTTP checks also returned 200 without redirects for the configured
English support, privacy, account-deletion and billing-terms pages. That checks
public page reachability, not authenticated account deletion or billing behavior.

The document-identity repair is simulator-only instrumentation. Its next actual
native run must still complete navigation and the four-image capture before any
rendered acceptance or complete store-artwork claim.
The integrated local suite passes 67 Python checks and 10 JavaScript navigation
checks. Executed source-derived tests cover clock drift, equal timestamps across
distinct documents, stale documents, conditional reloads, copied or malformed
markers, UUID collisions and bounded diagnostic values; they do not replace the
next Swift compilation or actual WKWebView run.

## Completed public navigation acceptance — 12 December 2026

Candidate `5e8bc54c2f275ac0d5080fbae4440d469f06c8fc` was tested as
`8126d91c31787750c9fdd13d80c064ed22743a66`; both have tree
`af470e56f974a2fe7b750f0452e12a13b4b0e64b`. Its
[ordinary iPhone preview](https://github.com/guguqi520/viralquiz-ai/actions/runs/48927593617)
passed actual compilation and the complete signed-out WKWebView observer.
All seven language homes, the memory-game return, nested More/back navigation,
the logic sign-in continuation, Premium/account routing and the native navigation
boundary passed. The final homepage has zero scroll, a header at 76 window points
and tab content ending at 833 points inside the 62/34-point native safe areas.
The original final system PNG and all seven original WebView snapshots were
visually reviewed. Headers, illustrated cards and bottom navigation are clear.
The existing fixed-width selector truncates the long Portuguese display name;
the localized page itself has no horizontal overflow.

Artifact `16597355054` has SHA-256
`42c7c47bd5de29e2d5e7eaa3e50ec0cea676db2826e565f90d3d0f0e4d1f89c9`.
Its original inner simulator archive has SHA-256
`32493625f6f7aad2045893dfad37d0baf3a056d317f05b325d8d6be15c81e362`.
Both ZIP integrity checks and the packaged source manifest were verified.
The final original system PNG is 1206 x 2622; its SHA-256 is
`61c9cd4024295cc609a14946eb842ce01a183d304733197ff25148292b847773`.
The seven 1206 x 2334 WebView snapshots exclude the system area and are runtime
evidence, not a complete App Store screenshot portfolio.

DOM input focus/blur and tabbar hide/restore passed. No credentials were entered,
and `software_keyboard_verified` remains false. These controls were activated
programmatically in the actual WebView, not by physical touch. Authenticated
gameplay, paid training completion and a physical-device keyboard check remain
separate acceptance work. This run establishes the tested public navigation
repair; it does not retroactively turn the preceding failed runs into passes.

The same source passed the
[unsigned device archive](https://github.com/guguqi520/viralquiz-ai/actions/runs/48927593579)
and [Apple offline evidence checks](https://github.com/guguqi520/viralquiz-ai/actions/runs/48927593566).
The device artifact `16596214309` was independently downloaded and checked. Its
arm64 iOS executable, both compiled opaque icons and all application files except
the source-commit field in `public/native-build.json` match the preceding device
candidate. Simulator Document markers and observer code are excluded. Signing,
native purchases, durable Apple membership and submission gates remain false.

## Isolated screenshot cases and strict collection

The preceding serial
[capture run](https://github.com/guguqi520/viralquiz-ai/actions/runs/48926091268)
ended cancelled after the next candidate superseded it. Artifact `16595764099`
preserves exactly one original English iPhone JPEG, 1206 x 2622, with SHA-256
`2e75d253d21c9581ac6caca9f7ce2512d863db3e0bb20b06179e4d8a0070bec4`.
Its receipt and image hashes match; the forced English reload and safe-area
checks passed and the original image was visually reviewed. It belongs to source
`2e2d06d39d0c5baf1ceea361073dec8bf48f705a`, not the later navigation candidate.
English iPad never launched, and there is no Chinese or iPad image in that artifact.

The first iPad identity query lasted 347.444 seconds despite a nominal 180-second
command deadline. Its owned-client cleanup reports the process group signaled
and direct child reaped within the bounded cleanup. This evidence does not
localize the additional time to process creation, kernel scheduling or another
host operation. The previous serial run also stalled after the first simulator.

The follow-up therefore isolates English/Chinese iPhone/iPad capture cases in
four independent macOS jobs. Each job builds the same exact source, boots only
its own fresh simulator and retains its own original image and receipts. The
matrix does not stop sibling cases when one fails. A separate collection job
must validate all four distinct cases, expected source and shared public-resource
hashes, original media/receipt hashes, runtime/device identity and cleanup before
the matrix is complete. Independently linked native executables may have distinct
hashes; those hashes are retained without asserting binary reproducibility.
Missing, duplicate, failed or diagnostic-only cases cannot pass collection.
Local default invocation remains the existing sequential four-case path.

This is a change to capture isolation and evidence retention, not a proven cure
for the host delay. It retains the original command/report deadlines, document
identity, readiness, locale, route, no-session, closed-purchase, native safe-area
and three-stable-sample requirements. Complete collection still leaves
`visual_review_complete` and `store_submission_ready` false until their separate
requirements are actually fulfilled. The next native run must establish whether
each isolated case completes; no four-image acceptance is inferred from the
successful ordinary iPhone preview.
[GitHub matrix jobs](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/run-job-variations)

The next candidate also integrates main
`ae1547aa3b83e5294db4a1af47f70454e63642fd` without changing its eight updated
paths. Its training page distinguishes the saved selected answer from the
correct answer, restores the selected option after a saved-result read and uses
localized labels. The 36 synthetic training UI scenarios pass after integration.
This does not perform or verify a production database mutation in this iOS
workstream. Subsequent archive comparisons must include the three changed
training assets and the new source manifest; the preceding 112-file identity
observation applies only to the two earlier device candidates.

The integrated local suite passes 79 Python checks and 10 JavaScript navigation
tests. The 12 added case/collection checks exercise default four-case ordering,
single-device selection, complete and partial collections, wrong-source and
resource mismatches, language/device profile differences, malformed or modified
receipt/image data, unsafe paths, diagnostics, owned cleanup and failed matrix
conclusions. The optional observer-progress file is hash/path/size bound when
present and remains diagnostic only. These tests use synthetic fixtures; none is
an Apple screenshot, a real simulator run or a substitute for the next matrix.
