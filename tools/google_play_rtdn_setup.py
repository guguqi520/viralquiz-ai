#!/usr/bin/env python3
"""Prepare ViralQuiz's confirmed Google Cloud RTDN transport in Cloud Shell.

Uses the already authenticated gcloud CLI. No keys, billing association, Play
settings, test notification, Scheduler job or Supabase gate are created here.
Existing resources must match before they can be reused; no resource is deleted.
"""

import json
import subprocess
import sys

PROJECT = "viralquiz-517414"
PROJECT_NUMBER = "638354274936"
PUSH_EMAIL = f"viralquiz-rtdn-push@{PROJECT}.iam.gserviceaccount.com"
PUSH_SUBJECT = "115245012404501665509"
ENDPOINT = "https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/google-play-billing/rtdn"
TOPIC = f"projects/{PROJECT}/topics/viralquiz-play-rtdn"
SUBSCRIPTION = f"projects/{PROJECT}/subscriptions/viralquiz-play-rtdn-push"
SERVICE_AGENT = f"service-{PROJECT_NUMBER}@gcp-sa-pubsub.iam.gserviceaccount.com"
PLAY_PUBLISHER = "google-play-developer-notifications@system.gserviceaccount.com"


def gcloud(*args):
    result = subprocess.check_output(
        ["gcloud", *args, f"--project={PROJECT}", "--format=json"], text=True
    )
    return json.loads(result) if result.strip() else None


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def validate_subscription(value):
    require(isinstance(value, dict), "Missing subscription metadata")
    push = value.get("pushConfig", {})
    oidc = push.get("oidcToken", {})
    require(
        value.get("name") == SUBSCRIPTION
        and value.get("topic") == TOPIC
        and push.get("pushEndpoint") == ENDPOINT
        and oidc.get("serviceAccountEmail") == PUSH_EMAIL
        and oidc.get("audience") == ENDPOINT
        and "noWrapper" not in push
        and value.get("expirationPolicy") == {}
        and value.get("messageRetentionDuration") == "604800s"
        and not value.get("filter")
        and not value.get("messageTransforms")
        and not value.get("detached")
        and not value.get("deadLetterPolicy")
        and value.get("state") in (None, "ACTIVE")
        and not value.get("bigqueryConfig")
        and not value.get("cloudStorageConfig"),
        "Existing subscription differs from the reviewed RTDN configuration; stopped without overwriting it",
    )


def main():
    project = gcloud("projects", "describe", PROJECT)
    require(
        project.get("projectId") == PROJECT
        and str(project.get("projectNumber")) == PROJECT_NUMBER
        and project.get("lifecycleState") == "ACTIVE",
        "Project identity or state does not match the confirmed ViralQuiz project",
    )
    identity = gcloud("iam", "service-accounts", "describe", PUSH_EMAIL)
    require(
        identity.get("email") == PUSH_EMAIL
        and str(identity.get("uniqueId")) == PUSH_SUBJECT
        and identity.get("disabled", False) is False,
        "Push service-account identity or enabled state does not match",
    )

    topics = gcloud("pubsub", "topics", "list")
    subscriptions = gcloud("pubsub", "subscriptions", "list")
    require(isinstance(topics, list) and isinstance(subscriptions, list), "Unexpected resource-list response")
    existing = next((item for item in subscriptions if item.get("name") == SUBSCRIPTION), None)
    if existing is not None:
        validate_subscription(gcloud("pubsub", "subscriptions", "describe", SUBSCRIPTION))

    if not any(item.get("name") == TOPIC for item in topics):
        gcloud("pubsub", "topics", "create", "viralquiz-play-rtdn")
    gcloud(
        "pubsub", "topics", "add-iam-policy-binding", "viralquiz-play-rtdn",
        f"--member=serviceAccount:{PLAY_PUBLISHER}", "--role=roles/pubsub.publisher",
    )
    service = gcloud("beta", "services", "identity", "create", "--service=pubsub.googleapis.com")
    require(isinstance(service, dict) and service.get("email") == SERVICE_AGENT, "Unexpected Pub/Sub service agent")
    gcloud(
        "iam", "service-accounts", "add-iam-policy-binding", PUSH_EMAIL,
        f"--member=serviceAccount:{SERVICE_AGENT}", "--role=roles/iam.serviceAccountTokenCreator",
    )
    if existing is None:
        gcloud(
            "pubsub", "subscriptions", "create", "viralquiz-play-rtdn-push",
            f"--topic={TOPIC}", f"--push-endpoint={ENDPOINT}",
            f"--push-auth-service-account={PUSH_EMAIL}", f"--push-auth-token-audience={ENDPOINT}",
            "--expiration-period=never", "--message-retention-duration=7d",
        )

    subscription = gcloud("pubsub", "subscriptions", "describe", SUBSCRIPTION)
    validate_subscription(subscription)
    topic_policy = gcloud("pubsub", "topics", "get-iam-policy", "viralquiz-play-rtdn")
    push_policy = gcloud("iam", "service-accounts", "get-iam-policy", PUSH_EMAIL)
    for policy, role, member in (
        (topic_policy, "roles/pubsub.publisher", f"serviceAccount:{PLAY_PUBLISHER}"),
        (push_policy, "roles/iam.serviceAccountTokenCreator", f"serviceAccount:{SERVICE_AGENT}"),
    ):
        require(any(
            binding.get("role") == role and member in binding.get("members", []) and not binding.get("condition")
            for binding in policy.get("bindings", [])
        ), "Expected notification IAM binding was not verified")

    print(json.dumps({
        "result": "RTDN_TRANSPORT_READY", "projectId": PROJECT,
        "projectNumber": PROJECT_NUMBER, "topic": TOPIC, "subscription": SUBSCRIPTION,
        "pushServiceAccount": PUSH_EMAIL, "pushSubject": PUSH_SUBJECT,
        "pushEndpoint": ENDPOINT, "oidcAudience": ENDPOINT,
        "payload": "wrapped", "messageRetention": "7 days",
        "subscriptionExpiration": "never", "playTopicConfiguredByThisScript": False,
        "testMessageSent": False, "paymentEnabled": False,
    }, indent=2))


if __name__ == "__main__":
    try:
        main()
    except (subprocess.CalledProcessError, ValueError, RuntimeError, AttributeError) as exc:
        print(f"SETUP STOPPED: {exc}", file=sys.stderr)
        sys.exit(1)
