# ViralQuiz — Long-term Question Growth & Engagement Architecture

Status: design + safe code foundations, 2026-12-07. **These are goals,
not existing question inventories or active generation schedules.**

## Product concept

- **Free catalog:** approximately 600 strong questions at baseline,
  then **50 new, accepted questions per day** when the pipeline is proven.
  Discovery-first, replayable and shareable. Mix quick logic, lateral
  thinking, surprising factual trivia, visual reasoning and playful
  personality prompts; do not turn every batch into number sequences.
- **Premium private catalog:** approximately 1,800 unique questions at
  baseline, then **50 new, accepted questions per day** once authenticated
  access and editorial governance are ready. More multi-step logic,
  evidence-based decision making, higher difficulty, richer explanations,
  expert-level material. The 18+ education track is completely separate
  and does not count toward the ordinary Premium target.
- **18+ handling:** The existing public adult education visual bank
  (130 items at last repository audit) is NOT identical to a paid,
  privately protected Premium bank. A private track requires real
  independent age assurance, proper geographic eligibility checks and
  appropriate clinical/editorial review. Never expose private answers
  or take a DOB checkbox as sufficient assurance.

## Verified repository baseline (not a private database query)

| Existing source | Approximate current count |
| --- | ---: |
| `questions.js` base free questions | 455 |
| `ai-questions.json` extra free questions | 29 |
| Nominal free question entries | 484 |
| Distinct full free puzzle fingerprints (stem + options + answer) | 480 |
| Exact repeated full puzzle fingerprints | 4 |
| `adult-questions.json` public educational visual questions | 130 |
| Supabase private Premium questions | Previously verified as 84; not re-read by this audit |

Full-puzzle comparisons matter: the 130 visual puzzles intentionally
share the prompt "Tap the different symbol" but have different symbols and
answer positions; those are NOT 130 duplicates. The distinct 480 count is
a structural fingerprint, not a clinical/factual quality certificate.
At least 120 more unique free puzzles are needed to reach 600 before any
manual editorial rejection. Public adult
education questions are kept separate from the 600-free target until the
product category/age policy is deliberately reviewed.

## Target mixes and progression

Free daily 50 proposed questions: **10 easy, 25 medium, 15 hard**.
Premium daily 50 proposed questions: **5 easy, 20 medium, 25 hard**.
Category mixes should be diversified rather than fixed at only one
theme; difficulty and novelty matter more than hitting numerical quotas.

At the TARGET baseline, 30 fully accepted publication days would
add 1,500 new free and 1,500 Premium questions, reaching approximately
2,100 free and 3,300 Premium, respectively. This is a projection only.
The system must publish fewer if quality or cost gates reject items.

## Quality loop

1. Seed an evidence/subject plan with diverse categories and approved
   sources. For 18+ or health claims, source/clinical review is mandatory.
2. Generate candidates in bounded batches. Record generation budget
   reservations before any paid API call; allow no unbounded retries.
3. Compare candidates with existing catalogs, active questions, private
   draft history and previous batch hashes. Reject exact/near duplicates,
   repetitive templates, bad translations, malformed options, misleading
   answer clues and lopsided answer-position distribution.
4. Use AI critic as editorial *triage*: fun, clarity, originality, difficulty,
   factual risk and actionable improvement ideas. AI scores are not evidence
   that an answer is true or medically accurate.
5. Reject/revise weak candidates. Human or qualified expert reviews
   factual correctness, visual assets, explanations, language, sensitive
   material and source support.
6. Stage accepted drafts in a private queue. Promote only through a separate
   audited approval + publication gateway, never through arbitrary browser
   claims or a client-side switch.
7. Monitor aggregated, privacy-respecting signals such as quiz completion,
   non-sensitive skip rates, replays, voluntary likes and challenge shares.
   Avoid collecting individual answers to intimate health questions as
   analytics or user profiling data.
8. Reevaluate low-performing questions for rewriting/retirement while
   preserving historical attempts and audit trails. Do not silently replace
   a graded question's answer.

## What is implemented now

- `question-growth-config.json`: target counts, 50+50 candidate goals,
  daily/monthly **proposed** cost caps, and automatic flags OFF.
- `question_growth.py inventory`: reads public catalog sizes safely.
- `question_growth.py review --audience free|premium --input file.json`:
  offline candidate schema/difficulty/diversity/duplicate checks;
  prints codes and counts, never candidate questions or answer keys.
- `question_ai_review.py`: optional explicitly paid AI editorial critic.
  It requires 50 locally checked candidates, refuses unconfirmed paid calls,
  caps estimated cost, and writes private results OUTSIDE the public repo.
- The existing daily GitHub workflow continues **5 ordinary + 5 adult**
  candidate publications per successful day with its existing guards.
  It was NOT changed to 50+50 in this commit.
- The private Premium generator currently prepares 96 *review-only*
  drafts in the restricted Supabase `question_drafts` table only when
  explicitly invoked. It does NOT yet support daily 50 operations.

## Still required to make 50+50 automatic

- Set up candidate generation in bounded reviewed 10-question batches,
  duplicate history covering every existing free and Premium question,
  durable retry/idempotency keyed by date + audience + batch.
- Extend daily budget accounting and queue/review persistence for much
  higher token usage. Validate model availability/pricing before enabling.
- Build an approved promotion path: free content may auto-release only after
  the entire quality/safety gate is verified; private Premium requires
  mature billing/age/content authorization and qualified review.
- Perform realistic volume tests and rollback/pausing rehearsals.
- Turn on schedules only after both pipelines pass those tests and budget
  authorization. **Do not claim 100 questions/day is running today.**

## Local dry-run commands (no API or database calls)

```bash
python question_growth.py inventory
python -m unittest tests.test_question_growth tests.test_question_ai_review -v
python question_growth.py review --audience free --input /private/path/free-50.json
python question_growth.py review --audience premium --input /private/path/premium-50.json --premium-history-file /private/path/premium-history.json
```

`question_growth.py review` does NOT write a database record, does not
use OpenAI and never publishes. The optional AI critic requires explicit
`--confirm-paid`, `OPENAI_API_KEY`, and an output path outside the
repository, and should only run after candidate quality checks pass.

## Private Premium history requirement

Before reviewing a new Premium batch, export a vetted private history JSON
outside the public repository: `{"content_bank":"general_content","inventory_count":0,"stems":[],"translated_stems":[]}` for a verified empty ordinary bank.
For a nonempty bank, both arrays must contain corresponding English and
Chinese stems for every existing ordinary approved/staged question, with
counts matching the independently reconciled inventory and no normalized
duplicates in either language. Never export the legacy 84 adult questions
into this ordinary history. Old English-only manifests fail closed. No server or
browser access to Premium answer keys is created by these audit scripts.
Both the offline quality gate and the optional paid AI critic refuse to
review Premium drafts without this private history file. Any future daily
workflow must read the confidential history server-side rather than placing
it in public GitHub commits or logs.
