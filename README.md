# ViralQuiz AI 3.3

Bilingual quizzes with 500 general questions, a separate 18+ education area, an optional published AI bank, and the existing general-audience video challenge.

## Adult image quizzes

The adult section now includes **80 illustrated questions across eight topics**, with four options, a short explanation and source links for every question. Each round contains five questions. Questions and option positions are shuffled; unseen questions are preferred until the selected topic is exhausted. Topic history and answers stay in page memory, not browser storage or analytics.

The eight topics are consent and boundaries, communication, safer sex, testing and vaccines, anatomy, desire and wellbeing, life stages, and care and privacy. All artwork is a static, simplified educational SVG. The questions are educational and cannot diagnose health conditions.

The existing 45-question adult text bank remains available. The adult video entries, two adult MP4 files and their four VTT files have been removed. Older `?quiz=adultvideo` links enter the image-quiz age gate. The general pulse-counting video and its female narration remain available.

`adult-questions.json` is the editable source bank; `adult-bank.js` is the matching browser bundle. Keep both in the same published revision. Rebuild after reviewing an edit:

```sh
python3 adult_bank_tools.py --build
```

The visible version is 3.3; JS and adult CSS assets carry matching cache-version parameters.

## AI generation

The existing OpenAI-only GitHub workflow supports three manually selected modes:

| Mode | Candidate output |
| --- | --- |
| `quiz` | Up to 20 additional general questions, with the existing 2,000-question limit |
| `adult` | 20 additional adult image-quiz questions, with a 500-question limit |
| `media` | The existing general cover and female narration workflow |

The new `adult` mode uses the Responses API with a strict JSON schema. Its reference material is the locally reviewed facts and exact source URLs already in the adult bank. It validates both languages, unique answer choices, answer indices, IDs, source URLs and repeated questions, then runs content moderation. It creates `candidate/adult-questions.json` and `candidate/adult-bank.js`; it never generates adult video or audio.

**Candidates need editorial and source review before publication.** Moderation and schema validation are not medical fact checking. The model is not browsing sources during a generation run, and source links alone are not proof of factual support. Review both languages, the correct answer, illustration labels and the cited source before publishing the two adult-bank files together.

The default text model remains `gpt-5.4-mini`, overridable through `OPENAI_TEXT_MODEL`. Paid generation requires `--confirm-paid`, and the key belongs only in the repository's `OPENAI_API_KEY` secret. Browser visitors read the static bank; playing quizzes makes no OpenAI API request.

Scheduled generation remains disabled unless `ENABLE_DAILY_AI` is true. Its existing 00:00 UTC schedule generates **general** quiz candidates only. Adult generation is selected manually. No workflow automatically commits or publishes candidates. Requests fail without automatic retries. Billing limits are external; this project does not query the balance or enforce an independent dollar budget.

The 80 initial illustrated questions were AI-assisted and source-checked during this update. No paid request using the site's API key was made to create this release.

## Upgrade

Follow `UPDATE_V3.3_ZH.md`. Keep the current published `ai-questions.json`, `ai-cover.png`, `ai-orbit.mp3`, `questions.js` and general media. Upload all new and changed files together, including `adult-bank.js`, `adult-art.js` and `adult.css`. The workflow belongs at `.github/workflows/generate.yml`, not at the repository root.

Remove `stress.mp4`, `consent.mp4`, `stress-en.vtt`, `stress-zh.vtt`, `consent-en.vtt`, and `consent-zh.vtt` from the current branch to remove the retired adult media from the deployed files.
