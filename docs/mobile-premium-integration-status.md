# Mobile and Premium integration status — 11 December 2026

## Fixed snapshots

- Published Android Internal testing binary 10002: `f1fa11f0289633ac1235ce341f84be53db51f6f8`. See [release record](android-10002-internal-release.md).
- Remote main inspected for this integration review: `031d6ca34acacde8970924cad5ad165ed9727398`.
- [Exact comparison](https://github.com/guguqi520/viralquiz-ai/compare/f1fa11f0289633ac1235ce341f84be53db51f6f8...031d6ca34acacde8970924cad5ad165ed9727398): three later commits and 32 changed files; the fixed build source is the comparison's merge base.
- Open pull requests at the initial snapshot: none. This is a point-in-time observation; refresh before applying another branch.

| Later change | State and effect |
| --- | --- |
| PR #169 — `745669d20b8ea3ccd0d82f73964553ff7df4d82e` | Merged. Google Play deployment configuration and backend documentation; does not update 10002 bytes. |
| PR #170 — `50fece684fc2b7442345551c2db8665298879673` | Merged. Private manual normal-account acceptance workflow and instrumentation. Its public smoke checks passed; the authenticated test class compiled but had not run at the recorded handoff. |
| PR #168 — `031d6ca34acacde8970924cad5ad165ed9727398` | Merged. Matched Logic/Numbers unit UI, additional public methods, unit-aware sign-in continuation and additive training gateway/schema. |

## Feature and deployment boundaries

| Area | 10002 fixed package | Main / retained backend evidence | Remaining work |
| --- | --- | --- | --- |
| Public Skill Paths | Six tracks and 12 public examples in seven locales | Fifteen public methods in seven locales | Build a separately reviewed later Android version if these newer resources are to be distributed natively. Do not relabel 10002. |
| Matched course units | No PR #168 unit map or unit-specific start UI | Three Logic and three Numbers units; five guided plus five separate checkpoint exercises per unit | Actual entitled-account course completion remains unverified in this record. |
| Private exercise languages | Existing generic training client | Recorded course inventory: English 60, Simplified Chinese 60; other five locales zero | Preserve deliberate EN/ZH language choice for private unit rounds; translated public lessons do not prove private content availability. |
| Google Play payments | License-test-capable build, production purchases disabled | Internal release available to the unchanged test group | Catalog/configuration, real licensed-device purchase, restore and backend receipt acceptance are not proved by a successful build or release. |
| Normal account QA | Not declared passed | Private manual lane is merged; authorized account setup is incomplete at this snapshot | Run the scoped authorized lane after secure credential completion, then record its exact source separately from 10002. |
| iOS | No iOS artifact produced by this Android release | iOS packaging and store-readiness preparation in progress from a fresh reviewed main | Separate iOS origin/navigation/purchase UI, Xcode simulator evidence, Apple signing/account/store setup and StoreKit work remain to be evidenced. |

### Signed 10002 / training v2 compatibility review

The actual signed AAB's `training-api.js` and `training.js` were read and compared with PR #168's edge validator and SQL gateway. All six old actions retain their accepted fields: `overview(locale)`, `start(track,mode,locale,request_id)`, `get(session_id,question_id)`, `hint(session_id,question_id,hint_index)`, `answer(session_id,question_id,selected_index,confidence)`, and `reset(confirmation)`. The existing response fields used by 10002 remain present. `unit_id` is optional only on `start`; additional session/unit fields do not remove old fields.

Generic learn/checkpoint selection excludes reserved unit questions, while due review may include an authorized previously learned course question. Nullable new session columns preserve old sessions. The same live entitlement, current-source, owner, order and scoring checks remain authoritative. No breaking old request/response contract was found in this source review.

Known display limits remain: 10002 can resume a unit session opened on the website using the existing session ID, but its old UI does not show the new unit title or unit progress; a new `unit_content_unavailable` error falls back to the old generic error message. These are older-client presentation limits. This review did not complete a real-account end-to-end compatibility test.

## Verified existing CI and deployment

These existing runs were read; this review did not dispatch or rerun them:

| Main run | Result |
| --- | --- |
| [Website 48740956975](https://github.com/guguqi520/viralquiz-ai/actions/runs/48740956975) | Success at `031d6ca34acacde8970924cad5ad165ed9727398` |
| [Premium Skill Paths 48740956986](https://github.com/guguqi520/viralquiz-ai/actions/runs/48740956986) | Success at the same source |
| [Android build 48740957167](https://github.com/guguqi520/viralquiz-ai/actions/runs/48740957167) | Success at the same source; not the uploaded 10002 binary |
| [Android emulator 48740956989](https://github.com/guguqi520/viralquiz-ai/actions/runs/48740956989) | Success at the same source; does not establish account login or billing |

## Private curriculum dependency — corrected state

The retained private archive is **not merely an unfinished author draft**. Its README, installation record and post-import verification describe the completed reviewed bilingual pack and installed backend, while the earlier preflight's `database_import_performed: false` describes an earlier stage.

The archive `ViralQuiz_60_Course_Questions_Reviewed_20261211_PRIVATE.zip` is 746,729 bytes, SHA-256 `cb874d1c9c6e4d933254763fb2fcc1d5a3c017805d14f790e577f519461e6d33`. All 71 files listed by its archive manifest matched their declared SHA-256; the archive has 72 entries including the manifest.

Retained `production_after_import.json` records six enabled units, 60 review receipts, 60 mappings, five guided and five checkpoint questions in every unit, exact reviewed receipts, EN/ZH availability only, and preserved earlier inventory hashes and policy. This review inspected that retained evidence; it did not independently rerun a production database query. The separate disposable-database record reports 120 bilingual get/answer pairs across 24 rounds and explicitly does not claim a production paid-account flow.

Do not import the same batch again, copy the archive into public assets, or treat its historic unreviewed author-state field as current deployment state. The retained import transaction is historical evidence, not an instruction to execute it. Paid question payloads, answers and raw evidence remain outside this repository and all mobile bundles.

## Integration sequence and ownership

1. Preserve signed 10002, its upload identity and original build receipt unchanged. Append deployment observations only to release records.
2. Before another Premium change, refresh main and compare exact source. Changes already merged through PR #168 are an existing dependency, not a branch to merge a second time.
3. Keep unfinished iOS or Premium work isolated until its owner supplies an exact diff, applicable verification, language/content availability, and readiness review. Do not auto-merge an unfinished thread.
4. For a later Android package, choose a new unused version code, build from the approved commit, verify the actual packaged training assets, and verify that the next release is within the user-authorized track and scope. Production remains closed unless explicitly authorized and supported by acceptance evidence.
5. For ordinary-account QA, use the authorized normal login route and record actual login/gameplay results. Do not inject an identity, entitlement or receipt, and keep account secrets out of files and logs.
6. iOS preparation is owned by the iOS build and store-readiness lanes. Their planned changes must preserve Android defaults, exclude private content, keep purchase capability honest, and be reviewed before CI dispatch or submission. Active isolated work includes an iOS-specific overlay/simulator lane, exact `capacitor://localhost` origin acceptance in three APIs, and an authenticated deletion-request queue with constrained manual fulfillment. None is recorded as merged/deployed by this snapshot. Existing iOS StoreKit source is catalog-only with purchases rejected; Apple server reader helpers alone are not a complete purchase/entitlement path.


## Later Premium draft — integration checkpoint, 11 December 2026

[PR #172](https://github.com/guguqi520/viralquiz-ai/pull/172) was inspected as an **open draft**, head `42aa8683817212eff28a030cbd890bebb65605e9`, based on `031d6ca34acacde8970924cad5ad165ed9727398`. It proposes three units each for Patterns, Probability, Planning and Words, bringing the planned course map to 18 units and the public method library to 19 methods across seven interface languages. Its additional 120 private questions were still undergoing separate author, blind-solver and editorial review; the new units remain disabled until their reviewed private append is verified. These are planned draft changes, not current public/native availability.

The current iOS preview source `be06b51699a9c8df11dfe6960e70c9315c2f4382` combines main `01c0ace34562feec9e77498dafaae7860295c4aa` with PR #174 head `305a53733f42a963bc3b36cb94f349fc892069c9`. It includes the completed PR #168 six-unit/fifteen-method interface and the published account-deletion intake, while leaving PR #172 separate. The signed Android 10002 remains the earlier immutable binary described above.

A concrete merge dependency was identified: PR #172's raw draft `supabase/functions/premium-training/handler.ts` (blob `18aee3191a37a51486ac3dc04b0e24d391483b40`) still lists only the website and Android origins. It predates the exact `capacitor://localhost` support merged in PR #171 and deployed in training v3. Before deploying the completed Premium extension, merge against current main and retain that exact iOS origin and the existing independent Auth/entitlement checks. Do not deploy the old draft handler verbatim over the newer live function.

When the draft's content review and backend verification are complete, preserve the first six units and existing progress, verify the additive 120-question import and language availability, then build a new native candidate from the reconciled commit. Read actual packaged training assets and exercise the intended member flow. Keep private question payloads/answer keys out of public/native bundles. This checkpoint records the owner's requested follow-through; it does not change the draft's state or publish it prematurely.

## Mobile integration closeout — 11 December 2026

PR #174 is merged as `c2884ee3a4ef4b427f6e735dcd8074754de40943` after successful final iOS public launch/screenshot, Android build and Android emulator checks. See [the final iOS acceptance and remaining store work](ios-app-store-readiness.md#final-public-simulator-acceptance--11-december-2026). PR #171's exact iOS API origins and PR #175's published deletion intake are now merged and deployed. These later observations supersede the initial in-progress table and sequence above; they do not change the immutable 10002 release or claim that authenticated, paid or Apple-store acceptance passed.

The owner has confirmed an existing company Apple Developer Program account. Team identity, signing and App Store Connect records still require actual account verification. For the authorized ordinary-account Android QA lane, the email environment secret is saved; secure entry of the app password and the authenticated run are still pending. No private account identifier or credential is included in this record.

## Six-track course reconciliation — PR #172

The Premium work was reconciled with main `cd6a16838ab6477930bd6bdee368caf47ab728ae` before its release candidate was built. This retains the merged iOS simulator preview, exact `capacitor://localhost` API origin, published account-deletion intake and its safe login continuation. The eighteen-unit handler extends the unit allowlist while retaining the current independent Auth and entitlement checks. The old two-origin draft handler is not the reconciled deployment source.

The shared public assets now define nineteen methods in seven interface languages and eighteen course units. Offline Android and iOS packaging checks verify the actual copied catalog and every unit's local route and login continuation. The iOS simulator workflow also watches changes to the shared course assets, so subsequent course edits trigger its build/launch lane. Public simulator launch and packaged-route tests remain separate from real-account and StoreKit acceptance.

All 120 added private exercises have their actual author, blind-solver and editorial evidence sealed outside the public repository. Production schema/import, exact bilingual runtime results, integrated CI and website deployment are recorded in [PR #172](https://github.com/guguqi520/viralquiz-ai/pull/172). A new Android store binary needs its own version code and release acceptance; these source changes do not alter the already published immutable 10002 package. No Apple signing, store submission or paid-account completion is established by this reconciliation record.

## Ongoing-practice source integration — 11 December 2026

The first ongoing-practice candidate starts from main `44f27e57c182ce258be0ba5c84d787bcf7630e04`, retaining the completed six-track course release and existing native origins. It adds a shared-web-client entry for `start` with `mode: "practice"` and a required existing `unit_id`. The training transport, account identity, public course catalog, native routes and payment configuration are unchanged.

The entry is capability gated: an older backend without `overview.capabilities.unit_practice === true` displays the original course flow. An upgraded backend must also report that the selected unit has sufficient reviewed practice before a clickable entry appears. Fresh-pool exhaustion is disclosed as repeat practice, and actual round/per-question exposure comes from the server. Original guided/checkpoint completion is retained; the new `last_practice` result is displayed separately.

Android and iOS packaging use the same `training.js`, `training-api.js`, `training-copy.js` and `training.css` as the website. The new mode uses the existing authenticated endpoint, hints, grading, resume and due-review queue. The source does not embed any new private question, answer key or review evidence. Existing clients retain their old requests; an older client resuming a new-mode session can have less specific labels, so source compatibility alone does not establish a real-account acceptance result on the fixed 10002 binary.

Offline UI/transport tests cover capability and inventory gating, both supported private languages, explicit repeats, saved-session resumption, response mismatch rejection, answer recovery without write replay and preservation of old course results. Package checks confirm copied shared assets and local course/login routes. These are source and offline packaging checks; this candidate record does not claim a new signed native release, simulator run, real-account flow, StoreKit purchase or store submission. The immutable Android 10002 version and all Apple signing/release credentials remain unchanged.

The ongoing-practice schema and private content are separate backend release dependencies. Until their installation and reviewed import are confirmed, the capability-gated client does not advertise them as delivered. Future protected follow-up forms and the larger capacity roadmap remain outside this first candidate.

## Ongoing-practice production reconciliation — 11 December 2026

[PR #178](https://github.com/guguqi520/viralquiz-ai/pull/178) is merged as `96f02ac40fac77ea501af6063f55d9cbb423ab6b`. The following production observations supersede the candidate-only deployment status immediately above. Historical Android 10002 statements remain unchanged.

The `premium_training_practice_v1` SQL release is installed; its source SHA-256 is `400cc4adf75d5f663fccfb55672a44e56d4e7ed332af9ccd89bd06d49c4c9dab`. The deployed `premium-training` edge function is version 5, with exact source readback confirmed. The sealed practice pack, canonical SHA-256 `dbb377ec3ac5f60b7c91fcb408c44744a3a603e5b588abe19aedc962ed54554c`, was imported successfully: 60 new exercises across six units, ten per unit, with all 60 available in both English and Simplified Chinese. The existing 180 core exercises and eighteen enabled units were preserved, and the exact pre-import question fingerprint and existing settings remained unchanged. Private exercises and their review evidence remain outside public assets and native bundles.

Local disposable-database QA used the actual sealed pack: 25 rounds, 125 graded answers (60 English, 60 Chinese and five repeat exposures), and 24 hints. Late-failure transaction rollback and replay guards passed. These are actual content/runtime checks, separate from the authenticated production member journey.

All four CI checks passed for the exact PR source `249db201ac6eadde6bd660afcb8238282d83558c`: Premium validation including PostgreSQL 17, Android build, Android emulator and iOS simulator. [Website deployment run 48779512022](https://github.com/guguqi520/viralquiz-ai/actions/runs/48779512022) then succeeded for merged commit `96f02ac40fac77ea501af6063f55d9cbb423ab6b`. Independent live checks confirmed that [playviralquiz.com](https://playviralquiz.com/) reports that commit and serves `training.js`, `training-copy.js` and `training.css` with bytes matching the exact committed files and deployment manifest.

This release did not create or publish a new store binary. Positive authenticated browser and device QA remains unperformed because the known project/test accounts lack qualifying entitlement. Successful CI, local runtime checks and public deployment do not establish that member acceptance result. The fixed Android 10002 release and separate Apple signing, store submission and purchase acceptance status are unchanged.
