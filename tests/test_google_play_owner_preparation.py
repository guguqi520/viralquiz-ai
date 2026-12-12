"""Safety-focused offline checks. All Cloud/Play responses are synthetic."""
import base64
import contextlib
import copy
import datetime as dt
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import types
import unittest
from unittest.mock import Mock, patch


def module(name, filename):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).resolve().parents[1] / "tools" / filename)
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


s = module("scheduler_candidate", "google_play_prepare_scheduler.py")
p = module("api_candidate", "google_play_check_api.py")


def final_job():
    return {"name": s.NAME, "state": "PAUSED", "schedule": s.FINAL_SCHEDULE,
        "timeZone": "Etc/UTC", "attemptDeadline": "120s",
        "httpTarget": {"uri": s.URL, "httpMethod": "POST",
            "headers": {"Content-Type": "application/json"},
            "oidcToken": {"serviceAccountEmail": s.EMAIL, "audience": s.URL},
            "body": base64.b64encode(s.BODY.encode()).decode()}}


class Cloud:
    def __init__(self, *, job=None, enabled=True, billing=True, subject=s.SUBJECT,
                 agent=True, lose_create=False, deny_pause=False):
        self.job, self.enabled, self.billing = job, enabled, billing
        self.subject, self.agent = subject, agent
        self.lose_create, self.deny_pause = lose_create, deny_pause
        self.calls = []

    @property
    def mutations(self):
        return [c for c in self.calls if c[:2] == ["services", "enable"] or
                (c[:2] == ["scheduler", "jobs"] and c[2] in ("create", "pause", "update"))]

    def call(self, args, **kwargs):
        self.calls.append(args)
        if args[:2] == ["projects", "describe"]:
            return {"projectId": s.PROJECT, "projectNumber": s.PROJECT_NUMBER, "lifecycleState": "ACTIVE"}
        if args[:3] == ["billing", "projects", "describe"]:
            return {"billingEnabled": self.billing, "billingAccountName": "billingAccounts/fixture"}
        if args[:3] == ["iam", "service-accounts", "describe"]:
            return {"email": s.EMAIL, "uniqueId": self.subject}
        if args[:2] == ["services", "list"]:
            return [{"config": {"name": "cloudscheduler.googleapis.com"}}] if self.enabled else []
        if args[:2] == ["services", "enable"]:
            self.enabled = True
            return None
        if args[:2] == ["projects", "get-iam-policy"]:
            return {"bindings": [{"role": "roles/cloudscheduler.serviceAgent",
                "members": ["serviceAccount:" + s.AGENT]}] if self.agent else []}
        if args[:3] == ["scheduler", "jobs", "list"]:
            return [copy.deepcopy(self.job)] if self.job else []
        if args[:3] == ["scheduler", "jobs", "create"]:
            assert self.job is None
            flags = dict(x[2:].split("=", 1) for x in args if x.startswith("--") and "=" in x)
            assert flags["uri"] == flags["oidc-token-audience"] == s.URL
            assert flags["oidc-service-account-email"] == s.EMAIL
            assert flags["message-body"] == s.BODY
            assert flags["max-retry-attempts"] == "0" and flags["max-retry-duration"] == "0s"
            self.job = final_job()
            self.job.update(state="ENABLED", schedule=flags["schedule"], description=flags["description"])
            assert s.bootstrap(self.job)
            if self.lose_create:
                raise s.Stop("SYNTHETIC_LOST_CREATE_RESPONSE")
            return copy.deepcopy(self.job)
        if args[:3] == ["scheduler", "jobs", "pause"]:
            if self.deny_pause:
                raise s.Stop("SYNTHETIC_PAUSE_DENIED")
            self.job["state"] = "PAUSED"
            return copy.deepcopy(self.job)
        if args[:3] == ["scheduler", "jobs", "update"]:
            assert self.job["state"] == "PAUSED", "Minute schedule must never be installed while enabled"
            self.job["schedule"] = s.FINAL_SCHEDULE
            return copy.deepcopy(self.job)
        raise AssertionError("Unexpected synthetic operation: " + str(args[:3]))


class SchedulerSafety(unittest.TestCase):
    def invoke(self, cloud, prepare=True):
        output = io.StringIO()
        with patch.object(s, "gcloud", cloud.call), patch.object(s, "check_permissions"), contextlib.redirect_stdout(output):
            s.main(prepare)
        return json.loads(output.getvalue())

    def test_default_inspection_does_not_enable_api(self):
        cloud = Cloud(enabled=False)
        self.assertEqual(self.invoke(cloud, False)["status"], "SCHEDULER_API_NOT_ENABLED_READ_ONLY")
        self.assertEqual(cloud.mutations, [])

    def test_billing_disabled_stops_before_any_mutation(self):
        cloud = Cloud(billing=False, enabled=False)
        with self.assertRaisesRegex(s.Stop, "BILLING_NOT_ENABLED"):
            self.invoke(cloud)
        self.assertEqual(cloud.mutations, [])

    def test_wrong_subject_stops_without_mutation(self):
        cloud = Cloud(subject="999999999999999999999")
        with self.assertRaisesRegex(s.Stop, "IDENTITY_MISMATCH"):
            self.invoke(cloud)
        self.assertEqual(cloud.mutations, [])

    def test_missing_service_agent_cannot_create_job(self):
        cloud = Cloud(agent=False)
        with self.assertRaisesRegex(s.Stop, "SERVICE_AGENT"):
            self.invoke(cloud)
        self.assertEqual(cloud.mutations, [])

    def test_create_far_future_then_pause_then_minute_update(self):
        cloud = Cloud(enabled=False)
        result = self.invoke(cloud)
        self.assertEqual(result["state"], "PAUSED")
        self.assertEqual(result["schedule"], "* * * * *")
        self.assertFalse(result["dispatchPerformedByScript"])
        self.assertEqual([c[2] for c in cloud.mutations if c[:2] == ["scheduler", "jobs"]], ["create", "pause", "update"])

    def test_lost_create_response_reuses_exact_job(self):
        cloud = Cloud(lose_create=True)
        self.assertEqual(self.invoke(cloud)["state"], "PAUSED")
        self.assertEqual(sum(c[:3] == ["scheduler", "jobs", "create"] for c in cloud.calls), 1)

    def test_failed_pause_leaves_future_schedule_and_no_minute_update(self):
        cloud = Cloud(deny_pause=True)
        with self.assertRaisesRegex(s.Stop, "PAUSE_DENIED"):
            self.invoke(cloud)
        self.assertEqual(cloud.job["state"], "ENABLED")
        self.assertTrue(s.bootstrap(cloud.job))
        self.assertFalse(any(c[:3] == ["scheduler", "jobs", "update"] for c in cloud.calls))

    def test_existing_paused_job_is_reused_without_mutation(self):
        cloud = Cloud(job=final_job())
        self.assertEqual(self.invoke(cloud)["state"], "PAUSED")
        self.assertEqual(cloud.mutations, [])

    def test_existing_enabled_normal_job_is_not_changed(self):
        job = final_job()
        job["state"] = "ENABLED"
        cloud = Cloud(job=job)
        with self.assertRaisesRegex(s.Stop, "EXISTING_ENABLED_JOB"):
            self.invoke(cloud)
        self.assertEqual(cloud.mutations, [])

    def test_conflicting_header_or_identity_is_not_overwritten(self):
        for field, value in (("headers", {"Content-Type": "application/json", "apikey": "fixture-never-log"}),
                             ("oidcToken", {"serviceAccountEmail": s.EMAIL, "audience": "https://wrong.example"})):
            job = final_job()
            job["httpTarget"][field] = value
            cloud = Cloud(job=job)
            with self.assertRaises(s.Stop):
                self.invoke(cloud)
            self.assertEqual(cloud.mutations, [])

    def test_documented_computed_http_headers_require_exact_values(self):
        job = final_job()
        job["httpTarget"]["headers"].update({"User-Agent": "Google-Cloud-Scheduler",
            "Host": "trfnodkchvztuomvvtkm.supabase.co", "Content-Length": str(len(s.BODY.encode()))})
        self.assertEqual(self.invoke(Cloud(job=job))["state"], "PAUSED")
        for field, value in (("Content-Length", "999"), ("Host", "wrong.example"),
                             ("User-Agent", "AppEngine-Google; (+http://code.google.com/appengine)")):
            changed = copy.deepcopy(job)
            changed["httpTarget"]["headers"][field] = value
            cloud = Cloud(job=changed)
            with self.assertRaisesRegex(s.Stop, "UNEXPECTED_TARGET_HEADERS"):
                self.invoke(cloud)
            self.assertEqual(cloud.mutations, [])

    def test_missing_preparation_permission_prevents_create(self):
        cloud = Cloud()
        with patch.object(s, "gcloud", cloud.call), patch.object(s, "check_permissions", side_effect=s.Stop("MISSING_PERMISSION")):
            with self.assertRaisesRegex(s.Stop, "MISSING_PERMISSION"):
                s.main(True)
        self.assertEqual(cloud.mutations, [])

    def test_gcloud_diagnostics_and_token_output_remain_captured(self):
        output = io.StringIO()
        result = types.SimpleNamespace(returncode=1, stdout="fixture-private-key", stderr="fixture-access-token")
        with patch.object(s.subprocess, "run", return_value=result) as run, contextlib.redirect_stdout(output):
            with self.assertRaises(s.Stop) as error:
                s.gcloud(["auth", "print-access-token"], parse=False)
        self.assertEqual(output.getvalue(), "")
        self.assertNotIn("fixture", str(error.exception))
        self.assertTrue(run.call_args.kwargs["capture_output"])
        self.assertNotIn("shell", run.call_args.kwargs)
        self.assertEqual(run.call_args.kwargs["env"]["CLOUDSDK_CORE_LOG_HTTP"], "false")


class PermissionDiagnostics(unittest.TestCase):
    stage = "PROJECT_PERMISSIONS"
    url = f"https://cloudresourcemanager.googleapis.com/v1/projects/{s.PROJECT}:testIamPermissions"

    def failure(self, body, status=403):
        raw = body if isinstance(body, bytes) else json.dumps(body).encode()
        error = s.urllib.error.HTTPError(self.url, status, "fixture-private-error", {}, io.BytesIO(raw))
        opener = types.SimpleNamespace(open=Mock(side_effect=error))
        with patch.object(s.urllib.request, "build_opener", return_value=opener):
            with self.assertRaises(s.Stop) as raised:
                s.permission_read(self.stage, self.url, s.PERMISSIONS, "fixture-access-token")
        return str(raised.exception)

    def test_http_error_reports_stage_and_allowlisted_reason_service_only(self):
        message = self.failure({"error": {"message": "fixture-secret-body", "details": [{
            "@type": "type.googleapis.com/google.rpc.ErrorInfo", "domain": "googleapis.com",
            "reason": "SERVICE_DISABLED", "metadata": {"service": "cloudresourcemanager.googleapis.com",
                "consumer": "fixture-private-consumer", "activationUrl": "https://fixture-private.example",
                "access_token": "fixture-access-token"}}]}})
        diagnostic = json.loads(message.split(": ", 1)[1])
        self.assertEqual(diagnostic, {"stage": self.stage, "http_status": 403,
            "reason": "SERVICE_DISABLED", "service": "cloudresourcemanager.googleapis.com"})
        self.assertNotIn("fixture", message)

    def test_unknown_details_domains_and_oversized_errors_are_not_echoed(self):
        detail = {"@type": "type.googleapis.com/google.rpc.ErrorInfo", "domain": "googleapis.com",
                  "reason": "SERVICE_DISABLED", "metadata": {"service": "cloudresourcemanager.googleapis.com"}}
        bodies = [b"fixture-secret-not-json", b"fixture-secret" * 2000,
                  {"error": {"details": "fixture-secret"}},
                  {"error": {"details": [{**detail, "domain": "fixture-private.example"}]}},
                  {"error": {"details": [{**detail, "@type": "fixture-private-type"}]}},
                  {"error": {"details": [{**detail, "reason": "fixture-secret-reason",
                                         "metadata": {"service": "fixture-private.example"}}]}}]
        for body in bodies:
            message = self.failure(body)
            diagnostic = json.loads(message.split(": ", 1)[1])
            self.assertEqual(diagnostic["reason"], "UNKNOWN")
            self.assertEqual(diagnostic["service"], "UNKNOWN")
            self.assertNotIn("fixture", message)

    def test_known_reason_survives_absent_service_metadata(self):
        message = self.failure({"error": {"details": [{"@type": "type.googleapis.com/google.rpc.ErrorInfo",
            "domain": "googleapis.com", "reason": "ACCESS_TOKEN_EXPIRED"}]}}, status=401)
        diagnostic = json.loads(message.split(": ", 1)[1])
        self.assertEqual(diagnostic["http_status"], 401)
        self.assertEqual(diagnostic["reason"], "ACCESS_TOKEN_EXPIRED")
        self.assertEqual(diagnostic["service"], "UNKNOWN")

    def test_network_error_does_not_leak_exception_text(self):
        opener = types.SimpleNamespace(open=Mock(side_effect=s.urllib.error.URLError("fixture-secret-network")))
        with patch.object(s.urllib.request, "build_opener", return_value=opener):
            with self.assertRaises(s.Stop) as raised:
                s.permission_read(self.stage, self.url, s.PERMISSIONS, "fixture-access-token")
        self.assertNotIn("fixture", str(raised.exception))
        self.assertIn("NETWORK_OR_INVALID_JSON", str(raised.exception))

    def test_missing_permissions_remain_fail_closed_with_fixed_missing_names(self):
        response = io.BytesIO(json.dumps({"permissions": ["cloudscheduler.jobs.get"]}).encode())
        opener = types.SimpleNamespace(open=Mock(return_value=response))
        with patch.object(s.urllib.request, "build_opener", return_value=opener):
            with self.assertRaises(s.Stop) as raised:
                s.permission_read(self.stage, self.url, ["cloudscheduler.jobs.get", "cloudscheduler.jobs.pause"], "fixture-access-token")
        self.assertEqual(json.loads(str(raised.exception).split(": ", 1)[1]),
                         {"stage": self.stage, "missing": ["cloudscheduler.jobs.pause"]})

    def test_diagnostic_mode_never_enables_services_or_creates_jobs(self):
        cloud = Cloud(enabled=False)
        output = io.StringIO()
        with patch.object(s, "gcloud", cloud.call), patch.object(s, "check_permissions") as check, contextlib.redirect_stdout(output):
            s.main(diagnose=True)
        check.assert_called_once_with()
        self.assertEqual(cloud.mutations, [])
        self.assertFalse(any(c[:2] == ["scheduler", "jobs"] for c in cloud.calls))
        self.assertEqual(json.loads(output.getvalue())["status"], "SCHEDULER_PERMISSIONS_CONFIRMED_READ_ONLY")

    def test_no_pause_recovery_advice_before_creation_attempt(self):
        error = io.StringIO()
        with patch.object(s, "main", side_effect=s.Stop("IAM_PERMISSION_CHECK_FAILED")), contextlib.redirect_stderr(error):
            self.assertEqual(s.cli(["--diagnose-permissions"]), 2)
        self.assertIn("Job creation was not attempted", error.getvalue())
        self.assertNotIn(s.RECOVERY, error.getvalue())

    def test_uncertain_creation_still_shows_exact_recovery(self):
        def fail_after_create(prepare, diagnose, attempt):
            attempt["creation_attempted"] = True
            raise s.Stop("SYNTHETIC_CREATION_INTERRUPTED")
        error = io.StringIO()
        with patch.object(s, "main", side_effect=fail_after_create), contextlib.redirect_stderr(error):
            self.assertEqual(s.cli(["--prepare-paused"]), 2)
        self.assertIn(s.RECOVERY, error.getvalue())


class ReadOnlyAPI(unittest.TestCase):
    def key(self):
        return {"type": "service_account", "project_id": p.PROJECT, "client_email": p.EMAIL,
                "client_id": p.SUBJECT, "token_uri": p.OAUTH, "private_key": "unusable-offline-fixture"}

    def test_existing_json_identity_and_file_modes(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "key.json"
            path.write_text(json.dumps(self.key()))
            path.chmod(0o600)
            self.assertEqual(p.read_key(path)["client_id"], p.SUBJECT)
            path.chmod(0o644)
            with self.assertRaisesRegex(p.Stop, "OWNER_ONLY"):
                p.read_key(path)

    def test_credential_endpoint_and_subject_cannot_be_substituted(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "key.json"
            for key, value in (("token_uri", "https://wrong.example/token"), ("client_id", "999999999999999999999")):
                data = self.key()
                data[key] = value
                path.write_text(json.dumps(data))
                path.chmod(0o600)
                with self.assertRaisesRegex(p.Stop, "IDENTITY_OR_ENDPOINT"):
                    p.read_key(path)

    def test_catalog_requires_exact_active_reviewed_plan(self):
        product = "general_premium_monthly_google"
        value = {"packageName": p.PACKAGE, "productId": product, "basePlans": [
            {"basePlanId": "monthly", "state": "ACTIVE", "autoRenewingBasePlanType": {"billingPeriodDuration": "P1M"}}]}
        self.assertEqual(p.catalog_summary(value, product, "monthly", True)["state"], "ACTIVE")
        for mutate in (lambda v: v.update(packageName="wrong.app"),
                       lambda v: v["basePlans"].append(copy.deepcopy(v["basePlans"][0])),
                       lambda v: v["basePlans"][0].update(state="DRAFT"),
                       lambda v: v["basePlans"][0]["autoRenewingBasePlanType"].update(billingPeriodDuration="P1Y")):
            changed = copy.deepcopy(value)
            mutate(changed)
            with self.assertRaises(p.Stop):
                p.catalog_summary(changed, product, "monthly", True)

    def test_three_day_option_requires_buy_option(self):
        product = "general_pass_3d_google"
        value = {"packageName": p.PACKAGE, "productId": product, "purchaseOptions": [
            {"purchaseOptionId": "three-day", "state": "ACTIVE", "buyOption": {}}]}
        self.assertEqual(p.catalog_summary(value, product, "three-day", False)["state"], "ACTIVE")
        value["purchaseOptions"][0].pop("buyOption")
        value["purchaseOptions"][0]["rentOption"] = {}
        with self.assertRaises(p.Stop):
            p.catalog_summary(value, product, "three-day", False)


if __name__ == "__main__":
    unittest.main(verbosity=2)
