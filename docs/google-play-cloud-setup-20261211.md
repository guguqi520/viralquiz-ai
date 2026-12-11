# ViralQuiz Google Play Cloud setup — RTDN transport ready, server import pending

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

The API credential, Supabase configuration import, Play topic registration and
test-message acceptance, and Cloud Scheduler remain pending. The latest Supabase
Custom secrets listing/search still contains no `GOOGLE_PLAY_` names; no secret
value was read.

The agent browser returned HTTP 403 at the project-creation page; the owner
completed the Cloud-side phases in their own Cloud Shell. The resource sections
below document those completed phases and their safe rechecks. The live catalog is
already sealed with the reviewed IDs. The earlier pg_cron/pg_net proposal was
fully rolled back because of managed-platform ownership; use the separate
[Cloud Scheduler OIDC setup](google-play-cloud-scheduler-20261211.md) for maintenance.

The Play app is `com.playviralquiz.mobile`. Its three real products are ACTIVE
for internal license testing, while production remains unpublished and native
purchase/reconciliation gates remain closed. Creating the Pub/Sub resources did
not configure the Play Console topic or establish delivery to the Edge listener.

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

The script did not configure the Play topic or send a message. The Edge
listener is not yet configured. Transport readiness is not successful delivery or
payment evidence. The seven-day retention concerns unacknowledged messages;
`never` concerns subscription inactivity expiry.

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

## 5. Pending owner-run private preparation and Supabase import

The prepared [google_play_prepare_secrets.py](../tools/google_play_prepare_secrets.py)
is the next owner-run step. It has not yet been run in the owner's Cloud Shell,
and no import has been completed. Review passed 30 offline checks with mocked
Google responses and unusable credential fixtures, including stable retries,
lost creation responses, missing files, permissions, diagnostic suppression and
the exact dashboard parser round trip. These checks created no real credentials.
Use the supplied pinned copy;
from the reviewed repository root, the command is:

```bash
python3 tools/google_play_prepare_secrets.py
```

The script verifies the project and all three service-account identities. When
no API key exists, it creates at most one key for the Play API account. It also
creates independent stable HMAC and AES values. Existing private files and keys
are validated and reused; a retry must reuse the same script and private
directory. If preparation stops, preserve those files and resolve the reported
condition rather than deleting them or generating replacement keys.

The intended output is the owner-only file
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

The script prints only a `PRIVATE_CONFIG_READY` receipt with metadata, flags and
value digests. It does not upload the file. After a successful preparation:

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
   entries. Then verify the configured listener, register the exact topic in Play
   Console and check a test message as separate steps. Import enables only the
   RTDN listener; it does not activate reconciliation or payment access.

## 6. Remaining connection and acceptance steps

The remaining phases have separate completion evidence. Running the private
preparation script alone does not complete the Supabase import, Play configuration,
Scheduler connection or payment acceptance.

| Step | Concrete result to review |
| --- | --- |
| Play Users and permissions | Completed after explicit owner approval for `viralquiz-play-api@viralquiz-517414.iam.gserviceaccount.com`, restricted to `com.playviralquiz.mobile`. The Console shows Active; only app/quality read, financial read and order/subscription management are selected. |
| Server credential and private values | Pending owner execution/import in phase 5. The prepared script supplies `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`, independent stable `GOOGLE_PLAY_ACCOUNT_BINDING_SECRET` and `GOOGLE_PLAY_TOKEN_KEYRING_JSON`; it creates no key for either OIDC-only identity. |
| Supabase RTDN metadata | Pending import of the confirmed push email, subject `115245012404501665509` and `projects/viralquiz-517414/subscriptions/viralquiz-play-rtdn-push`. Cloud transport resources are already verified. |
| Maintenance identity | Follow the Cloud Scheduler OIDC runbook with a third, dedicated service account. Do not install the old pg_net candidate or place a Supabase server key in a scheduler request. |
| Listener and maintenance activation | Phase 5 enables only the RTDN listener. Reconciliation flags and database worker policy stay OFF until the separate Scheduler configuration and verification are complete. Production and tester purchase gates stay closed. |
| Play RTDN | Save `projects/viralquiz-517414/topics/viralquiz-play-rtdn`, select subscription **and one-time** notifications, and verify a test message through the authenticated durable inbox. No test message has yet been accepted as evidence. |
| Internal payment acceptance | Approve a separate expiring license-test account/build, then test actual Google test receipts, restoration, cancellation/refund and pass expiry/repurchase. Complimentary reviewer access must not mask those outcomes. |

The catalog IDs remain `general_premium_monthly_google` / `monthly`,
`general_premium_annual_google` / `annual`, and `general_pass_3d_google` /
`three-day`. The live database seal was verified as
`e598c4b71c3b2cfeacb0f50e30d3a69f23cdcc96d1521cba4ccf5dce51dc073e`;
its review timestamp is `2026-12-11T13:55:12.424444Z`. Do not reinitialize it.
Its hash uses PostgreSQL's `catalog::text` representation, not JavaScript compact
JSON. All production, license-test and worker switches remain false.

Current primary references:
[Play API setup](https://developers.google.com/android-publisher/getting_started),
[Play RTDN setup](https://developer.android.com/google/play/billing/getting-ready),
[authenticated push](https://docs.cloud.google.com/pubsub/docs/authenticate-push-subscriptions),
[service identity command](https://docs.cloud.google.com/sdk/gcloud/reference/beta/services/identity/create),
[push subscription command](https://docs.cloud.google.com/sdk/gcloud/reference/pubsub/subscriptions/create),
[service-account key files](https://docs.cloud.google.com/iam/docs/keys-create-delete),
[Cloud Shell downloads](https://docs.cloud.google.com/shell/docs/uploading-and-downloading-files),
and [Supabase function secrets](https://supabase.com/docs/guides/functions/secrets).
