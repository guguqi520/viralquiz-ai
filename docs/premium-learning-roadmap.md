# ViralQuiz Premium: learning value and roadmap

Last reviewed: **11 December 2026**. Implementation: **PR #163**. Check the PR, workflow results and development thread for deployment evidence; this document is not a production deployment receipt.

## Goal and implemented scope

A paying player should understand **what to practise, how to solve it, and what they can now do more reliably**. More questions alone do not deliver that value.

Implemented for PR #163, subject to release checks:

- Six tracks: logic, numbers, patterns, probability, planning and word reasoning.
- **12 public worked methods**, two per track, fully authored in seven locales: English, Simplified Chinese, Spanish, Brazilian Portuguese, Japanese, German and French. Each includes three explanation steps, a fresh check, feedback, a common mistake and a takeaway. Public examples do not change member progress.
- Private, approved member questions selected by track and language; five-question practice, individually revealed hints, server grading and saved history. Due reviews can contain one to five questions.
- Hint-free checkpoints using questions never previously **opened in the recorded training history**, including unanswered exposures. Other existing game rounds are outside this record.
- Account-linked sessions, answers, hints, confidence, review dates and aggregate results. Independent attempts require first recorded exposure, no hints and a `sure` response. Guessed-correct answers remain practice.
- Reviews using a 1/3/7/14-day product schedule, current entitlement/content checks, source and translation snapshot validation, retry protection and deletion of the user's own training history.

See `training-content.js`, `training.js`, `training-api.js`, `supabase/design/premium-training-v1.sql`, `supabase/functions/premium-training/` and `docs/premium-training-api.md` for implementation.

**Current limit:** the private pool includes advanced families and is not yet a complete graded curriculum. Track practice is not tightly aligned with each taught method. Introductory examples do not make the whole private track beginner-friendly. Describe mixed difficulty and actual language availability accurately.

## Priority 1: staged practice aligned with each method

Complete one beginner-to-intermediate route in logic and numbers first, then extend the content standard across all tracks.

| Track | Beginner | Intermediate | Advanced |
| --- | --- | --- | --- |
| Logic | Ordering and elimination | Combined constraints | Multi-condition case tables |
| Numbers | Decomposition and estimation | Ratios and modular reasoning | Bounded counting |
| Patterns | Differences and alternation | Interacting rules | Constrained multi-feature patterns |
| Probability | Outcomes and complements | Conditioning and independence | Multi-stage models |
| Planning | Complete-route comparison | Small state tables | Scheduling and coverage |
| Words | Relationships and qualifiers | Exceptions and counterexamples | Multi-statement inference |

Every lesson needs a versioned method ID, prerequisites, difficulty, matching practice, reviewed translations and held-out checks. Follow **worked example → guided attempt → new independent item → mixed methods → later fresh check**. Educational experiments support these components in their studied settings; ViralQuiz's implementation still needs evaluation.[S1–S4]

Prioritise quality and variety over another large inventory: one defensible answer, useful graduated hints, plausible distractors, verified solutions and meaningful variation beyond changed numbers. Release each stage only when matching practice exists in its language. Viewing a lesson or repeating an explained answer must not establish mastery. Progression thresholds remain testable product assumptions.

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
