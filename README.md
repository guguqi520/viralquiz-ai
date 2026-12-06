# ViralQuiz AI 3.6

Bilingual quizzes with daily AI publishing, 455 built-in general rows, a separate 45-question adult text bank, and an initial 120-question illustrated adult bank. The existing 19 published general AI questions are retained at installation. Live bank totals grow after successful daily publications.

## Daily questions

The homepage offers the latest **five general questions**. After the 18+ confirmation, the adult area offers the same day's **five illustrated education questions**. Visitors can also use the complete active banks, basic/intermediate filters, 5/10/20-question rounds, bookmarks, mistake review and optional on-device study progress.

The frontend reads paired `daily-status.json` and `daily-questions.json` with no-cache requests, validating batch identity, date, counts and membership. Old batches show their actual date; pending, inconsistent or future-dated data is never advertised as new today. Adult JSON refresh happens after age confirmation. A missing update does not disable existing banks.

Version and JS/CSS cache parameters are 3.6. Social Play Mode adds mobile full-screen quizzes, per-question deep links, and five Facebook share preview pages. Adult content stays static and educational; general video and female narration remain available. Quiz play never calls the OpenAI API.

## Automated generation and publishing

`daily-ai.yml` runs on main at **00:17 UTC / 08:17 Perth**, with recovery at **02:17 UTC / 10:17 Perth**. It supports manual runs and starts when `daily-ai-config.json` or the daily workflow changes on main. GitHub scheduling is best effort, not an exact delivery-time guarantee.

1. `daily_ai.py prepare` checks the Perth day, published data, reserve queue, attempts and spending guard, then writes a dated cost reservation.
2. The workflow commits and pushes that reservation before paid work. `run` verifies the checkpoint commit and unchanged ledger/plan. Interruptions retain reserved costs.
3. Enough previously reviewed, unpublished reserve questions can be published without another API call. Otherwise separate model requests propose up to eight questions per missing collection. General generation receives only general history and no adult evidence.
4. Candidates pass schema and audience checks, bilingual exact/near-text checks, complete historical embedding comparisons, moderation and separate source/answer/language/duplicate/audience reviews. Both reviewers receive clearly named bilingual options and zero-based answer keys to verify. Each approved collection is checkpointed before the next audit; a later timeout retains approved reserves.
5. Exactly five per collection are written to the banks and paired daily files. A missing or rejected collection prevents that day's publication, while accepted reserves are retained for recovery.
6. Valid public files are committed together, explicitly deployed through Pages, and checked against the live manifest and question-file hashes.

Recovery skips AI if today is already published and can retry deployment. At most two generation attempts are reserved per Perth day; individual HTTP requests are never automatically retried. Old `generate.yml` is now **manual only**, preserving quiz/adult/media candidate modes. Those manual commands are independent of the daily spending ledger and still require review.

## Repeat prevention and evidence

`ai_dedupe.py` indexes every existing bank, including adult text. It normalizes Unicode, punctuation, whitespace and case; rejects an English OR Chinese exact duplicate; checks obvious rewrites and specific concept IDs; and compares bilingual question/answer embeddings. History remains after an older generated question leaves an active bank. Existing legacy repetitions become one history identity; this release does not rewrite legacy general games.

The embedding model is `text-embedding-3-small`, 256 dimensions. Missing, malformed or mismatched historical vectors stop generation. A cosine score >=0.92 is rejected. Nearest historical questions also go to the separate reviewer to catch paraphrases or repeated learning points. These checks reduce semantic repeats; automatic systems cannot prove that every interpretation is unique.

Adult candidates use unused, source-checked learning objectives from `daily-source-facts.json` and limited current excerpts from the reviewed source registry. `daily_sources.py` excludes objectives already covered in any bank or permanent history. `source_text.py` extracts article/main paragraphs rather than navigation, rotates source sections, and preserves complete text units. It does not recycle old quiz explanations. Checked fact snapshots expire after 180 days; unavailable live sources never revive exhausted facts.

Questions identify supplied evidence cards; code supplies the URLs. Checked fact IDs and exact learning objectives enter permanent history, preventing a second question from disguising the same objective. Questions cannot invent citations. Prompts/review exclude diagnoses, individual treatment advice, new doses, screening schedules and legal rules. Content is adult education, not a health assessment; model review and moderation are not clinician certification.

`ai_audience.py` checks both question languages, every answer choice and explanations for adult/clinical content in general questions. The model must also approve audience suitability. Misclassified reserves and legacy general reserves without that audience review are quarantined with their original data and reason; they are not silently reassigned or published. Sanitized rejection flags and reasons remain in the ledger for diagnosis.

`ai_reasoning.py` blocks truth-value, paired-statement, liar and self-reference puzzles until a formal verifier is available. Existing reserves and the publication check enforce the same restriction. Known answer-index boilerplate is removed from learner explanations before review. Editorial withdrawals keep their original history and costs; a corrected daily batch records which reviewed reserve replaced the withdrawn question.

The active general AI bank is capped at 2,000 and the adult image bank at 500, preserving curated adult source questions. Older automatic questions can rotate out; their question/answer identity stays in permanent history, and prior full revisions stay in Git history.

## Cost and credentials

Default model: `gpt-5.4-mini-2026-03-17`. Reviewed price assumptions: USD0.75/M input tokens, USD4.50/M output tokens; embeddings USD0.02/M input tokens.

The workflow reserves **USD0.20 per generation attempt**, at most **USD0.40/day**, under a **USD4.00 monthly estimated guard**. Request preflight uses a conservative UTF-8 input-size estimate plus output-token maximum. Completed API usage replaces estimates; timeouts/unknown outcomes retain them. Cached-input discounts are not assumed.

These are local estimated limits, not a provider-enforced billing cap or balance query. Separate manual generation, other apps and future price changes are outside this guard. Unpriced model changes are refused. Only the Actions generation step receives `OPENAI_API_KEY`; keys never enter browser files, logs or committed state.

`.ai-state` stores question history, reserve queues, embeddings and cost metadata in the GitHub repository, excluded from the website build. This repository is public, so committed state is public too; it contains no visitor learning records.

## Deployment and operation

- GitHub Pages Source must be **GitHub Actions**. Main branch rules and the github-pages environment must permit the authorized workflow; protections are not bypassed.
- `pages.yml` deploys on main pushes, manual dispatch, or calls from daily generation. Explicit deployment is needed because bot GITHUB_TOKEN pushes do not start a normal Pages branch build.
- `build_site.py` allowlists website files and rejects mixed adult/daily revisions. It excludes source scripts, tests, AI configuration, state, candidates and credentials.
- `deployment.json` records source commit and public hashes. Live verification must pass before calling a release deployed.
- Pause daily work with repository variable `DAILY_AI_PAUSED=true`, or configuration `enabled:false`. Existing questions remain available.
- Inspect Actions → Publish daily AI questions and `.ai-state/ledger.json` for sanitized failures. Do not erase the ledger/history to force another attempt.

See `UPDATE_V3.5_ZH.md` for Chinese setup instructions.

## Validation

Offline tests use temporary files and fake HTTP only:

```sh
python -m unittest discover -s tests -p 'test_daily*.py'
```

Browser checks cover mobile/desktop daily batches, stale/mixed data, Perth midnight, age confirmation, fresh adult-bank loading and previous study features. Fixtures are never published as real daily questions.

Official references: [OpenAI model/pricing](https://developers.openai.com/api/docs/models/gpt-5.4-mini), [embeddings](https://developers.openai.com/api/docs/guides/embeddings), [GitHub schedules](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule), [Pages custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).
