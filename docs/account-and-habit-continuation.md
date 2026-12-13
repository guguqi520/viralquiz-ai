# Account and daily-play continuation map

This change extends the existing product. It does not introduce another question
producer, scheduler, reminder automation, identity store or billing entitlement.
The account code is a default-off web draft; the daily-habit work is a pure rule
module and an explicitly synthetic design preview. Neither is part of the frozen
Android 10017 candidate.

## Existing work to reuse

| Existing implementation | How this change uses it |
| --- | --- |
| `member-login.js`, `native-session.js`, existing email OTP/password flows | Keep the existing session owner, generation fences, age preferences, sign-out and authoritative membership read. Social identity methods use the same server account UUID. |
| `docs/account-acceptance-20261212.md` and the existing deletion flow | Preserve completed account acceptance. A future habit ledger must join the existing account-deletion lifecycle; it is not a replacement account system. |
| `.github/workflows/daily-question-generation.yml` and `daily_question_pipeline.py` | Keep the existing Free50/Premium100 producer, quality reviews, budget reservations and incomplete-day recovery. No new generation schedule or OpenAI request is added. |
| `daily_free_publication.py` and the private accepted-content ledger | Project eligible, actually published Free sources into the proposed fresh-question pool, using stable source IDs and immutable review hashes. Do not use daily display-slot IDs as canonical question IDs. |
| Existing private Premium and course services | Keep entitlement and course rules. Daily habit integration cannot expose private questions or treat a new Premium mixed question as a new course unit. |
| Existing locale dictionaries and reviewed localized question records | Reuse locale codes and review gates. Interface coverage, translated source coverage and unique question counts are different quantities. |
| Published feedback/help/redeem entry in PR 220 | Reuse these entry points. This draft does not rebuild support or activate a promotion. |

## New work and exact boundary

**Social sign-in:** the account page has a hidden provider UI and the Web PKCE
core. The application release flags and manual-link flag are false. Actual
provider configuration, consent/identity acceptance and native callback bridges
remain prerequisites. See `social-sign-in.md`.

**Daily habit:** `daily-habit-rules.js` defines the calendar-day policy and
canonical source exclusions. `design/daily-habit-preview.html` is an isolated
review artifact with simulated time and accounts. It sends no requests and never
requests notification permission. The proposed private schema is under
`supabase/design/`, not the migration directory. See `daily-habit-integration.md`
and `daily-habit-rules.md` for the missing service and persistence boundaries.

**Reminders:** opt-in daily reminder controls are demonstrated only in that
preview. No ChatGPT reminder, email sender, push schedule or native notification
plugin is created by this change. A released reminder must use the authenticated
daily-completion state, explicit consent and system permission, with at most one
reminder per account day and cancellation after completion.

## Continuation discipline

Before continuing, read this map and the current main commit, check open work,
then change the existing owner of a function. Do not revive old paused content
producers, create a parallel Free/Premium generator, restart completed account
tests as new work, or infer a deployed feature from a draft or green synthetic
test. Operational schedules and budget values remain in their existing private
policies; this document does not replace or alter them.
