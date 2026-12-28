import importlib.util
import contextlib
import io
import json
import urllib.error
from pathlib import Path
import unittest
from unittest.mock import patch

SPEC = importlib.util.spec_from_file_location("play_sync", Path(__file__).parents[1] / "tools/google_play_reports_sync.py")
sync = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(sync)


class ReportWorkerTests(unittest.TestCase):
    def test_identity_destination_rejects_credential_leak_targets(self):
        for url in ("https://actions.githubusercontent.com.attacker.test/token", "http://runner.actions.githubusercontent.com/token", "https://name@runner.actions.githubusercontent.com/token", "https://runner.actions.githubusercontent.com:8443/token"):
            with self.subTest(url=url), patch.object(sync, "request_json") as request:
                with self.assertRaises(sync.SyncError):
                    sync.identity_token({"GITHUB_ACTIONS":"true", "ACTIONS_ID_TOKEN_REQUEST_URL":url, "ACTIONS_ID_TOKEN_REQUEST_TOKEN":"private"})
                request.assert_not_called()

    def test_audience_is_replaced_and_token_kept_out_of_summary(self):
        calls = []
        def fake(url, headers, body=None):
            calls.append((url, headers, body))
            return {"value":"head.body.signature"}
        env = {"GITHUB_ACTIONS":"true", "ACTIONS_ID_TOKEN_REQUEST_URL":"https://runner.actions.githubusercontent.com/token?audience=wrong&x=1", "ACTIONS_ID_TOKEN_REQUEST_TOKEN":"private"}
        with patch.object(sync, "request_json", side_effect=fake):
            self.assertEqual(sync.identity_token(env), "head.body.signature")
        self.assertEqual(calls[0][0], "https://runner.actions.githubusercontent.com/token?x=1&audience=viralquiz-google-play-reports")

    def test_only_sanitized_operational_fields_are_logged(self):
        result = {"ok":True,"status":"connected","objects_synced":4,"objects_missing":0,"rows_synced":100,"token":"private","rows":[{"downloads":10}],"latest_report_date":"2026-12-16"}
        with patch.object(sync, "identity_token", return_value="private"), patch.object(sync, "request_json", side_effect=[{"ok":True,"reports":[]}, result]) as call:
            summary = sync.synchronize()
        self.assertEqual(summary, {"ok":True,"status":"connected","objects_synced":4,"objects_missing":0,"rows_synced":100})
        self.assertEqual(call.call_args.args[2], {"action":"worker_commit", "reports":[]})
        self.assertEqual(call.call_args.args[0], sync.ENDPOINT)

    def test_raw_bytes_are_kept_private_and_sent_to_authenticated_endpoint(self):
        name = "/pubsite_prod_5029281732752181477/stats/installs/installs_com.playviralquiz.mobile_202612_overview.csv"
        report = {"month":"202612", "dimension":"total", "generation":"42", "url":"https://storage.googleapis.com" + name + "?signature=private"}
        responses = [{"ok":True,"reports":[report]}, {"ok":True,"status":"connected","rows_synced":1}]
        with patch.object(sync, "identity_token", return_value="private"), patch.object(sync, "request_json", side_effect=responses) as rpc, patch.object(sync.urllib.request, "build_opener") as opener:
            opener.return_value.open.return_value.__enter__.return_value = io.BytesIO(b"\x1f\x8bexample")
            self.assertEqual(sync.synchronize(), {"ok":True,"status":"connected","rows_synced":1})
        self.assertEqual(rpc.call_args.args[2]["reports"][0]["generation"], "42")
        self.assertEqual(rpc.call_args.args[2]["reports"][0]["data"], "H4tleGFtcGxl")

    def test_manifest_cannot_exfiltrate_request_to_another_host(self):
        report = {"month":"202612", "dimension":"total", "generation":"42", "url":"https://storage.googleapis.com.attacker.test/x"}
        with patch.object(sync, "identity_token", return_value="private"), patch.object(sync, "request_json", return_value={"ok":True,"reports":[report]}), patch.object(sync.urllib.request, "build_opener") as opener:
            with self.assertRaises(sync.SyncError): sync.synchronize()
            opener.assert_not_called()

    def test_partial_failure_is_not_reported_as_connected(self):
        with patch.object(sync, "identity_token", return_value="private"), patch.object(sync, "request_json", return_value={"ok":False,"error":"provider_access_denied"}):
            with self.assertRaises(sync.SyncError):
                sync.synchronize()

    def test_invalid_provider_response_is_preserved_and_not_retried(self):
        error = urllib.error.HTTPError(sync.ENDPOINT, 503, "unavailable", {}, io.BytesIO(b'{"error":"invalid_provider_response","private":"do not log"}'))
        with patch.object(sync.urllib.request, "build_opener") as opener:
            opener.return_value.open.side_effect = error
            with self.assertRaisesRegex(sync.SyncError, "^invalid_provider_response$"):
                sync.request_json(sync.ENDPOINT, {})
        out, err = io.StringIO(), io.StringIO()
        with patch.object(sync, "synchronize", side_effect=sync.SyncError("invalid_provider_response")) as run, patch.object(sync.time, "sleep") as sleep, contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            self.assertEqual(sync.main(), 1)
        run.assert_called_once()
        sleep.assert_not_called()
        self.assertEqual(out.getvalue(), "")
        self.assertEqual(json.loads(err.getvalue()), {"ok":False,"error":"invalid_provider_response"})

    def test_retry_rate_limit_does_not_mask_initial_failure(self):
        out, err = io.StringIO(), io.StringIO()
        with patch.object(sync, "synchronize", side_effect=[sync.SyncError("gateway_http_503"), sync.SyncError("rate_limited")]) as run, patch.object(sync.time, "sleep"), contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            self.assertEqual(sync.main(), 1)
        self.assertEqual(run.call_count, 2)
        self.assertEqual(out.getvalue(), "")
        self.assertEqual(json.loads(err.getvalue()), {"ok":False,"error":"gateway_http_503","retry_status":"rate_limited"})

    def test_first_rate_limit_stays_a_skip_and_retry_success_recovers(self):
        for responses, expected in [([sync.SyncError("sync_in_progress")], "already_running_or_recent"), ([sync.SyncError("network_unavailable"), {"ok":True,"status":"connected"}], "connected")]:
            with self.subTest(expected=expected), patch.object(sync, "synchronize", side_effect=responses), patch.object(sync.time, "sleep"), contextlib.redirect_stdout(io.StringIO()) as out, contextlib.redirect_stderr(io.StringIO()) as err:
                self.assertEqual(sync.main(), 0)
                self.assertEqual(json.loads(out.getvalue())["status"], expected)
                self.assertEqual(err.getvalue(), "")

    def test_untrusted_non_string_error_is_redacted(self):
        error = urllib.error.HTTPError(sync.ENDPOINT, 503, "unavailable", {}, io.BytesIO(b'{"error":{"secret":"do not log"}}'))
        with patch.object(sync.urllib.request, "build_opener") as opener:
            opener.return_value.open.side_effect = error
            with self.assertRaisesRegex(sync.SyncError, "^gateway_http_503$"):
                sync.request_json(sync.ENDPOINT, {})


if __name__ == "__main__":
    unittest.main()

