# ViralQuiz Premium: learning value and roadmap

Last reviewed: **11 December 2026**. Baseline implementation: **PR #163**, followed by the Logic/Numbers course rollout in **PR #168**. That baseline's production unit schema and reviewed 60-exercise private import were installed and verified. **[PR #172](https://github.com/guguqi520/viralquiz-ai/pull/172) contains the remaining four graded tracks and records their deployment acceptance.** All 120 additional bilingual exercises have completed actual author, independent blind-solution and third editorial review. Content review alone does not establish installation; use that release record for production and native availability. A real paid-account end-to-end completion is not claimed here.

## Goal and six-track scope

A paying player should understand **what to practise, how to solve it, and what they can now do more reliably**. More questions alone do not deliver that value.

The frontend source and additive backend contract extend the existing practice service with the following scope. The previously installed six-unit private inventory and this change's 12-unit expansion have separate release status:

- Six tracks: logic, numbers, patterns, probability, planning and word reasoning. **Each track has three recommended course units in the frontend source, for 18 units total**. Every track retains a separate mixed-practice entry. A unit starts only when its matching reviewed inventory is available on the service.
- **19 public worked methods × seven authored locales in the frontend source**: English, Simplified Chinese, Spanish, Brazilian Portuguese, Japanese, German and French. Logic has four public methods and the other five tracks have three each. Each includes three explanation steps, an interactive check, feedback, a common mistake and a takeaway. The original opposite-statements lesson remains available in mixed Logic practice. Public examples do not change member progress.
- **Baseline: 60 distinct private exercises**, each authored in English and Simplified Chinese, covering the six Logic/Numbers units. **Reviewed expansion: 120 additional distinct bilingual exercises** for the 12 Patterns/Probability/Planning/Word reasoning units. Each unit has five guided questions plus five separate checkpoint questions. The combined catalog contains 180 exercises with two language versions, not 360 different exercises. Private payloads and actual independent review evidence remain outside public assets; availability follows the separately recorded installation and release checks.
- Every unit links its taught method to its own guided and checkpoint pools. Guided rounds offer three individually revealed hints; checkpoints disable hints. Unit reviews contain one to five currently due questions from that unit, with no fallback to unrelated practice.
- Unit checkpoints can deliberately repeat their five-question pool. The UI labels partial/full repeats, shows exact fresh/repeat counts, and retains the first completed checkpoint separately from the latest one. Generic mixed-track checkpoints still require five questions never previously **opened in the recorded training history**. Other games and outside exposure are outside that record.
- Account-linked sessions, answers, hints, confidence, review dates and results. Unit/course progress is derived from saved rounds and is removed when that history is cleared. Independent attempts require first recorded exposure, no hints and a `sure` response. Repeated, hinted or uncertain answers remain practice even when correct.
- A unit is complete after one guided round and one checkpoint have both finished, in either order and regardless of score. This records completed work, not mastery, a pass mark or measured cognitive improvement. Unit order is recommended; prior completion does not lock access.
- Reviews using a 1/3/7/14-day product schedule, current entitlement/content checks, source and translation snapshot validation, retry protection and deletion of the user's own training history.

See `training-content.js`, `training.js`, `training-api.js`, `supabase/design/premium-training-v1.sql`, `supabase/design/premium-training-units-v1.sql`, `supabase/design/premium-training-all-tracks-v1.sql`, `supabase/functions/premium-training/` and [the API contract](premium-training-api.md) for implementation. The public teaching catalog is **version 3.0.0**; private unit definitions remain **version 1**. These are separate version labels.

**Availability and limits:** private unit practice is initially EN/ZH only. The other five locales retain all public teaching in the frontend source, show the unit-practice limitation, and require an intentional language switch before a unit can start. Mixed-track inventory varies by locale and can contain advanced families. A mixed round does not complete a course unit. The 18-unit starter curriculum is finite; it does not make the entire private question bank a calibrated beginner-to-advanced course.

## Starter routes

Each route uses three small method units. Titles below describe the teaching sequence, not measured ability levels.

| Track | Unit 1 | Unit 2 | Unit 3 |
| --- | --- | --- | --- |
| Logic | Ordering: connect before/after clues | Exclusion: remove candidates and propagate constraints | Case tables: check all small cases and distinguish possible from forced conclusions |
| Numbers | Decomposition: calculate with parts and recombine | Compensation: use a nearby convenient number and correct its effect | Cycles: retain the start, direction, position convention and remainder |
| Patterns | Differences: check changes between neighbouring terms | Interleaving: separate odd and even positions | Rule checks: test every transition against an explicit finite candidate list |
| Probability | Counting: enumerate equally likely outcomes | Complement: subtract a clearly defined opposite event from one | Two draws: update the remaining counts without replacement and retain the requested order |
| Planning | Routes: account for all stated travel costs | States: reuse minimum counts or costs for smaller exact totals | Scheduling: start after every prerequisite, allowing overlap only when stated |
| Word reasoning | Relations: preserve the direction of an analogy | Quantifiers: distinguish all, some and none | Conditionals: keep if/only-if directions and test converses with counterexamples |

Every unit provides a public method lesson, five matching guided questions and five separate checkpoint questions. There are only five checkpoint questions per unit in this starter pack. After exposure, another attempt is a labeled repeat, not a new independent test. Additional fresh or delayed-transfer checkpoints need additional reviewed inventory.

The prior production read verification confirms **six enabled units, each with five guided and five checkpoint exercises**, all 60 exercises available in English and Chinese, and zero course exercises in the other five locales. Those curriculum receipts exactly matched the reviewed assignments. The prior eligibility hashes for all seven locales, existing human/daily review gates and daily automation policy remained unchanged. These are baseline installation results; they do not claim installation of the new 12-unit expansion.

A separate disposable-database run exercised the prior 60-exercise bilingual pack through **120 question-level `get`/`answer` pairs**, one per exercise and language. That validates the baseline pack through the gateway in an isolated database. It is not a validation count for the new 120-exercise expansion. The production verification above is read-only; neither result is a claim that a real paid account completed the browser flow. Check the current change's CI and deployment evidence for the expansion, and [the installation review manifest](premium-training-units-installation-review.md) for its installation contract.

## Priority 1: extend and evaluate the starter curriculum

The new 120 exercises have completed independent author, blind-solution and editorial reviews. Their sealed pack is `20af4f40b3013da0a556ecede078bc0d431e13a1492a2f41856eb9e6afc9e818`; exact import, gateway and deployment results belong to PR #172. The review corrected eight superseded assignments and replaced one further question that overlapped a public example. All 120 current assignments passed the recorded 2,142-entry project-corpus comparison, including all 38 public worked-example and demo stems. This is a scoped lexical/template check, not proof of universal originality.

After deployment and the member flow are verified, evaluate whether players can apply each method to new, comparable tasks. Expand the finite checkpoint supply and add reviewed variations before promising repeated fresh checks.

Each future unit needs a versioned method mapping, recommended predecessors, editorial difficulty, matching practice, reviewed translations and separate checks. Follow **worked example → guided attempt → new independent item → mixed methods → later fresh check** when enough reviewed items exist. Educational experiments support these components in their studied settings; ViralQuiz's implementation still needs evaluation.[S1–S4]

Prioritise quality and variety over another large inventory: one defensible answer, useful graduated hints, plausible distractors, verified solutions and meaningful variation beyond changed numbers. Release each stage only when matching practice exists in its language. Viewing a lesson or repeating an explained answer must not establish mastery. Any future proficiency thresholds would need evaluation; the starter units have no score gate.

## Priority 2: useful first three days and first week

This is the next onboarding design, not an existing scheduled programme. Durations are convenience targets.

| When | Proposed experience |
| --- | --- |
| Day 1, about 5 minutes | Choose one goal; try a starting challenge; learn one method; solve a guided and a fresh example. |
| Day 2, 5–8 minutes | Recall yesterday's method before reopening it; review a difficulty; try a variation. |
| Day 3, 5–8 minutes | Take a fresh matched checkpoint; see exact results and the next useful lesson. |
| Days 4–6 | Alternate new methods with due review; introduce mixed sets after individual methods are understood. |
| Day 7 | Receive a compact weekly report; choose the next focus or a lighter schedule. |

For three-day access, clearly show duration, renewal behaviour and next-plan choices. Preserve useful history after expiry, subject to deletion choices. Public examples should help players judge fit before paying.

## Priority 3: meaningful progress

Compare **the same task family, difficulty, mode and assistance conditions** across dates, using new items. Current aggregate counts are a practice record, not a before-and-after evaluation. Separate accuracy, hints, confidence, delayed retention and sample size. A harder later session must not appear worse simply because raw accuracy falls.

Use concrete feedback such as “8 of 10 new two-condition questions solved without hints.” Keep small samples provisional. Add timing comparisons only with reliable timing and comparable conditions; preserve untimed learning. Delayed checks matter, and correct guesses still benefit from feedback.[S2][S3][S5]

Measure learning alongside first-lesson completion, review return, week-one return, conversion, cancellations and cost per active member. Conversion alone does not establish learning effectiveness.

## Later mechanics, retention and cost

Build actual **memory** tasks with controlled sequence exposure and recall; **attention** tasks with targets, distractors, misses and false selections; and **spatial** tasks involving rotations, reflections or assembly. Do not relabel trivia as these capabilities. Use original accessible mechanics and held-out variants. Game-score improvement does not establish broader cognitive transfer.[S6][S7]

Reminders must be opt-in, adjustable and easy to pause. Prefer a useful review prompt over streak pressure. Offer coaching grounded in approved methods, the verified solution and the player's error. Reviewed explanation trees come first; unrestricted chat is unnecessary. Any later AI explanations need bounded outputs and content checks.

Keep examples lightweight, reuse reviewed content and cache suitable explanations. Avoid a paid model call for every answer. Track marginal session cost and use a current approved budget, not a remembered balance. Assess affordability and unit economics before promising unlimited AI, discounts or extra tiers. This roadmap changes no prices or billing settings.

## Competitive context and sources

Lumosity sells full workouts, recommendations and deeper insights.[C1] Elevate's free tier already includes study materials, weekly reports and error review; paid access adds content and deeper tracking.[C2] Basic explanations alone therefore offer limited differentiation. ViralQuiz should demonstrate a useful connection between **method, appropriately staged practice and trustworthy feedback**. Competitor feature pages are not evidence of efficacy or guaranteed conversion.

All sources retrieved **11 December 2026**. Research dates below are publication dates; dates of the product pages were not established.

- **[S1] Sweller & Cooper, 1985:** [Worked examples and algebra learning](https://www.tandfonline.com/doi/abs/10.1207/s1532690xci0201_3).
- **[S2] Roediger & Karpicke, 2006:** [Test-Enhanced Learning](https://journals.sagepub.com/doi/abs/10.1111/j.1467-9280.2006.01693.x).
- **[S3] Cepeda et al., 2008:** [Spacing Effects in Learning](https://journals.sagepub.com/doi/abs/10.1111/j.1467-9280.2008.02209.x). Does not validate our exact review intervals.
- **[S4] Rohrer & Taylor, 2007:** [Mixed mathematical practice](https://link.springer.com/article/10.1007/s11251-007-9015-8).
- **[S5] Butler et al., 2008:** [Feedback for low-confidence correct answers](https://pubmed.ncbi.nlm.nih.gov/18605878/).
- **[S6] von Bastian & Eschen, 2016; online 2015:** [Adaptive working-memory training](https://pubmed.ncbi.nlm.nih.gov/25716189/).
- **[S7] Owen et al., 2010:** [Putting brain training to the test](https://www.nature.com/articles/nature09042).
- **[C1] Lumosity, official Help Center:** [Subscription features](https://help.lumosity.com/hc/en-us/articles/31154803624983-What-do-I-get-when-I-purchase-a-Lumosity-subscription).
- **[C2] Elevate, official Support:** [Free versus upgraded features](https://support.elevateapp.com/hc/en-us/articles/4402930775835-What-s-included-in-the-free-version-vs-the-upgraded-version).
