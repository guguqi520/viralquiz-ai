"""Synchronize official Play statistics using a short-lived GitHub identity.

Google credentials stay in the existing private Supabase Edge environment.
Only sanitized run status is logged; no analytics rows or tokens enter Actions logs.
"""
from __future__ import annotations

import json
import base64
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ENDPOINT = "https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/google-play-reports"
PUBLIC_KEY = "sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i"
AUDIENCE = "viralquiz-google-play-reports"
MAX_BYTES = 65_536


class SyncError(RuntimeError):
    """A sanitized failure safe to show in the scheduled run."""


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def request_json(url: str, headers: dict, body: dict | None = None) -> dict:
    payload = None if body is None else json.dumps(body, separators=(",", ":")).encode()
    req = urllib.request.Request(url, headers=headers, data=payload)
    try:
        with urllib.request.build_opener(NoRedirect()).open(req, timeout=80) as response:
            raw = response.read(MAX_BYTES + 1)
    except urllib.error.HTTPError as exc:
        # Preserve a bounded machine-readable error, never a provider body.
        try:
            raw = exc.read(MAX_BYTES + 1)
            value = json.loads(raw) if len(raw) <= MAX_BYTES else {}
            code = value.get("error") if isinstance(value, dict) else None
        except (ValueError, OSError):
            code = None
        safe = {
            "report_access_denied", "provider_access_denied", "provider_credentials_unavailable",
            "reports_permission_denied", "provider_not_configured", "report_too_large", "reports_unavailable",
            "credentials_unavailable", "sync_in_progress", "sync_rate_limited", "rate_limited",
            "provider_unavailable", "service_unavailable", "invalid_report", "identity_provider_unavailable",
            "invalid_provider_response", "report_changed", "stale_report_generation", "sync_lease_expired",
        }
        raise SyncError(code if isinstance(code, str) and code in safe else "gateway_http_" + str(exc.code)) from None
    except (urllib.error.URLError, TimeoutError, OSError):
        raise SyncError("network_unavailable") from None
    if len(raw) > MAX_BYTES:
        raise SyncError("response_too_large")
    try:
        value = json.loads(raw)
    except (ValueError, UnicodeError):
        raise SyncError("invalid_response") from None
    if not isinstance(value, dict):
        raise SyncError("invalid_response")
    return value


def identity_token(environ=None) -> str:
    env = os.environ if environ is None else environ
    token_url = env.get("ACTIONS_ID_TOKEN_REQUEST_URL", "")
    request_token = env.get("ACTIONS_ID_TOKEN_REQUEST_TOKEN", "")
    parsed = urllib.parse.urlsplit(token_url)
    if (env.get("GITHUB_ACTIONS") != "true" or parsed.scheme != "https" or
            not parsed.hostname or not parsed.hostname.endswith(".actions.githubusercontent.com") or
            parsed.username is not None or parsed.password is not None or
            parsed.port not in (None, 443) or parsed.fragment or not request_token):
        raise SyncError("github_oidc_unavailable")
    query = urllib.parse.parse_qsl(parsed.query, keep_blank_values=True)
    query = [(key, value) for key, value in query if key != "audience"] + [("audience", AUDIENCE)]
    url = urllib.parse.urlunsplit(parsed._replace(query=urllib.parse.urlencode(query)))
    result = request_json(url, {"Authorization": "Bearer " + request_token, "Accept": "application/json"})
    token = result.get("value")
    if not isinstance(token, str) or len(token) > 16_384 or not re.fullmatch(r"[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+", token):
        raise SyncError("github_oidc_invalid")
    return token


def synchronize() -> dict:
    headers = {
        "Authorization": "Bearer " + identity_token(), "apikey": PUBLIC_KEY,
        "Content-Type": "application/json", "Accept": "application/json",
    }
    manifest = request_json(ENDPOINT, headers, {"action": "worker_prepare"})
    reports = manifest.get("reports")
    if manifest.get("ok") is not True or not isinstance(reports, list) or len(reports) > 8:
        raise SyncError("invalid_response")
    output = []
    for item in reports:
        if not isinstance(item, dict) or set(item) != {"month", "dimension", "generation", "url"}:
            raise SyncError("invalid_response")
        month, dimension, generation, url = (item[x] for x in ("month", "dimension", "generation", "url"))
        if not all(isinstance(v, str) for v in (month, dimension, generation, url)):
            raise SyncError("invalid_response")
        if not re.fullmatch(r"20\d{2}(?:0[1-9]|1[0-2])", month) or dimension not in {"total", "country", "language", "app_version"} or not re.fullmatch(r"[1-9]\d{0,29}", generation):
            raise SyncError("invalid_response")
        parsed = urllib.parse.urlsplit(url)
        suffix = "overview" if dimension == "total" else dimension
        expected = "/pubsite_prod_5029281732752181477/stats/installs/installs_com.playviralquiz.mobile_" + month + "_" + suffix + ".csv"
        if parsed.scheme != "https" or parsed.netloc != "storage.googleapis.com" or parsed.path != expected or parsed.fragment or len(url) > 4096:
            raise SyncError("invalid_response")
        try:
            req = urllib.request.Request(url, headers={"Accept-Encoding":"gzip", "Cache-Control":"no-transform"})
            with urllib.request.build_opener(NoRedirect()).open(req, timeout=30) as response:
                data = response.read(16 * 1024 * 1024 + 1)
        except (urllib.error.URLError, TimeoutError, OSError):
            raise SyncError("reports_unavailable") from None
        if len(data) > 16 * 1024 * 1024:
            raise SyncError("report_too_large")
        output.append({"month":month,"dimension":dimension,"generation":generation,"data":base64.b64encode(data).decode("ascii")})
    if len(json.dumps(output)) > 24 * 1024 * 1024 - 1024:
        raise SyncError("report_too_large")
    result = request_json(ENDPOINT, headers, {"action": "worker_commit", "reports":output})
    if result.get("ok") is not True or result.get("status") not in ("connected", "no_reports"):
        raise SyncError("sync_not_completed")
    # Keep operational counts only. These are processed report objects/cells, not player totals.
    summary = {"ok": True, "status": result["status"]}
    for key in ("objects_synced", "objects_missing", "rows_synced"):
        value = result.get(key)
        if isinstance(value, int) and not isinstance(value, bool) and 0 <= value <= 10_000_000:
            summary[key] = value
    return summary


def main() -> int:
    first_failure = None
    for attempt in range(2):
        try:
            print(json.dumps(synchronize(), sort_keys=True))
            return 0
        except SyncError as error:
            code = str(error)
            if code in {"sync_in_progress", "sync_rate_limited", "rate_limited"}:
                if first_failure is not None:
                    # A lease/rate limit after a failed invocation does not establish recovery.
                    print(json.dumps({"ok": False, "error": first_failure, "retry_status": code}), file=sys.stderr)
                    return 1
                print(json.dumps({"ok": True, "status": "already_running_or_recent"}))
                return 0
            if attempt == 0 and code in {"network_unavailable", "provider_unavailable", "reports_unavailable", "service_unavailable", "gateway_http_502", "gateway_http_503", "gateway_http_504"}:
                first_failure = code
                time.sleep(3)
                continue
            print(json.dumps({"ok": False, "error": code}), file=sys.stderr)
            return 1
    return 1


if __name__ == "__main__":
    raise SystemExit(main())

