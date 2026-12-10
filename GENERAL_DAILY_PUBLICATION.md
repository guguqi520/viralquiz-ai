# General daily publication

The current daily challenge publishes five newly generated ordinary puzzles.
It uses ten reviewed reasoning mechanisms and selects five different mechanisms
per round. The mechanism families repeat; this does not claim five completely
new reasoning mechanisms or a fresh OpenAI API response every day.

`general_daily_generator.py` produces puzzle parameters, bilingual text,
four distinct answers and explanations. Every answer must agree with a second
implementation: enumeration, dynamic programming, direct state simulation or
set counting. The publication contains replayable specifications, so a changed
answer or question fails validation before the website is built.

This generator makes **zero external API calls and spends USD 0**. It does not
change the existing USD 2 daily-AI monthly configuration or any project budget
ledger. Existing AI draft and Premium workflows remain independent. The legacy
combined generator stays disabled.

## Daily operation

- `general-daily-publish.yml` runs once per shared round day and also supports
  manual dispatch. Generator/workflow source changes also run the verified publication path. GitHub schedules are best effort, not an exact-time promise.
- The workflow generates the current scheduled day only. Rerunning an already
  published day validates and preserves its exact bytes; it never refreshes
  an old puzzle's date. Failed generation retains the previous publication.
- A persistent history rejects any earlier specification and either-language
  exact stem, including questions removed from the 2,000-item public bank.
- Source changes during generation stop the push. The four publication files
  are committed together. The existing Pages workflow is called explicitly,
  because commits made with `GITHUB_TOKEN` do not start another push workflow.
- A deployment failure can be retried by rerunning this workflow without
  generating another round or making a paid API call.
- Set repository variable `GENERAL_DAILY_PUBLICATION_PAUSED=true` to pause
  this new general-only publisher. This does not alter other schedules.

## Commands

```bash
python -m unittest tests.test_general_daily_generator -v
python general_daily_generator.py publish
python general_daily_generator.py verify
node tests/general_daily_publication_test.cjs
```

The public bank source is `mixed-reviewed-general`: it contains the previously
reviewed OpenAI questions plus these verified procedural puzzles. Exact original
wording and specifications do not repeat; template-level or semantic novelty is
not guaranteed. No customer data, subscription rights or private member
question bank is read or modified by this workflow.
