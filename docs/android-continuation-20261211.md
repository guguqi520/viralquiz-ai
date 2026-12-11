# Android development continuation — 11 December 2026

## Scope and current evidence

This continuation improves the Android purchase client and Google Play backend.
It does not activate native production or license-test purchases, create a Cloud
project, submit an app to Google Play, or establish real billing acceptance.

At preparation time the deployed Google billing function was version 1, with all
12 TypeScript files matching main commit
`a0078493704f8d60b733666e473cb92328aae3db`. The reviewed catalog was already sealed
at `2026-12-11T13:55:12.424444Z`. Native production, test and worker switches were
OFF; purchase and notification tables and tester approvals were empty. The prior
temporary content-review grant had been revoked.

## Changes

- Keep purchase buttons reserved while a Play purchase is unresolved. Re-read
  authoritative server membership after purchase verification and restoration.
- Recover from a missed purchase callback after a completed activity pause/resume
  cycle, a focused app window and successful queries of both Play product types.
  An old response cannot clear a newer purchase attempt.
- Serialize restoration with purchase preparation and verification. The client
  never grants entitlement from a callback or local purchase record.
- Preserve the remaining paid period for valid user, system and developer
  cancellations. Expired, paused, on-hold, replaced and malformed receipts remain
  ineligible.
- Support post-expiry Play Store resubscription using Google's temporary prior
  account context, the durable owner mapping, an acknowledgment that restores the
  obfuscated account ID and a fresh provider read before reporting access.
- Add an optional dedicated Cloud Scheduler OIDC identity for reconciliation.
  It uses the fixed audience and exact Google identity and remains disabled by
  default. Existing server-key calls and all database release gates are retained.
- Add an explicit license-test purchase mode to the manual signed-build workflow.
  The default stays purchase-disabled. Builds pin their source, validate their
  compiled mode and record source, version and artifact hashes. No store upload
  is performed by this workflow.

## Local verification

On the integrated source, the Google billing behavioral suite passed **77 tests**
and the mobile/build workflow Python suite passed **19 tests**. The latter includes
**52 billing-controller cases**, **13 purchase-page cases**, full packaged web
assets and **18 extracted Java purchase-gate scenarios**. Google and database
transports are simulated in the backend behavioral suite. These results are not
a physical-device or Play payment test.

Full Android compilation, emulator and backend type/SQL CI results will be recorded
after the submitted source completes those checks. No signed build or deploy is
claimed by this preparation record.

## Scheduler prerequisite and rollback

Two guarded attempts to install the old private pg_net/pg_cron prerequisite
failed and rolled back. The first rejected remaining API-role access; the second
failed inside additional ACL diagnostics. Post-checks confirmed neither extension,
schema nor enqueue helper remained installed. No scheduler job was created.
The installed billing/content function fingerprint remained
`7981301dcfe79bc60f54770e985a516d59f80cf63d160a553727a4b90184628f`.

Managed Supabase owns the pg_net PUBLIC grants and the project role cannot revoke
them. The private-queue requirement was preserved. The replacement connection is
documented in [Cloud Scheduler setup](google-play-cloud-scheduler-20261211.md).
The older extension/scheduler SQL files are historical fixtures and must not be
installed into this project.

## External connection still required

The available browser returned HTTP 403 / “Site Unavailable” for the Google Cloud
project-creation page, including one reload. No login form or Cloud project was
available. No project, service account, credentials, RTDN subscription or Scheduler
job was created in this continuation.

The owner must create the dedicated ViralQuiz project or provide access through
a working Cloud console before its actual project ID and dedicated service-account
identities can be connected. Secret keys belong in the server secret store and
must not be pasted into chat or committed to this repository.

After connection, the remaining acceptance work is a real Play license-test
purchase, restoration, expiry/renewal/refund lifecycle checks and an approved
signed build installed through the Play test track. Public release follows those
results; source-level checks cannot substitute for them.

## Primary references

- [Google subscription lifecycle](https://developer.android.com/google/play/billing/lifecycle/subscriptions)
- [Google subscription acknowledgment and restored account IDs](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.subscriptions/acknowledge)
- [Cloud Scheduler HTTP authentication](https://docs.cloud.google.com/scheduler/docs/http-target-auth)
- [Supabase managed pg_net privilege limitations](https://supabase.com/kb/troubleshooting/revoking-access-to-pg_net-objects-has-no-effect-0bbc16)
