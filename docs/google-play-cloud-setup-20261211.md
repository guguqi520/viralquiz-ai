# ViralQuiz Google Play Cloud setup — RTDN and scheduled maintenance verified

**Current state:** the dedicated `ViralQuiz` project is `viralquiz-517414`,
number `638354274936`. The owner's Cloud Shell screenshot on 11 December 2026
confirms the Android Publisher, IAM and Pub/Sub APIs are enabled and the three
service accounts below were created. Do not create another project.

| Account | Immutable uniqueId | Purpose |
| --- | --- | --- |
| `viralquiz-play-api@viralquiz-517414.iam.gserviceaccount.com` | `107864370381016665719` | Provider receipt verification |
| `viralquiz-rtdn-push@viralquiz-517414.iam.gserviceaccount.com` | `115245012404501665509` | Authenticated Pub/Sub push |
| `viralquiz-reconcile@viralquiz-517414.iam.gserviceaccount.com` | `101589922537196803165` | Cloud Scheduler identity |

After the owner's explicit approval, the Play API identity was granted app-scoped
access to `com.playviralquiz.mobile`. The Play Console now shows it **Active**.
Its four app permissions are app-information read, the implied app-quality read,
financial-data read, and order/subscription management. Account admin, app admin,
production publishing, test publishing and all other app permissions are OFF.
No account-wide permission was selected. This access has no automatic expiry.
No refund, cancellation, payment or app publication was performed.

The owner's later Cloud Shell screenshot confirms `RTDN_TRANSPORT_READY`: the
topic, authenticated push subscription and required resource-scoped IAM bindings
are present and passed the script's read-back checks. The receipt identifies the confirmed
push subject `115245012404501665509`, the exact endpoint/audience below, wrapped
messages, seven-day retention and no inactivity expiry. It also records
`playTopicConfiguredByThisScript=false`, `testMessageSent=false` and
`paymentEnabled=false`.

The owner completed private preparation and saved all 13 Google Play
configurations in Supabase at `2026-12-11T15:20:02Z` (23:20:02 Australia/Perth).
The subsequent read-only check inspected names and SHA-256 digests only. All ten
non-secret identity/metadata and flag digests match the intended values; the three
private configuration entries have stored digests, and their values were not read.

Play RTDN is now enabled with topic
`projects/viralquiz-517414/topics/viralquiz-play-rtdn` and the option covering all
subscription, voided-purchase and one-time-product notifications. A test sent from
Play was authenticated, encrypted, persisted and completed in the database inbox.
The exact notification evidence appears in phase 5. This confirms the notification
ingestion path. The owner's subsequent read-only API check passed for the three
exact active product options and the voided-purchase list (zero sampled rows,
no next page). A real license-test purchase still requires separate verification.
Earlier Scheduler attempts stopped at
`BILLING_NOT_ENABLED`, before any API enablement or job creation. The owner then
linked a billing account. The next attempt passed billing but stopped at
`IAM_PERMISSION_CHECK_FAILED`, before job creation or any IAM grant. The owner's
read-only diagnostic at 00:03:26 on 12 December 2026 (Australia/Perth), using
SHA-256-verified commit `216250c4`, identified HTTP 403 / `SERVICE_DISABLED` for
`cloudresourcemanager.googleapis.com` at `PROJECT_PERMISSIONS`. It attempted no
job creation. The owner's 00:06:47 screenshot confirms successful API enablement
and `SCHEDULER_PREPARED_PAUSED` from the unchanged pinned script. The fixed job
and region, identity, endpoint/audience, minute schedule and `PAUSED` state match
the Scheduler runbook. No dispatch, additional IAM grant or payment-gate change
occurred during setup. Maintenance gates were subsequently enabled, with the
database worker read back true at `2026-12-11T16:09:11.693417Z` and both
reconciliation environment flags saved true at `2026-12-11T16:09:52Z`. A manual
run while `PAUSED` failed at 00:10:52 (Australia/Perth) with
`FAILED_PRECONDITION`: `Job.state must be ENABLED for RunJob`; no dispatch occurred.
Readback at `2026-12-11T16:10:58Z` still had null cursor/completion. The owner then
confirmed resume at 00:13:13 with `Job has been resumed.`; no YAML state/schedule
was printed. The first database read at `2026-12-11T16:13:33Z`, before the next
minute tick, had null cursor/completion, no error and no active lease. The first
scheduled scan then passed: readback at `2026-12-11T16:14:43.897393Z` showed
`maintenance_healthy=true`, cursor `2026-12-11T16:13:33.585027Z` and completion
`2026-12-11T16:14:04.597852Z`, without error or backlog. A second automatic cycle
was verified at `2026-12-11T16:15:47.089145Z`, with cursor advanced to
`2026-12-11T16:14:35.283144Z`, completion advanced to
`2026-12-11T16:15:05.793786Z` and health still true. Scheduled recurrence is
accepted; production/test gates and all release-approval flags remain false.

The agent browser returned HTTP 403 at the project-creation page; the owner
completed the Cloud-side phases in their own Cloud Shell. The resource sections
below document those completed phases and their safe rechecks. The live catalog is
already sealed with the reviewed IDs. The earlier pg_cron/pg_net proposal was
fully rolled back because of managed-platform ownership; use the separate
[Cloud Scheduler OIDC setup](google-play-cloud-scheduler-20261211.md) for maintenance.

The Play app is `com.playviralquiz.mobile`. Its three real products are ACTIVE
for internal license testing, while production remains unpublished and native
production and license-test purchase gates remain closed. Maintenance gates are
enabled and two automatic scan cycles have passed. Play topic registration and the
authenticated listener test were completed after the Cloud transport setup.

Phases 1–4 create or inspect non-secret resources. The separate owner-run private
preparation in phase 5 can create one API credential and two stable application
secrets; it does not print or upload their values. None of these scripts grants a
membership, enables purchases, configures the Play topic or sends a test message.
If Google requires a billing-account
association or rejects an action, stop at that step and review the exact request.
Do not substitute a different existing project without reviewing its resources.

## 1. Open Cloud Shell in the confirmed project

Open Cloud Shell from the owner's `ViralQuiz` dashboard. The batch below checks
the actual project number before changing that project. It enables the API
services and creates three dedicated service accounts when absent. Repeating it
lists and inspects the existing accounts instead of inventing a new project.

## 2. Prepare the APIs and three separate identities

Every command names the confirmed project explicitly. The IAM API supports
service-account administration; the other APIs support receipt verification and
purchase notifications. The scheduler identity can be prepared without creating
a paid Scheduler job. No service-account key is created or printed.

```bash
(
set -euo pipefail
VQ_PROJECT_ID='viralquiz-517414'
VQ_PROJECT_NUMBER="$(gcloud projects describe "$VQ_PROJECT_ID" --format='value(projectNumber)')"
test "$VQ_PROJECT_NUMBER" = '638354274936'

gcloud services enable androidpublisher.googleapis.com pubsub.googleapis.com iam.googleapis.com \
  --project="$VQ_PROJECT_ID"

for VQ_SA_NAME in viralquiz-play-api viralquiz-rtdn-push viralquiz-reconcile; do
  VQ_SA_EMAIL="${VQ_SA_NAME}@${VQ_PROJECT_ID}.iam.gserviceaccount.com"
  VQ_SA_FOUND="$(gcloud iam service-accounts list --project="$VQ_PROJECT_ID" \
    --filter="email=$VQ_SA_EMAIL" --format='value(email)')"
  if [ -z "$VQ_SA_FOUND" ]; then
    gcloud iam service-accounts create "$VQ_SA_NAME" \
      --display-name="ViralQuiz ${VQ_SA_NAME}" --project="$VQ_PROJECT_ID" \
      --format='yaml(email,uniqueId,disabled)'
  else
    test "$VQ_SA_FOUND" = "$VQ_SA_EMAIL"
    gcloud iam service-accounts describe "$VQ_SA_EMAIL" \
      --project="$VQ_PROJECT_ID" --format='yaml(email,uniqueId,disabled)'
  fi
done

gcloud services list --enabled --project="$VQ_PROJECT_ID" \
  --filter='config.name=androidpublisher.googleapis.com OR config.name=pubsub.googleapis.com OR config.name=iam.googleapis.com' \
  --format='value(config.name)'
)
```

These identity checks record a completed phase. When rechecking, return only
the displayed account metadata. The API account already has the app-scoped Play
permissions recorded above. The
push and scheduler accounts are separate OIDC identities and require no Play
order-management permission or downloaded key. Their immutable numeric `uniqueId`
values become the expected JWT subjects. A disabled existing identity needs review. New-account metadata is returned by
the create operation itself; an immediate separate read can be affected by IAM
propagation. If an earlier batch stopped at that read, inspect the already-created
accounts and rerun this idempotent batch after propagation.

For the following phases, set these variables in the same Cloud Shell:

```bash
VQ_PROJECT_ID='viralquiz-517414'
VQ_PROJECT_NUMBER='638354274936'
VQ_API_SA="viralquiz-play-api@${VQ_PROJECT_ID}.iam.gserviceaccount.com"
VQ_PUSH_SA="viralquiz-rtdn-push@${VQ_PROJECT_ID}.iam.gserviceaccount.com"
VQ_RTDN_URL='https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/google-play-billing/rtdn'
export VQ_PROJECT_ID VQ_PROJECT_NUMBER VQ_API_SA VQ_PUSH_SA VQ_RTDN_URL
```

## 3. Completed topic and authenticated push subscription

The reviewed executable is [google_play_rtdn_setup.py](../tools/google_play_rtdn_setup.py).
The owner executed it with authenticated `gcloud` in the confirmed project, and
the screenshot receipt reports `RTDN_TRANSPORT_READY`. If a recheck is needed,
reuse the pinned script and confirmed project; do not create parallel resources.
Use the immutable Git commit and SHA-256 supplied with the command when downloading it.

The script checks the confirmed project number and push-account `uniqueId`
before changing resources. It creates the topic and wrapped authenticated push
subscription only when absent. Existing subscription configuration must match
before reuse: exact topic, endpoint, audience, push identity, seven-day retention,
never-expire policy and wrapped payload; detached, dead-letter, filtered,
transformed or non-active configurations are rejected. Failed list/read calls
stop the script rather than being interpreted as absent resources.

The added publisher binding grants Google's Play-notifications principal access
to the exact topic. The added TokenCreator binding grants the Pub/Sub service
agent access on the single push identity. Other Google-managed IAM grants are
left unchanged. The script reads back both bindings and the subscription before
printing `RTDN_TRANSPORT_READY`.

| Resource | Exact value |
| --- | --- |
| Topic | `projects/viralquiz-517414/topics/viralquiz-play-rtdn` |
| Subscription | `projects/viralquiz-517414/subscriptions/viralquiz-play-rtdn-push` |
| Publisher | `google-play-developer-notifications@system.gserviceaccount.com` |
| Pub/Sub service agent | `service-638354274936@gcp-sa-pubsub.iam.gserviceaccount.com` |
| Push identity | `viralquiz-rtdn-push@viralquiz-517414.iam.gserviceaccount.com` |
| Push subject | `115245012404501665509` |
| Endpoint and OIDC audience | `https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/google-play-billing/rtdn` |

The script did not configure the Play topic or send a message. Those actions were
completed separately after the Supabase import, with the accepted test recorded
in phase 5. The transport receipt alone establishes resource configuration. The
seven-day retention concerns unacknowledged messages; `never` concerns subscription
inactivity expiry.

## 4. Return only non-secret configuration evidence

These commands output resource metadata, not private keys, passwords or access
tokens. The project ID/number, three service-account emails, push/scheduler `uniqueId`, topic
name and subscription configuration are safe to provide for the next setup step.

```bash
gcloud projects describe "$VQ_PROJECT_ID" \
  --format='yaml(projectId,projectNumber,name,lifecycleState)'

gcloud services list --enabled --project="$VQ_PROJECT_ID" \
  --filter='config.name=androidpublisher.googleapis.com OR config.name=pubsub.googleapis.com' \
  --format='value(config.name)'

gcloud iam service-accounts describe "$VQ_API_SA" \
  --project="$VQ_PROJECT_ID" --format='yaml(email,uniqueId,disabled)'

gcloud iam service-accounts describe "$VQ_PUSH_SA" \
  --project="$VQ_PROJECT_ID" --format='yaml(email,uniqueId,disabled)'

gcloud pubsub topics describe viralquiz-play-rtdn \
  --project="$VQ_PROJECT_ID" --format='yaml(name)'

gcloud pubsub subscriptions describe viralquiz-play-rtdn-push \
  --project="$VQ_PROJECT_ID" --format='yaml(name,topic,pushConfig,expirationPolicy,messageRetentionDuration)'

gcloud pubsub topics get-iam-policy viralquiz-play-rtdn \
  --project="$VQ_PROJECT_ID" --format='yaml(bindings)'

gcloud iam service-accounts get-iam-policy "$VQ_PUSH_SA" \
  --project="$VQ_PROJECT_ID" --format='yaml(bindings)'
```

Both the push endpoint and OIDC audience must be exactly:

```text
https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/google-play-billing/rtdn
```

## 5. Completed private preparation, Supabase import and RTDN test

The prepared [google_play_prepare_secrets.py](../tools/google_play_prepare_secrets.py)
was run by the owner, and its 13 configurations were saved in Supabase at
`2026-12-11T15:20:02Z`. The preparation review passed 30 offline checks with mocked
Google responses and unusable credential fixtures, including stable retries,
lost creation responses, missing files, permissions, diagnostic suppression and
the exact dashboard parser round trip. These checks created no real credentials.
The owner-run command, retained for reference, is:

```bash
python3 tools/google_play_prepare_secrets.py
```

The script verifies the project and all three service-account identities. When
no API key exists, it creates at most one key for the Play API account. It also
creates independent stable HMAC and AES values. Existing private files and keys
are validated and reused; a retry must reuse the same script and private
directory. If preparation stops, preserve those files and resolve the reported
condition rather than deleting them or generating replacement keys.

The owner-only output file is
`~/viralquiz-google-play-private/viralquiz-google-play-secrets.txt`. It contains
13 configuration names, including the three sensitive values, the confirmed
RTDN and reconciliation identities, and these five flags:

| Flag | Value on import |
| --- | --- |
| `GOOGLE_PLAY_RTDN_ENABLED` | `true` |
| `GOOGLE_PLAY_BILLING_ENABLED` | `false` |
| `GOOGLE_PLAY_TEST_MODE` | `false` |
| `GOOGLE_PLAY_RECONCILIATION_ENABLED` | `false` |
| `GOOGLE_PLAY_RECONCILIATION_OIDC_ENABLED` | `false` |

This table records the initial import. The later maintenance activation changed
the two reconciliation flags to true. Reimporting the original file resets those
two values to false; current maintenance settings are recorded in phase 6.

The script prints only a `PRIVATE_CONFIG_READY` receipt with metadata, flags and
value digests. It does not upload the file. The owner completed the following
import sequence; retain the same private material for any recovery or retry:

1. Download the private file with `cloudshell download "$HOME/viralquiz-google-play-private/viralquiz-google-play-secrets.txt"`.
   Open it locally as plain text and copy its complete contents directly to the
   Supabase project's **Edge Functions → Secrets** form.
2. Bulk-paste into the **Name** field, **not Value**, so the import parser creates
   the 13 separate entries. Keep the file's quoting and compact JSON unchanged;
   preserve the JSON-escaped `\n` sequences in the private key rather than turning
   them into literal line breaks.
3. Check the entry names and the five flag values above, then save. Verify the
   save confirmation and the resulting names without copying secret values into
   logs, screenshots or chat. Do not send the private file or key values to chat
   or add them to the repository.
4. Return only the non-secret preparation receipt and whether Supabase saved the
   entries. Listener verification, Play topic registration and the test message
   were separate steps, now completed as recorded below. That initial import
   enabled only the RTDN listener. Maintenance was enabled later; payment access
   remains disabled.

### Saved configuration and authenticated notification evidence

The saved-secret inspection was read-only and returned names, timestamps and
digests. All 13 expected `GOOGLE_PLAY_` names are present. The digests of the five
identity/metadata values and five flags match their intended values. The three
private entries are `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`,
`GOOGLE_PLAY_ACCOUNT_BINDING_SECRET` and `GOOGLE_PLAY_TOKEN_KEYRING_JSON`; only
their stored digests were inspected. No private value was retrieved or recorded.

After import, an anonymous request to the RTDN endpoint returned HTTP 401 with
`invalid_push_identity`. Play Console then saved and enabled
`projects/viralquiz-517414/topics/viralquiz-play-rtdn`, with all subscription,
voided-purchase and one-time-product notifications selected. The Play test action
produced the following database evidence:

| Evidence | Observed value |
| --- | --- |
| Message ID | `23767981681135721` |
| Notification kind / status | `test` / `done` |
| Provider event time | `2026-12-11T15:23:33.319Z` |
| Received and finished time | `2026-12-11T15:23:36.156154Z` |
| Attempts | `0` |
| Encrypted envelope | Ciphertext present; key ID `play-v1` |

This demonstrates authenticated ingestion and durable encrypted persistence of a
Google Play test notification. A test notification does not verify Android
Publisher OAuth, a real purchase receipt, payment acknowledgment, membership
access or scheduled reconciliation.

The database read after the RTDN test found zero purchases and zero approved test
accounts. At that point, `enabled`, `test_enabled`, `worker_enabled` and
`reconciliation_ready` were `false`. The reviewed catalog seal was
`e598c4b71c3b2cfeacb0f50e30d3a69f23cdcc96d1521cba4ccf5dce51dc073e`.
The later worker activation and accepted scheduled recurrence are recorded below.

## 6. Remaining connection and acceptance steps

Private preparation, the Supabase import, Play topic registration, authenticated
test notification and the separate read-only Publisher API check are complete.
Maintenance gates are enabled, Scheduler resume is confirmed and two automatic
cycles show advancing cursor/completion with healthy maintenance. License-test
payment acceptance still needs its own completion evidence.

| Step | Concrete result to review |
| --- | --- |
| Play Users and permissions | Completed after explicit owner approval for `viralquiz-play-api@viralquiz-517414.iam.gserviceaccount.com`, restricted to `com.playviralquiz.mobile`. The Console shows Active; only app/quality read, financial read and order/subscription management are selected. |
| Server credential and private values | Saved at `2026-12-11T15:20:02Z`; all three private entries have stored digests without value disclosure. A separate owner-run OAuth check read all three reviewed ACTIVE product options and the voided-purchase list; actual purchase receipt verification remains pending. |
| Supabase RTDN metadata | Saved; the confirmed push email, subject `115245012404501665509` and `projects/viralquiz-517414/subscriptions/viralquiz-play-rtdn-push` have matching digests. Authenticated test ingestion succeeded. |
| Maintenance identity | The owner resolved the disabled Resource Manager API and obtained `SCHEDULER_PREPARED_PAUSED` at 00:06:47 on 12 December 2026 (Australia/Perth). The exact fixed job and all pinned fields matched. Resume succeeded at 00:13:13; two verified automatic cycles establish recurrence. |
| Listener and maintenance activation | The RTDN test passed. Worker and both reconciliation environment flags are true; the other 11 configuration digests are unchanged. Healthy scans were read back at `2026-12-11T16:14:43.897393Z` and `2026-12-11T16:15:47.089145Z`; the latest cursor is `2026-12-11T16:14:35.283144Z` and completion `2026-12-11T16:15:05.793786Z`. No blocked scan, active scan/page/lease, error or backlog; page count zero. Orders/purchases/fences/history/test approvals remain zero. Production/test gates, release evidence and device/billing/reconciliation approval flags remain false, catalog unchanged. |
| Play RTDN | Enabled with `projects/viralquiz-517414/topics/viralquiz-play-rtdn` and all subscription, voided-purchase and one-time-product notifications. Test message `23767981681135721` is `done` with encrypted persistence. |
| Internal payment acceptance | Approve a separate expiring license-test account/build, then test actual Google test receipts, restoration, cancellation/refund and pass expiry/repurchase. Complimentary reviewer access must not mask those outcomes. |

The catalog IDs remain `general_premium_monthly_google` / `monthly`,
`general_premium_annual_google` / `annual`, and `general_pass_3d_google` /
`three-day`. The live database seal was verified as
`e598c4b71c3b2cfeacb0f50e30d3a69f23cdcc96d1521cba4ccf5dce51dc073e`;
its review timestamp is `2026-12-11T13:55:12.424444Z`. Do not reinitialize it.
Its hash uses PostgreSQL's `catalog::text` representation, not JavaScript compact
JSON. Production and license-test switches remain false; only maintenance worker
and reconciliation gates have been enabled. Purchases and approved test accounts
remain zero at the activation readback.

Current primary references:
[Play API setup](https://developers.google.com/android-publisher/getting_started),
[Play RTDN setup](https://developer.android.com/google/play/billing/getting-ready),
[authenticated push](https://docs.cloud.google.com/pubsub/docs/authenticate-push-subscriptions),
[service identity command](https://docs.cloud.google.com/sdk/gcloud/reference/beta/services/identity/create),
[push subscription command](https://docs.cloud.google.com/sdk/gcloud/reference/pubsub/subscriptions/create),
[service-account key files](https://docs.cloud.google.com/iam/docs/keys-create-delete),
[Cloud Shell downloads](https://docs.cloud.google.com/shell/docs/uploading-and-downloading-files),
and [Supabase function secrets](https://supabase.com/docs/guides/functions/secrets).
