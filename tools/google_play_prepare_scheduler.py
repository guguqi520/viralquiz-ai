#!/usr/bin/env python3
"""Owner-run Cloud Scheduler preparation. Default is read-only; never dispatches.

Run with --prepare-paused only after reviewing the small job charge/free tier.
Preparation accepts only final state PAUSED. No billing link, IAM grant, service
account/key creation, Supabase call, jobs run, or jobs resume is implemented.
"""
import argparse
import base64
import datetime as dt
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request

PROJECT = "viralquiz-517414"
PROJECT_NUMBER = "638354274936"
REGION = "australia-southeast1"
JOB = "viralquiz-play-reconcile"
NAME = f"projects/{PROJECT}/locations/{REGION}/jobs/{JOB}"
EMAIL = f"viralquiz-reconcile@{PROJECT}.iam.gserviceaccount.com"
SUBJECT = "101589922537196803165"
AGENT = f"service-{PROJECT_NUMBER}@gcp-sa-cloudscheduler.iam.gserviceaccount.com"
URL = "https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/google-play-billing/reconcile"
BODY = '{"action":"run"}'
FINAL_SCHEDULE = "* * * * *"
BOOTSTRAP_PREFIX = "ViralQuiz paused preparation; bootstrap UTC="
PERMISSIONS = (["cloudscheduler.jobs." + x for x in ("create", "get", "list", "pause", "update")]
               + ["serviceusage.services.use"])
RECOVERY = (f"gcloud scheduler jobs pause {JOB} --project={PROJECT} "
            f"--location={REGION}")
PERMISSION_STAGES = {"PROJECT_PERMISSIONS", "SCHEDULER_ACCOUNT_ACT_AS"}
ERROR_REASONS = {"SERVICE_DISABLED", "BILLING_DISABLED", "USER_PROJECT_DENIED",
    "CONSUMER_INVALID", "IAM_PERMISSION_DENIED", "ACCESS_TOKEN_EXPIRED",
    "ACCESS_TOKEN_SCOPE_INSUFFICIENT", "CREDENTIALS_MISSING"}
ERROR_SERVICES = {"cloudresourcemanager.googleapis.com", "iam.googleapis.com",
    "cloudscheduler.googleapis.com", "serviceusage.googleapis.com"}


class Stop(Exception):
    pass


def require(condition, message):
    if not condition:
        raise Stop(message)


def gcloud(args, *, parse=True):
    # Capture both streams: never echo credential, HTTP, or arbitrary job output.
    env = dict(os.environ, CLOUDSDK_CORE_LOG_HTTP="false",
               CLOUDSDK_CORE_VERBOSITY="error", CLOUDSDK_CORE_DISABLE_PROMPTS="1")
    try:
        result = subprocess.run(
            ["gcloud", *args, f"--project={PROJECT}", "--quiet", "--verbosity=error",
             *( ["--format=json"] if parse else [] )],
            env=env, capture_output=True, text=True, timeout=55, check=False)
    except (OSError, subprocess.TimeoutExpired):
        raise Stop("GCLOUD_UNAVAILABLE_OR_TIMEOUT; inspect the named operation locally and retry.") from None
    require(result.returncode == 0, "GCLOUD_OPERATION_DENIED_OR_FAILED: " + " ".join(args[:3]))
    require(len(result.stdout) <= 2_000_000, "UNEXPECTEDLY_LARGE_GCLOUD_RESPONSE")
    if not parse:
        return result.stdout.strip()
    try:
        return json.loads(result.stdout) if result.stdout.strip() else None
    except ValueError:
        raise Stop("INVALID_GCLOUD_JSON_RESPONSE") from None


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def permission_http_failure(stage, error):
    # Only fixed enum/service allowlists may leave this parser. Never echo the
    # provider's message, metadata.consumer, URLs, headers, or exception string.
    diagnostic = {"stage": stage, "http_status": error.code,
                  "reason": "UNKNOWN", "service": "UNKNOWN"}
    try:
        raw = error.read(16385)
        if len(raw) > 16384:
            return diagnostic
        value = json.loads(raw)
        details = value.get("error", {}).get("details", [])
        if not isinstance(details, list):
            return diagnostic
        for detail in details:
            if (not isinstance(detail, dict)
                or detail.get("@type") != "type.googleapis.com/google.rpc.ErrorInfo"
                or detail.get("domain") not in ({"googleapis.com"} | ERROR_SERVICES)):
                continue
            reason, metadata = detail.get("reason"), detail.get("metadata", {})
            if isinstance(reason, str) and reason in ERROR_REASONS:
                diagnostic["reason"] = reason
            if isinstance(metadata, dict):
                service = metadata.get("service")
                if isinstance(service, str) and service in ERROR_SERVICES:
                    diagnostic["service"] = service
            break
    except (OSError, ValueError, TypeError, AttributeError):
        pass
    return diagnostic


def permission_read(stage, url, permissions, token):
    require(stage in PERMISSION_STAGES, "INVALID_PERMISSION_CHECK_STAGE")
    request = urllib.request.Request(url, method="POST",
        headers={"Authorization": "Bearer " + token, "Content-Type": "application/json",
                 "X-Goog-User-Project": PROJECT},
        data=json.dumps({"permissions": permissions}).encode())
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
        with opener.open(request, timeout=30) as response:
            raw = response.read(65537)
            require(len(raw) <= 65536, "INVALID_IAM_RESPONSE")
            value = json.loads(raw)
    except urllib.error.HTTPError as error:
        diagnostic = permission_http_failure(stage, error)
        raise Stop("IAM_PERMISSION_CHECK_FAILED: " + json.dumps(diagnostic, sort_keys=True)) from None
    except (OSError, urllib.error.URLError, ValueError):
        raise Stop("IAM_PERMISSION_CHECK_FAILED: " + json.dumps({"stage": stage,
            "http_status": None, "reason": "NETWORK_OR_INVALID_JSON", "service": "UNKNOWN"})) from None
    require(isinstance(value, dict) and isinstance(value.get("permissions", []), list)
            and all(isinstance(p, str) for p in value.get("permissions", [])), "INVALID_IAM_RESPONSE: " + stage)
    missing = sorted(set(permissions) - set(value.get("permissions", [])))
    require(not missing, "REQUIRED_PREPARATION_PERMISSIONS_MISSING: "
            + json.dumps({"stage": stage, "missing": missing}, sort_keys=True))


def check_permissions():
    # Token exists only in captured process output and memory, never in argv/files/output.
    token = gcloud(["auth", "print-access-token"], parse=False)
    require(bool(re.fullmatch(r"[A-Za-z0-9._~+/-]{10,8192}", token)), "INVALID_OWNER_TOKEN")
    permission_read("PROJECT_PERMISSIONS", f"https://cloudresourcemanager.googleapis.com/v1/projects/{PROJECT}:testIamPermissions",
                    PERMISSIONS, token)
    permission_read("SCHEDULER_ACCOUNT_ACT_AS", f"https://iam.googleapis.com/v1/projects/{PROJECT}/serviceAccounts/{EMAIL}:testIamPermissions",
                    ["iam.serviceAccounts.actAs"], token)


def service_enabled():
    services = gcloud(["services", "list", "--enabled"])
    require(isinstance(services, list), "INVALID_SERVICE_LIST")
    return any(x.get("config", {}).get("name") == "cloudscheduler.googleapis.com"
               for x in services if isinstance(x, dict))


def read_job():
    jobs = gcloud(["scheduler", "jobs", "list", f"--location={REGION}"])
    require(isinstance(jobs, list), "INVALID_JOB_LIST")
    matches = [x for x in jobs if isinstance(x, dict) and x.get("name", "").rsplit("/", 1)[-1] == JOB]
    require(len(matches) <= 1, "AMBIGUOUS_JOB_IDENTITY")
    return matches[0] if matches else None


def exact_target(job):
    require(isinstance(job, dict) and job.get("name") == NAME, "UNEXPECTED_JOB_IDENTITY")
    target = job.get("httpTarget", {})
    require(isinstance(target, dict) and not job.get("pubsubTarget") and not job.get("appEngineHttpTarget"), "UNEXPECTED_TARGET_TYPE")
    require(target.get("uri") == URL and target.get("httpMethod") == "POST", "UNEXPECTED_TARGET_URL_OR_METHOD")
    require(target.get("oidcToken") == {"serviceAccountEmail": EMAIL, "audience": URL}
            and not target.get("oauthToken"), "UNEXPECTED_TARGET_IDENTITY")
    headers = target.get("headers", {})
    require(isinstance(headers, dict) and all(isinstance(k, str) for k in headers), "INVALID_TARGET_HEADERS")
    lower = {k.lower(): v for k, v in headers.items()}
    # HTTP-target docs specify this exact User-Agent (AppEngine uses another).
    # Computed Host/Content-Length may be serialized; accept only derived values.
    require(len(lower) == len(headers) and set(lower) <= {"content-type", "user-agent", "host", "content-length"}
            and lower.get("content-type") == "application/json"
            and lower.get("user-agent", "Google-Cloud-Scheduler") == "Google-Cloud-Scheduler"
            and lower.get("host", "trfnodkchvztuomvvtkm.supabase.co") == "trfnodkchvztuomvvtkm.supabase.co"
            and lower.get("content-length", str(len(BODY.encode()))) == str(len(BODY.encode())), "UNEXPECTED_TARGET_HEADERS")
    try:
        body = base64.b64decode(target.get("body", ""), validate=True)
    except (ValueError, TypeError):
        raise Stop("INVALID_TARGET_BODY") from None
    require(body == BODY.encode(), "UNEXPECTED_TARGET_BODY")
    retry = job.get("retryConfig", {})
    require(isinstance(retry, dict) and retry.get("retryCount", 0) == 0
            and retry.get("maxRetryDuration", "0s") == "0s", "UNEXPECTED_RETRY_POLICY")
    require(job.get("timeZone") == "Etc/UTC" and job.get("attemptDeadline") == "120s", "UNEXPECTED_TIME_POLICY")


def bootstrap(job):
    description = job.get("description", "")
    if not isinstance(description, str) or not description.startswith(BOOTSTRAP_PREFIX):
        return False
    try:
        instant = dt.datetime.strptime(description[len(BOOTSTRAP_PREFIX):], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=dt.timezone.utc)
    except ValueError:
        return False
    schedule = f"{instant.minute} {instant.hour} {instant.day} {instant.month} *"
    return (job.get("schedule") == schedule and not job.get("lastAttemptTime")
            and instant > dt.datetime.now(dt.timezone.utc) + dt.timedelta(days=1))


def ensure_paused(job):
    exact_target(job)
    if job.get("state") == "ENABLED":
        require(bootstrap(job), "EXISTING_ENABLED_JOB_REQUIRES_REVIEW; no change performed.")
        gcloud(["scheduler", "jobs", "pause", JOB, f"--location={REGION}"])
        job = read_job()
        exact_target(job)
    require(job.get("state") == "PAUSED", "PAUSE_NOT_CONFIRMED; retry: " + RECOVERY)
    return job


def receipt(job, status):
    print(json.dumps({"status": status, "project": PROJECT, "projectNumber": PROJECT_NUMBER,
        "name": NAME, "region": REGION, "state": job.get("state") if job else "ABSENT",
        "schedule": job.get("schedule") if job else None, "email": EMAIL, "subject": SUBJECT,
        "endpoint": URL, "audience": URL, "billingLinkedByScript": False,
        "dispatchPerformedByScript": False, "paymentGatesChangedByScript": False}, indent=2))


def main(prepare=False, diagnose=False, attempt=None):
    attempt = {} if attempt is None else attempt
    attempt["creation_attempted"] = False
    project = gcloud(["projects", "describe", PROJECT])
    require(isinstance(project, dict) and project.get("projectId") == PROJECT
            and str(project.get("projectNumber")) == PROJECT_NUMBER
            and project.get("lifecycleState") == "ACTIVE", "PROJECT_IDENTITY_MISMATCH")
    billing = gcloud(["billing", "projects", "describe", PROJECT])
    require(isinstance(billing, dict) and billing.get("billingEnabled") is True
            and isinstance(billing.get("billingAccountName"), str)
            and re.fullmatch(r"billingAccounts/[A-Za-z0-9-]{6,64}", billing["billingAccountName"]),
            "BILLING_NOT_ENABLED; no billing account was linked and no job was created.")
    identity = gcloud(["iam", "service-accounts", "describe", EMAIL])
    require(isinstance(identity, dict) and identity.get("email") == EMAIL
            and str(identity.get("uniqueId")) == SUBJECT and identity.get("disabled", False) is False,
            "SCHEDULER_IDENTITY_MISMATCH; existing account was not replaced.")
    if diagnose:
        check_permissions()
        print(json.dumps({"status": "SCHEDULER_PERMISSIONS_CONFIRMED_READ_ONLY", "project": PROJECT,
            "projectNumber": PROJECT_NUMBER, "email": EMAIL, "subject": SUBJECT,
            "jobCreationAttempted": False, "resourceMutationPerformed": False}, indent=2))
        return
    enabled = service_enabled()
    if not enabled and not prepare:
        receipt(None, "SCHEDULER_API_NOT_ENABLED_READ_ONLY")
        return
    if not enabled:
        gcloud(["services", "enable", "cloudscheduler.googleapis.com"])
        require(service_enabled(), "SCHEDULER_API_ENABLEMENT_NOT_CONFIRMED; retry later.")
    job = read_job()
    if job is not None:
        exact_target(job)
    if not prepare:
        receipt(job, "SCHEDULER_INSPECTED_READ_ONLY")
        return
    check_permissions()
    policy = gcloud(["projects", "get-iam-policy", PROJECT])
    require(isinstance(policy, dict) and any(
        isinstance(b, dict) and b.get("role") == "roles/cloudscheduler.serviceAgent"
        and not b.get("condition") and "serviceAccount:" + AGENT in b.get("members", [])
        for b in policy.get("bindings", [])),
        "SCHEDULER_SERVICE_AGENT_GRANT_NOT_CONFIRMED; no IAM grant was added.")
    if job is None:
        instant = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(days=30)).replace(second=0, microsecond=0)
        schedule = f"{instant.minute} {instant.hour} {instant.day} {instant.month} *"
        description = BOOTSTRAP_PREFIX + instant.strftime("%Y-%m-%dT%H:%M:%SZ")
        attempt["creation_attempted"] = True
        try:
            gcloud(["scheduler", "jobs", "create", "http", JOB, f"--location={REGION}",
                "--schedule=" + schedule, "--time-zone=Etc/UTC", "--uri=" + URL,
                "--http-method=POST", "--headers=Content-Type=application/json",
                "--message-body=" + BODY, "--oidc-service-account-email=" + EMAIL,
                "--oidc-token-audience=" + URL, "--attempt-deadline=120s",
                "--max-retry-attempts=0", "--max-retry-duration=0s", "--description=" + description])
        except Stop:
            # Recover an uncertain creation result without creating a second job.
            job = read_job()
            require(job is not None, "CREATE_NOT_CONFIRMED; inspect the exact job before retrying.")
        else:
            job = read_job()
    job = ensure_paused(job)
    require(job.get("schedule") == FINAL_SCHEDULE or bootstrap(job), "UNEXPECTED_EXISTING_SCHEDULE; paused job unchanged.")
    if job.get("schedule") != FINAL_SCHEDULE:
        # Google documents that updating a paused job preserves its paused state.
        gcloud(["scheduler", "jobs", "update", "http", JOB, f"--location={REGION}",
                "--schedule=" + FINAL_SCHEDULE, "--time-zone=Etc/UTC"])
        job = read_job()
        exact_target(job)
    require(job.get("state") == "PAUSED" and job.get("schedule") == FINAL_SCHEDULE,
            "FINAL_PAUSED_STATE_NOT_CONFIRMED; inspect immediately: " + RECOVERY)
    receipt(job, "SCHEDULER_PREPARED_PAUSED")


def cli(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--prepare-paused", action="store_true",
        help="Enable Scheduler API if absent, then prepare the exact PAUSED job; paused jobs count toward pricing.")
    mode.add_argument("--diagnose-permissions", action="store_true",
        help="Read-only permission checks with sanitized HTTP/ErrorInfo diagnostics; enables no API and creates no job.")
    args = parser.parse_args(argv)
    attempt = {"creation_attempted": False}
    try:
        main(args.prepare_paused, args.diagnose_permissions, attempt)
        return 0
    except Stop as error:
        print("PREPARATION_STOPPED: " + str(error), file=sys.stderr)
    except (KeyboardInterrupt, Exception):
        print("PREPARATION_INTERRUPTED; no diagnostic payload is printed.", file=sys.stderr)
    if attempt["creation_attempted"]:
        print("Creation was attempted; inspect the named job if its state is uncertain. Recovery: " + RECOVERY, file=sys.stderr)
    else:
        print("Job creation was not attempted in this run.", file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(cli())
