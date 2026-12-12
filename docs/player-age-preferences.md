# Coarse age declarations and optional email offers

This document describes the implementation and rollout behavior. Database and
Edge deployment on 12 December 2026 is recorded separately in
[the backend deployment evidence](age-preferences-deployment-20261212.md).
The matching frontend, new app packages and real-account declaration journey
remain pending at that checkpoint.
The product serves ages 13 and over. Promotional emails are limited to players
who declare they are at least 18 and separately choose the existing optional
email checkbox. This is a product privacy control; it is not a claim that Google
requires the same age screen or marketing threshold for every 13+ game.

## What the implementation does

The email-code form asks for an age group with no preselected answer. A blank
answer or “Under 13” stops that form before it requests an email code. Under-13
answers stay in the page and are not written to a profile. The public Supabase
authentication endpoint is not changed by this feature; the screen is a client
eligibility declaration, not independently verified age or a server signup ban.
Existing password sign-in and already authenticated accounts continue to work.

After verified email authentication, the account flow saves only `13_17` or
`18_or_over` to the account's private analytics profile. It stores the declaration
time and policy version `2026-12-12`. It does not collect a birthday, date of birth,
identity document, country or parental identity. It does not infer age from an
email address or payment. A player can correct the declaration in account
preferences. Like any self-declaration, it can be inaccurate.

The database enforces the marketing restriction independently of the checkbox.
Unknown age and `13_17` cannot have `marketing_opt_in=true`. Old client versions
use the same protected RPC and cannot bypass the new table constraint. An adult
declaration makes the choice available; it never subscribes the player. Changing
an adult declaration to `13_17` atomically pauses any existing opt-in. Changing
back does not reinstate it. Email verification and account-service emails are
separate from these optional offers.

On migration, existing opt-ins have unknown age. They are paused with an
`age-policy` audit entry and `marketing_age_paused_at`. Their original consent
history is retained. No user-withdrawal timestamp is fabricated. The private
dashboard labels this as a policy pause, not a personal withdrawal or evidence
that any email was sent or withheld.

Age data stays in `player_insights.profiles` with forced RLS and no direct client
or service-role table access. The Edge service verifies the session's Auth UUID;
clients cannot supply another account's UUID. Deleting the Auth account cascades
to the profile and consent history. There is no marketing sender or campaign
export in this change.

## Compatibility and deployment order

The candidate filename was first generated locally with the verified official
CLI `supabase@3.6.0` using `supabase migration new player_age_preferences_v1`:
`20261212115809_player_age_preferences_v1.sql`. The reviewed SQL was copied into
that generated file without changing its contents. The subsequent successful
remote application was recorded as version `20261212120606`, named
`player_age_preferences_v1`. The repository filename is now aligned with that
actual history entry as `20261212120606_player_age_preferences_v1.sql`, with
identical SQL. Keeping both filenames would make the original candidate appear
to be a separate pending migration; do not reapply it under the earlier version.

1. Run the existing analytics fixture and the new
   `supabase/tests/player_age_preferences_fixture.sql` in separate disposable
   PostgreSQL databases, plus the Edge and client tests.
2. Apply the reviewed database migration first. This step completed on
   12 December 2026 and is recorded as
   `20261212120606_player_age_preferences_v1.sql`; verify that history entry
   instead of applying it again. It moves the original gateway implementation
   into a private helper, retains its public signature and adds the age guard.
   The reviewed design SQL and migration remain byte-identical.
3. Deploy the matching `player-analytics` Edge code next. Version 7 is active at
   the recorded checkpoint, with `verify_jwt=false` and the existing in-function
   Auth verification retained. Existing profile, gameplay and admin actions keep
   their payloads. During a rolling upgrade, the new database is compatible with
   the older Edge, but that older Edge cannot accept an age update.
4. Publish the matching seven-language account page and package it for Android
   and iOS. The native password adapter hides the optional OTP age fields in
   password mode. The select has no HTML `required` attribute, so a hidden
   select cannot block password-form validity. OTP validation is explicit in
   its own handler.
5. Validate a normal unknown-age account, a teen declaration, explicit adult
   opt-in, withdrawal, account switching, and existing reviewer password login
   against the deployed version. Record actual deployment and store evidence
   separately. These source changes do not submit a Play declaration or release.

The client waits for `profile.age_policy_version=2026-12-12` before saving age
or enabling email opt-in. With an older backend, sign-in and gameplay continue;
the account UI says email preferences are unavailable, sends survey fields only,
and does not rewrite existing consent. If an age write fails, it does not proceed
with a marketing write. Results from an earlier account cannot update or replay
preferences as a new account.

For a frontend or Edge rollback, retain the database migration and its guard.
Older clients still support profile reads, survey changes, explicit opt-out and
gameplay. Reverting code must not silently reinstate suppressed opt-ins. A failed
migration rolls back transactionally. Any separate schema rollback needs a new
reviewed migration; do not remove the marketing constraint or grant access to the
private helper as a shortcut.

## Verification

Local dependency-free commands:

```sh
node tests/run_player_edge_tests.mjs
node tests/member_login_otp_test.cjs
node --test tests/member_age_client_test.cjs
node tests/member_session_persistence_test.cjs
node tests/player_insights_ui_test.cjs
```

The `Private player analytics fixtures` workflow uses PostgreSQL 16 and Deno for
the database and Edge checks. Its disposable age fixture covers old-client
compatibility, unknown/teen denial, explicit adult opt-in, correction, policy
audit, NULL-safe checks, permissions, rate limits and account deletion. Browser
contract tests use synthetic accounts and do not prove real email delivery or
independent age verification.

## Policy references

- [Google Play target audience and content](https://support.google.com/googleplay/android-developer/answer/9867159?hl=en)
- [Google Play Families policy](https://support.google.com/googleplay/android-developer/answer/9893335?hl=en)

Google requires accurate target-audience declarations and applies additional
Families rules when an audience includes children. The definition can vary by
locale. This self-declaration feature alone does not establish compliance with
every regional children's-data rule or authorize wider store distribution.
