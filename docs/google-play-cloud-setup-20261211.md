# ViralQuiz Google Play Cloud setup — prepared, not executed

**Latest continuation:** the project-creation page again returned HTTP 403 on
11 December 2026. No Cloud resources were created. The live catalog is already
sealed with the reviewed IDs. The earlier pg_cron/pg_net installation proposal
is blocked by managed-platform ownership and was fully rolled back; use the
separate [Cloud Scheduler OIDC setup](google-play-cloud-scheduler-20261211.md)
for maintenance. That optional implementation does not create a Cloud job or
open payment gates by itself.

The user confirmed on 11 December 2026 that there is no existing Google Cloud
project and requested preparation of a dedicated ViralQuiz project. The Cloud
project-creation page returned HTTP 403 / Site Unavailable in the agent browser.
No project, API, service account, key, topic, subscription or Cloud IAM binding
was created through that attempt. The following staged Cloud Shell commands are
for the account owner to review and run; they are not a completion record.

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

## 1. Create the dedicated project

Open Cloud Shell while signed into the company account that should own the
project. Run the phases in the same shell. Choose a globally unique project ID
with 6–30 lowercase letters, digits or hyphens, starting with a letter and ending
with a letter or digit. This prompt deliberately does not invent an existing
project ID.

```bash
set -euo pipefail
read -r -p 'New ViralQuiz Google Cloud project ID: ' VQ_PROJECT_ID
if [[ ! "$VQ_PROJECT_ID" =~ ^[a-z][a-z0-9-]{4,28}[a-z0-9]$ ]]; then
  printf 'Invalid project ID; stop and choose a valid ID.\n' >&2
  exit 1
fi
export VQ_PROJECT_ID
gcloud projects create "$VQ_PROJECT_ID" --name='ViralQuiz Play'
gcloud projects describe "$VQ_PROJECT_ID" --format='yaml(projectId,projectNumber,name,lifecycleState)'
```

An ID-already-used error is not permission to continue against that project.
Select another ID and repeat this phase. Organization policies may require the
owner to choose a permitted parent in the Console; do not bypass those policies.

## 2. Enable the two APIs and create two separate identities

Every command names the new project explicitly. No account-wide or project
Editor/Owner role is granted to these service accounts.

```bash
gcloud services enable androidpublisher.googleapis.com pubsub.googleapis.com \
  --project="$VQ_PROJECT_ID"

gcloud iam service-accounts create viralquiz-play-api \
  --display-name='ViralQuiz Play receipt verification' \
  --project="$VQ_PROJECT_ID"

gcloud iam service-accounts create viralquiz-rtdn-push \
  --display-name='ViralQuiz authenticated RTDN push' \
  --project="$VQ_PROJECT_ID"

VQ_API_SA="viralquiz-play-api@${VQ_PROJECT_ID}.iam.gserviceaccount.com"
VQ_PUSH_SA="viralquiz-rtdn-push@${VQ_PROJECT_ID}.iam.gserviceaccount.com"
VQ_PROJECT_NUMBER="$(gcloud projects describe "$VQ_PROJECT_ID" --format='value(projectNumber)')"
VQ_RTDN_URL='https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/google-play-billing/rtdn'
export VQ_API_SA VQ_PUSH_SA VQ_PROJECT_NUMBER VQ_RTDN_URL
```

The API account will later receive app-scoped Play permissions. The push account
is an OIDC identity and needs no Play order-management permission or downloaded
key. Its immutable numeric `uniqueId` is the expected JWT subject.

## 3. Create the topic and authenticated push subscription

Only the Google Play notifications principal can publish under this new binding.
The Pub/Sub service agent receives token-creation permission on the **single
push identity**, rather than on all service accounts in the project. The owner
creating the subscription must be allowed to act as that identity; resolve any
`iam.serviceAccounts.actAs` error through normal project permissions.

```bash
gcloud pubsub topics create viralquiz-play-rtdn --project="$VQ_PROJECT_ID"

gcloud pubsub topics add-iam-policy-binding viralquiz-play-rtdn \
  --member='serviceAccount:google-play-developer-notifications@system.gserviceaccount.com' \
  --role='roles/pubsub.publisher' \
  --project="$VQ_PROJECT_ID"

gcloud beta services identity create \
  --service=pubsub.googleapis.com \
  --project="$VQ_PROJECT_ID"

gcloud iam service-accounts add-iam-policy-binding "$VQ_PUSH_SA" \
  --member="serviceAccount:service-${VQ_PROJECT_NUMBER}@gcp-sa-pubsub.iam.gserviceaccount.com" \
  --role='roles/iam.serviceAccountTokenCreator' \
  --project="$VQ_PROJECT_ID"

gcloud pubsub subscriptions create viralquiz-play-rtdn-push \
  --topic="projects/${VQ_PROJECT_ID}/topics/viralquiz-play-rtdn" \
  --push-endpoint="$VQ_RTDN_URL" \
  --push-auth-service-account="$VQ_PUSH_SA" \
  --push-auth-token-audience="$VQ_RTDN_URL" \
  --expiration-period=never \
  --project="$VQ_PROJECT_ID"
```

The command retains the default wrapped JSON payload; do not add
`--push-no-wrapper`. Unacknowledged-message retention remains the default seven
days. `never` applies to subscription inactivity expiry, not indefinite message
retention. Play remains disconnected until its RTDN topic is explicitly saved.
An early push would receive an unavailable response while the Edge listener is
unconfigured; do not publish test messages at this stage.

## 4. Return only non-secret configuration evidence

These commands output resource metadata, not private keys, passwords or access
tokens. The project ID/number, two service-account emails, push `uniqueId`, topic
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
| Play Users and permissions | Invite the actual `viralquiz-play-api@PROJECT.iam.gserviceaccount.com` identity and restrict access to `com.playviralquiz.mobile`. Grant the financial/order read and order/subscription management permissions needed for the Billing APIs; do not grant production release or administrator access. |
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
