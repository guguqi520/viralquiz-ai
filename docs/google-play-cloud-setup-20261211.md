# ViralQuiz Google Play Cloud setup — project created, connection pending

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

RTDN resources, the API credential, server secrets and Scheduler remain pending.

The agent browser returned HTTP 403 at the project-creation page, so the owner
will run the prepared Cloud Shell connection commands below. The live catalog is
already sealed with the reviewed IDs. The earlier pg_cron/pg_net proposal was
fully rolled back because of managed-platform ownership; use the separate
[Cloud Scheduler OIDC setup](google-play-cloud-scheduler-20261211.md) for maintenance.

The Play app is `com.playviralquiz.mobile`. Its three real products are ACTIVE
for internal license testing, while production remains unpublished and native
purchase/reconciliation gates remain closed. Play RTDN is still OFF with no
topic configured. The Supabase project's Custom secrets listing and a
`GOOGLE_PLAY_` search were checked without viewing values: no such custom secret
is currently present. Those settings remain to be supplied after Cloud setup.

These commands do not link a billing account, create/output a private key,
authorize a service account in Play, grant a user membership, turn on a Supabase
release gate or send a test notification. If Google requires a billing-account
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

Return the displayed account metadata before continuing with the notification
resources. The API account will later receive app-scoped Play permissions. The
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

## 3. Create the topic and authenticated push subscription

The reviewed executable is [google_play_rtdn_setup.py](../tools/google_play_rtdn_setup.py).
Run it with the already authenticated `gcloud` in the owner's Cloud Shell. Use the
immutable Git commit and SHA-256 supplied with the command when downloading it.
It has not yet been executed in the real project.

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
| Endpoint and OIDC audience | `https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/google-play-billing/rtdn` |

The Play topic stays unconfigured and no message is sent by the script. The Edge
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

## 5. Review the remaining account and secret setup

After reviewing the actual resource evidence, an operator can finish these
specific steps. The commands above do not perform them.

| Step | Concrete result to review |
| --- | --- |
| Play Users and permissions | Completed after explicit owner approval for `viralquiz-play-api@viralquiz-517414.iam.gserviceaccount.com`, restricted to `com.playviralquiz.mobile`. The Console shows Active; only app/quality read, financial read and order/subscription management are selected. |
| Server credential provisioning | Arrange a secure credential handoff for the already-reviewed API identity. The current Edge implementation accepts its service-account JSON. This runbook contains no key-creation command and never prints a private key. Do not paste a key into chat, the repository or CI output. |
| Supabase private values | Store `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`, a stable independent 32-byte HMAC value as `GOOGLE_PLAY_ACCOUNT_BINDING_SECRET`, and a different AES-256 keyring as `GOOGLE_PLAY_TOKEN_KEYRING_JSON` through the secure dashboard. No real values are supplied here. |
| Supabase RTDN metadata | Set `GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL` to the actual push email; `GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_SUBJECT` to its `uniqueId`; and `GOOGLE_PLAY_RTDN_SUBSCRIPTION` to `projects/PROJECT/subscriptions/viralquiz-play-rtdn-push`. |
| Maintenance identity | Follow the Cloud Scheduler OIDC runbook with a third, dedicated service account. Do not install the old pg_net candidate or place a Supabase server key in a scheduler request. |
| Reviewed listener/maintenance activation | Set only the RTDN/reconciliation switches when their identities and worker/catalog configuration are ready. Keep `GOOGLE_PLAY_BILLING_ENABLED=false`, production DB `enabled=false`, and tester approval gates closed until the controlled test is ready. |
| Play RTDN | Save `projects/PROJECT/topics/viralquiz-play-rtdn`, select subscription **and one-time** notifications, and verify a test message through the authenticated durable inbox. |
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
and [push subscription command](https://docs.cloud.google.com/sdk/gcloud/reference/pubsub/subscriptions/create).
