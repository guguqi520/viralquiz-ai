# Daily habit service v1

Local implementation candidate; deployment and content import are separate
reviewed operations. No purchase, membership or notification setting is changed.

`POST /functions/v1/daily-habit` uses the existing Supabase publishable `apikey`,
`Authorization: Bearer <current account access token>` and JSON content type.
The Edge verifies Auth and SQL verifies the same still-live Auth session. The
request never accepts a user ID, score, clock, completion date or reward.

Supported locales: `en`, `zh-CN`, `zh-TW`, `es`, `pt-BR`, `ja`, `de`, `fr`, `id`,
`ko`. Coverage is determined from actually imported, approved locale rows.
There is no English fallback for an unavailable locale.

## Requests

| Action | Exact fields besides `action` |
| --- | --- |
| `status` | `locale` |
| `enroll` | `time_zone`: named IANA zone, including `UTC` |
| `start` | `locale`, `request_id`: UUID |
| `resume` | `session_id`: UUID |
| `answer` | `session_id`: UUID, `position`: integer 1–5, `selected_index`: integer 0–15, `request_id`: UUID |

Options have length 2–16; the submitted index must also be within the actual
question's displayed options. Each item requires one explicit selection. Wrong
answers count towards completing the five-question participation journey.
Timeouts/skips cannot silently award completion in v1.

Generate request UUIDs in memory. Preserve a start/answer UUID across network
retries; changing the answer with an already used UUID fails. Repeated starts
resume the compatible open session instead of allocating five additional items.
The session's locale is fixed. A start in a different locale returns
`session_locale_locked`; the UI can offer explicit resume in the stored locale.

Enrollment stores a timezone once. Repeating the same enrollment is idempotent;
another zone returns `time_zone_locked`. Travel does not reset or replace this
calendar. No location lookup is performed.

## Responses

Successful calls share these fields:

```text
ok: true
account_id: verified UUID
enrolled: boolean
time_zone: string | null
server_now: UTC ISO timestamp
today: YYYY-MM-DD | null
completed_today: boolean
age_eligible: boolean
history_scope: "daily_habit_since_enrollment"
progress: null | rules.project-compatible object
session: null | {
  id, locale, state: "open"|"complete"|"expired"|"withdrawn",
  question_count: 5, answered_count, correct_count,
  started_at, expires_at, started_day, completed_at, completed_day
}
```

`progress` contains `current`, `best`, `lifetimeCompletedDays`, `completedDate`,
`today`, `completedToday`, `missedFullDays`, `resetOnDate`, `timeZone`,
`nextMilestone` and `achievements`, matching `daily-habit-rules.js`. Milestones
are `daily_habit_3`, `_7`, `_14`, `_30`; earned rewards are recorded atomically,
once per account for life. The UI uses the returned server day and account ID
for any reminder cleanup; it must not substitute the browser's day.

`status` also returns `availability:{locale,available_count,published_count,ready,reason}`
for unreserved approved questions, plus the recoverable open session summary.
`reason` is null when ready, otherwise `pool_exhausted`, `locale_unavailable`,
`publication_not_started` or `content_unavailable`. All success responses include
`supply:{state,enabled,starts_on,next_content_at,next_content_at_kind}` derived
from the existing publication policy. `state` is `scheduled`, `active`, `paused`
or `unknown`. A future `next_content_at` is only the earliest generation start
(`next_content_at_kind:"earliest_generation_start"`), not a promise that new
reviewed content will appear then. Once active, that field is null rather than a
guessed next publication. No budgets or private generation details are returned.
`premium_availability:null` means this Free service makes no assertion about
private Premium coverage; a Premium link must not promise unverified quantities.
`enroll` does not
allocate questions. `start`/`resume` return `question`, either null or:

```text
{position, canonical_id, prompt, options: [displayed strings]}
```

`answer` returns `answer:{session_id,position,request_id,selected_index,
correct_index,is_correct,explanation}`, `next_question` in the same question
shape or null, and `completion:null|{credited,reason,newlyEarned}`. The answer
indexes refer to displayed order. `duplicate:true` labels an identical retry.
No answer/explanation is supplied for a new
unanswered question. An identical answer retry returns the stored judgment;
it never regrades, consumes more items, or reissues a reward. The fifth accepted
answer is the only completion path. `completed_day` comes from the trustworthy
completion instant in the saved timezone, including rounds crossing midnight.

`start` on a day already completed returns that day's completed session with
`question:null` and `already_completed:true`; it does not spend another five
questions. `resume` can return a completed owned session and its completion
summary. Completed sessions do not contain a fresh next question.

## Fixed errors

Errors have `{ok:false,error:<code>}`. Some conflicts also include the owned
`session` summary. Do not render arbitrary server diagnostics or tokens.

| HTTP | Codes |
| --- | --- |
| 400 | `invalid_request`, `invalid_time_zone` |
| 401 | `login_required`, `verified_email_required`, `session_expired` |
| 403 | `invalid_origin`, `age_confirmation_required` |
| 404 | `session_not_found` |
| 409 | `enrollment_required`, `time_zone_locked`, `session_locale_locked`, `request_conflict`, `answer_conflict`, `question_order`, `session_closed`, `content_changed`, `content_unavailable` |
| 413 | `invalid_request` for an oversized body |
| 429 | `rate_limited` |
| 503 | `service_unavailable` |

`content_unavailable` may include `locale`, `available_count`, `required:5`.
Its correct UX is unavailable content, not a simulated result or a repeat pool.
After logout/account switch, discard late responses and pending actions using
the existing account-generation fence. A token refresh may retry the same UUID
only for the same account. Do not transfer a pending answer to a new account.

## Content, privacy and deletion boundary

The service reuses published Free `fq-auto-*` accepted records and exact reviewed
public-source manifests. It has no player import action, generator or cron.
Premium `gq-*` data is never copied into this pool. A static public projection
tool is provided for repeatable reviewed import; its output does not activate
itself. Historical browser seen keys and aggregate analytics cannot backfill
canonical account history before enrollment.

Five identities are conservatively reserved at start, including unseen items.
Normal recovery must resume the same session. Source withdrawal or expiry does
not reset that ledger or old rewards. Account deletion follows the existing
Auth deletion lifecycle and cascades habit state; progress reset is not an
alternative account-deletion path. Habit payloads and Auth tokens are not logged.
