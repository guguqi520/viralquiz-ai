import importlib.util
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
        with patch.object(sync, "identity_token", return_value="private"), patch.object(sync, "request_json", return_value=result) as call:
            summary = sync.synchronize()
        self.assertEqual(summary, {"ok":True,"status":"connected","objects_synced":4,"objects_missing":0,"rows_synced":100})
        self.assertEqual(call.call_args.args[2], {"action":"sync"})
        self.assertEqual(call.call_args.args[0], sync.ENDPOINT)

    def test_partial_failure_is_not_reported_as_connected(self):
        with patch.object(sync, "identity_token", return_value="private"), patch.object(sync, "request_json", return_value={"ok":False,"error":"provider_access_denied"}):
            with self.assertRaises(sync.SyncError):
                sync.synchronize()


if __name__ == "__main__":
    unittest.main()
