# ViralQuiz AI 3.4

Bilingual quizzes with 500 general questions, a separate 18+ education area, an optional published AI bank, and the existing general-audience video challenge.

## Adult image quizzes

The adult section includes **120 illustrated questions across eight topics**, with four options, bilingual explanations and source links. Choose basic or intermediate questions, mix both levels, and select rounds of 5, 10 or 20 questions. A round is shortened to the available pool when a topic or review collection has fewer questions.

Questions and option positions are shuffled; unseen questions are preferred until the selected pool is exhausted. Bookmark useful cards, review mistakes, and see question-level learning progress by topic. Answering a review question correctly removes it from the current mistake collection.

Adult image learning starts in **session-only mode**. After the age gate, users can explicitly enable on-device saving. Only question IDs for seen, bookmarked, mistaken, answered and correct questions are stored; raw selections and age confirmation are not stored. Turning saving off deletes the saved study record. Clear-progress controls require an inline confirmation. Storage denial or invalid records must not block quizzes. Adult learning is not sent to the existing general-game analytics.

The eight topics are consent and boundaries, communication, safer sex, testing and vaccines, anatomy, desire and wellbeing, life stages, and care and privacy. All artwork is a static, simplified educational SVG. The questions are educational and cannot diagnose health conditions.

The existing 45-question adult text bank remains available. The adult video entries, two adult MP4 files and their four VTT files have been removed. Older `?quiz=adultvideo` links enter the image-quiz age gate. The general pulse-counting video and its female narration remain available.

`adult-questions.json` is the editable source bank; `adult-bank.js` is the matching browser bundle. Keep both in the same published revision. Rebuild after reviewing an edit:

```sh
python3 adult_bank_tools.py --build
```

The visible version is 3.4; JS and adult CSS assets carry matching cache-version parameters.

## AI generation

The existing OpenAI-only GitHub workflow supports three manually selected modes:

| Mode | Candidate output |
| --- | --- |
| `quiz` | Up to 20 additional general questions, with the existing 2,000-question limit |
| `adult` | 20 additional adult image-quiz questions, with a 500-question limit |
| `media` | The existing general cover and female narration workflow |

The `adult` mode uses the Responses API with a strict JSON schema. Its reference material is the locally reviewed facts and exact source URLs already in the adult bank. It validates both languages, unique answer choices, answer indices, IDs, source URLs and repeated questions, then runs content moderation. It creates `candidate/adult-questions.json` and `candidate/adult-bank.js`; it never generates adult video or audio.

**Candidates need editorial and source review before publication.** Moderation and schema validation are not medical fact checking. The model is not browsing sources during a generation run, and source links alone are not proof of factual support. Review both languages, the correct answer, illustration labels and the cited source before publishing the two adult-bank files together.

The default text model remains `gpt-5.4-mini`, overridable through `OPENAI_TEXT_MODEL`. Paid generation requires `--confirm-paid`, and the key belongs only in the repository's `OPENAI_API_KEY` secret. Browser visitors read the static bank; playing quizzes makes no OpenAI API request.

Scheduled generation remains disabled unless `ENABLE_DAILY_AI` is true. Its existing 00:00 UTC schedule generates **general** quiz candidates only. Adult generation is selected manually. No workflow automatically commits or publishes candidates. Requests fail without automatic retries. Billing limits are external; this project does not query the balance or enforce an independent dollar budget.

The 120 illustrated questions include the original 80 plus 40 new source-checked, AI-assisted questions in V3.4. No paid request using the site's API key was made to create this release.

## Upgrade

Follow `UPDATE_V3.4_ZH.md`. This is an incremental upgrade from the released V3.3 revision `7fa4b719b9069d88576b88a5ba7204ebdd054a18`. Merge the provided files into the existing repository and preserve unchanged general questions, AI assets, scripts and media.

The existing `adult` generation workflow and static illustration renderer remain compatible. No additional media deletion or workflow editing is needed for this V3.4 upgrade.
