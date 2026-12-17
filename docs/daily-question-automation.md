# Daily reviewed question generation

## Operating contract

The owner treats 50 Free and 100 Premium as reference goals and existing daily safety ceilings, not mandatory output. The worker attempts new reviewed questions within the existing authorized budget; less output is normal when the budget or quality gates stop work. No rejected candidate counts as delivery.

The workflow is `.github/workflows/daily-question-generation.yml`. It runs at
minute 17 each hour and uses a fixed UTC+8 content calendar. Each run attempts current-day work; already accepted but unpublished older Free rows are recovered without purchasing historical quota deficits. A day at both safety ceilings makes zero OpenAI calls. GitHub's scheduled start time is best effort, not a precise
delivery-time guarantee. `workflow_dispatch` also provides immediate recovery.

The worker preserves content dates and actual spend dates. It selects older work only for publication recovery, then returns to today; it does not spend a later day’s budget merely to fill a previous day’s numerical shortfall. The old five-question procedural publisher
and fifty-candidate draft workflow remain manual only, avoiding competing
scheduled writes and duplicate API spend.

## Acceptance and rejection

Each small batch goes through:

1. OpenAI generation of bilingual, self-contained reasoning puzzles.
2. Strict local structure, safety, bilingual option, and cross-bank duplicate
   checks. The baseline includes the base, featured, AI, archived Free bank and
   private Premium stems. Numeric substitutions and near-identical templates
   are rejected. The Free generation prompt never includes private Premium
   examples, while local cross-bank comparison still prevents public copies.
3. A separate blind OpenAI request receives only questions and options. It
   independently solves the English and Chinese versions without the proposed
   answer, explanation or hints. Both answers must agree with the key, be unique
   and carry high confidence and a short derivation.
4. A separate editorial request checks the full proposed answer, explanation,
   translation, play value and Premium hints. Every required flag must pass.
5. Both review responses bind to the candidate ID and exact content hash.
   Changing content after review invalidates its review.
6. Each passing question is persisted immediately. Failed candidate bodies are
   discarded, with only operational rejection counts/reasons retained. The next
   batch prioritizes the smallest known category inventories, within the existing 50/100 ceilings, time limits and durable cost guards.

For explicit spelling rules with four single ASCII word/string choices, a local
guard also requires each Chinese option to retain the same original token in
the same position. Chinese glosses and full-width presentation are allowed;
substituted words, reordered choices, changed letter case, and extra Latin
tokens are rejected before the blind-review request. This is a narrow check,
not a general translation validator. Semantic vocabulary/translation questions,
numeric options, multiword options, other scripts, and unrecognised rule wording
continue to rely on the independent solver and editorial checks. It does not
prove the answer or validate letter manipulations inside explanations.

The initial automatic lane deliberately uses self-contained reasoning. It does
not pretend that an AI answer or a syntactically valid URL establishes external
facts. Questions requiring unverified outside information are rejected. The
system checks reduce error risk but cannot prove that any language model is
infallible; a reported content defect can still be investigated and withdrawn.

## Free inventory balance and honest categories

The existing Free50 producer reads the same deduplicated public catalog used
by the full Free library. It counts the actual current files, including reviewed
additions and immutable archives; inventory numbers are not hardcoded.
Each candidate slot prioritizes the smallest current inventory, including accepted-but-not-yet-materialized rows once. No daily category minimum is required; the 40% per-category safety ceiling remains. Equal daily additions would preserve an old imbalance; filling lower
inventories instead lets the counts converge. Once inventories are equal, a
full fifty-question allocation gives ten to each.

| Generated content category | Existing visible destination |
| --- | --- |
| `logic` | Logic (`logic`) |
| `science` | Trivia (`trivia`) |
| `patterns` | Visual (`visual`) |
| `words` | Riddles (`featured`) |
| `math` | Brain Blitz (`ai`) |

The allocation fits inside the existing batch of at most five questions. A
single generation request can ask for multiple categories; category slots are
checked before paying for independent review. Failed candidates leave their
slots unfilled and are replenished on the existing recovery path. Accepted
checkpoint work is retained, even when a later inventory snapshot changes the
ideal mix. Premium also prioritizes the least represented five generator categories using the existing canonical inventory; legacy categories outside this taxonomy are not silently relabeled. The gateway does not expose publication state in that inventory, so this count can include stored, unpublished records; a published-only inventory would require a separate reviewed gateway change. The
workflow, schedule, server start policy, model, budget reservations and daily
quotas are unchanged.

Visual additions must display actual symbols, shapes or arrows in both question
editions. A local guard rejects absent graphical content; the independent
editor must also reject decorative symbols, plain number sequences or prose
describing an unseen picture. Words/riddles must be solvable from each displayed
edition with language-specific rules stated. Memory and reflex activities are
separate gameplay mechanisms and are not counted as text-question inventory.
These automatically generated payloads cover their reviewed English and
Simplified Chinese editions; other locales still require actual approved
translations.

## Publication and storage

Every nonempty accepted Free batch can be materialized and verified. Schema-3 partial archives extend a date only by appending exact immutable accepted rows; existing schema-1/2 full archives cannot change. The existing daily game changes only when at least five accepted questions are available for a newer date, and later additions do not replace that round. With fewer than five, retain the previous verified round.

The current quick-play JSON is bounded to 2,000 recent entries. Previous
questions remain in `free-daily-archive` and are included in the generated,
digest-verified Free catalog. The catalog supports 150,000 rows; hitting capacity
fails explicitly and preserves accepted progress instead of deleting history.

New schema-2 archives preserve the original accepted source ID and content
category, and add an explicit `content-category-v1` route to the destination
above. Their quick-play window retains aligned `question_categories` metadata.
The catalog uses the immutable archive as the routing authority, so the mixed
quick-play file cannot accidentally assign every new question to AI first.
New routed shard rows retain `source_id` and `content_category`. Existing
schema-1 archives remain in their original AI category with the same catalog
IDs; rerunning publication does not rewrite or move them.

Only accepted Free content is committed to GitHub. Premium questions, answers,
private history, candidate batches, and rejected bodies are never placed in
public source files, CI logs, or uploaded CI artifacts.

Premium acceptance atomically creates a `general_content.questions` record and
a distinct, exact-content machine approval. The existing paid entitlement check
still controls index, question and answer access. Existing authenticated human
signoffs remain valid and are never rewritten to claim a machine review.
Self-contained questions have an explicit source mode and an empty external
source list; no fake reference URL is inserted.

Free completion requires the website deployment to finish and an independent
verification to locate every accepted question in live manifest-bound shards.
For routed archives this also verifies the correct destination, original
accepted source ID and content category. A matching question body in the wrong
category cannot confirm the Free quota.
Only then does the private ledger mark the Free rows as published. A Pages
failure therefore causes a deployment retry, not another 50-question generation.
The legacy database completion flag still records whether the 50/100 ceilings were reached. The workflow instead requires all accepted questions to be actually published, and does not fail simply because the reference numbers were not reached.

## Identity and spending

The worker obtains a short-lived GitHub Actions OIDC token for audience
`viralquiz-daily-generation`. Supabase's `daily-question-publisher` bridge checks
the signature and exact repository IDs, main branch and workflow identity.
Browser sessions and public API keys alone cannot publish content. The worker
does not receive a database password or Supabase service key.

The only pre-existing Actions secret required for paid requests is
`OPENAI_API_KEY`. Model snapshot: `gpt-5.4-mini-2026-03-17`.

Before **every** generation, blind-solver or editorial API request, the database
durably reserves the conservative maximum token cost. Settled token usage
releases unused reservation. Lost or uncertain responses retain their full
liability. Model input/output rates used for these estimates are USD0.75/4.50
per million tokens, checked against the official model documentation when this
pipeline was introduced. Pricing changes should be reviewed before changing the
model snapshot or estimator.

Operational spend guards come from the existing private server policy; this
change does not replace or raise them. They are maximum guards, not a promise
of actual charges or available OpenAI credit. Persistent API failures, insufficient provider credit, and reached guards preserve all accepted progress. Actual delivery and publication counts are reported without labeling a budget-limited shortfall a fault. It never lowers quality or reports a partial quota
as complete.

## Operations and verification

- Actions workflow: `Generate reviewed questions within the authorized budget`.
- Pause new work: repository variable `DAILY_QUESTION_GENERATION_PAUSED=true`.
- Server pause: `general_content.daily_automation_policy_v1.enabled=false`.
- Inspect counts, budget reservations and completion through the server-only
  `vq_daily_generation_gateway_v1('status', {"day":"YYYY-MM-DD"})` RPC.
- `resume_day` provides the server-validated historical starting point; the worker checks for unpublished accepted Free rows and otherwise selects today. The unchanged production gateway uses
  server dates rather than trusting arbitrary future or pre-authorization dates.
- `daily_runs_v1`, `daily_accepted_questions_v1`, `daily_attempts_v1`,
  `daily_api_calls_v1` and `machine_approvals_v1` retain operational evidence.
  All are private with forced RLS; browser roles have no direct access.

Meaningful regression coverage includes a full simulated150-question run with
rejected replacement candidates, zero-call reruns, provider outage/resume,
budget stop, immutable review snapshots, Premium/public separation, durable
reservations, immutable Free archives and live49-versus50 verification. OIDC
tests use real locally generated RSA signatures with negative identity cases.
Database fixtures exercise quota enforcement, idempotent insert, content-digest
invalidation, role isolation and budget settlement independently of OpenAI.

Inventory regressions additionally exercise mixed-category batches without
extra AI calls, checkpoint-respecting allocation, convergence of uneven
inventories, changed source counts, unchanged legacy archive IDs, actual
five-destination shards, rejected forged routing and all-fifty-body deployments
that still fail because one question is in the wrong destination.
