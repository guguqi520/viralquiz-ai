"""Run real, isolated Android advertising checks; export only allowlisted evidence.

sdk: no account; direct Google demo AAR probe, not the app advertising journey.
member: protected main-only ordinary login; actual server ad-free rights required.
No rebuild, account creation, receipt mutation, purchase or production ad request.
"""
from pathlib import Path
import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
import uuid
import xml.etree.ElementTree as ET

try:
    from .verify_test_ads_apk import APP_ID, APK_NAME, DEMO_APP_ID, DEMO_UNIT_ID, check_signature
except ImportError:
    from verify_test_ads_apk import APP_ID, APK_NAME, DEMO_APP_ID, DEMO_UNIT_ID, check_signature

ROOT = Path(__file__).resolve().parents[1]
RUNNER = APP_ID + ".test/androidx.test.runner.AndroidJUnitRunner"
LANES = {
    "sdk": ("ViralQuizAdsSdkTest", ["realGoogleDemoRendersAndDismisses"], "sdk-ad-evidence"),
    "member": ("ViralQuizAdPrivacyTest", ["memberFirstSessionPrivacy", "memberColdStartAndSignout"], "ad-privacy-evidence"),
}


class CheckFailed(Exception):
    pass


def require(value, tag):
    if not value:
        raise CheckFailed(tag)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def command(args, *, payload=None, timeout=60, allow_failure=False):
    environment = {key: value for key, value in os.environ.items() if key not in {"VQ_QA_EMAIL", "VQ_QA_PASSWORD"}}
    try:
        result = subprocess.run([str(x) for x in args], input=payload, stdout=subprocess.PIPE,
                                stderr=subprocess.STDOUT, timeout=timeout, env=environment)
    except (OSError, subprocess.TimeoutExpired):
        raise CheckFailed("VQ_AD_RUN_COMMAND_UNAVAILABLE") from None
    if not allow_failure:
        require(result.returncode == 0, "VQ_AD_RUN_COMMAND_FAILED")
    require(len(result.stdout) <= 2_000_000, "VQ_AD_RUN_OUTPUT_LIMIT")
    return result.returncode, result.stdout.decode("utf-8", errors="replace")


def adb(*args, **kwargs):
    return command(["adb", "-e", *args], **kwargs)


SDK_LOGCAT_TAG = "VQAdsSdkScope"
SDK_LOGCAT_LIMIT = 2000
SDK_LOGCAT_BYTES = 262144
SDK_LOGCAT_PATTERNS = {
    "dns": r"\b(?:UnknownHostException|EAI_AGAIN|EAI_NONAME|ERR_NAME_NOT_RESOLVED)\b|unable to resolve host",
    "connection_timeout": r"\b(?:SocketTimeoutException|ConnectTimeoutException|ERR_CONNECTION_TIMED_OUT|ERR_TIMED_OUT|ETIMEDOUT)\b",
    "connection_failure": r"\b(?:ConnectException|ECONNREFUSED|ECONNRESET|ENETUNREACH|ERR_CONNECTION_REFUSED|ERR_CONNECTION_RESET|ERR_INTERNET_DISCONNECTED)\b",
    "tls": r"\b(?:SSLHandshakeException|SSLProtocolException|SSLPeerUnverifiedException|CertPathValidatorException|ERR_SSL_[A-Z_]+|ERR_CERT_[A-Z_]+)\b",
    "http_rejection": r"\bhttp(?:/\d(?:\.\d)?)?(?:\s+(?:response|status))?(?:\s+code)?\s*[:=]?\s*[45]\d\d\b",
    "webview": r"\b(?:RenderProcessGone|ERROR_WEBVIEW_RENDERER_CRASH|net::ERR_[A-Z_]+)\b|\b(?:WebView|chromium|AwContents)[^\n]{0,120}\b(?:crashed|crash detected|render process gone)\b|\bUnable to obtain a JavascriptEngine\b",
    "adapter_instantiation": r"\b(?:failed to|unable to|could not) (?:instantiate|load|create) (?:the )?(?:mediation )?adapter\b|\b(?:ClassNotFoundException|NoClassDefFoundError|InstantiationException|NoSuchMethodException)[^\n]{0,160}\b(?:adapter|mediation)\b",
    "module_loading": r"\b(?:DynamiteModule\$LoadingException|DynamiteModule\.LoadingException)\b|\b(?:failed to load|could not load|no acceptable) (?:remote )?module\b",
}


def unavailable_sdk_logcat(reason):
    return {"scope": "sdk_instrumentation_process_logcat_only", "status": "unavailable", "reason": reason,
            "scope_verified": False, "line_count": 0, "counts_capped": False,
            "category_counts": {key: 0 for key in SDK_LOGCAT_PATTERNS}}


def sdk_logcat_evidence(value):
    fields = {"scope", "status", "reason", "scope_verified", "line_count", "counts_capped", "category_counts"}
    require(type(value) is dict and set(value) == fields
            and type(value["scope"]) is str and value["scope"] == "sdk_instrumentation_process_logcat_only"
            and type(value["status"]) is str and type(value["reason"]) is str
            and value["status"] in {"observed", "unavailable"}
            and value["reason"] in {"none", "session_unavailable", "capture_unavailable", "scope_unverified", "output_limit"}
            and type(value["scope_verified"]) is bool and type(value["counts_capped"]) is bool
            and type(value["line_count"]) is int and 0 <= value["line_count"] <= SDK_LOGCAT_LIMIT,
            "VQ_AD_RUN_LOGCAT_FIELDS")
    counts = value["category_counts"]
    require(type(counts) is dict and set(counts) == set(SDK_LOGCAT_PATTERNS)
            and all(type(count) is int and 0 <= count <= min(20, value["line_count"]) for count in counts.values()),
            "VQ_AD_RUN_LOGCAT_COUNTS")
    if value["status"] == "observed":
        require(value["scope_verified"] and value["reason"] == "none"
                and (not value["counts_capped"] or 20 in counts.values()), "VQ_AD_RUN_LOGCAT_SCOPE")
    else:
        require(not value["scope_verified"] and value["reason"] != "none" and value["line_count"] == 0
                and not value["counts_capped"] and all(count == 0 for count in counts.values()), "VQ_AD_RUN_LOGCAT_UNKNOWN")
    return value


def scoped_sdk_logcat(raw, pid, nonce):
    """Observe only one app-process window; counts are not a request-cause verdict."""
    if type(raw) is not str or len(raw.encode("utf-8")) > SDK_LOGCAT_BYTES:
        return unavailable_sdk_logcat("output_limit")
    if (type(pid) is not int or not 0 < pid < 2 ** 31
            or type(nonce) is not str or not re.fullmatch(r"[0-9a-f]{32}", nonce)):
        return unavailable_sdk_logcat("scope_unverified")
    lines = raw.splitlines()
    if len(lines) > SDK_LOGCAT_LIMIT + 1:
        return unavailable_sdk_logcat("output_limit")
    entries = []
    for line in lines:
        if not line.strip() or line == "--------- beginning of main":
            continue
        match = re.fullmatch(r"\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3,9}\s+(\d+)\s+\d+\s+[VDIWEFAS]\s+([^:]+): ?(.*)", line)
        if not match or int(match[1]) != pid:
            return unavailable_sdk_logcat("scope_unverified")
        entries.append((match[2].strip(), match[3]))
    begin = [i for i, entry in enumerate(entries) if entry == (SDK_LOGCAT_TAG, "BEGIN " + nonce)]
    end = [i for i, entry in enumerate(entries) if entry == (SDK_LOGCAT_TAG, "END " + nonce)]
    if len(begin) != 1 or len(end) != 1 or begin[0] >= end[0]:
        return unavailable_sdk_logcat("scope_unverified")
    window = entries[begin[0] + 1:end[0]]
    counts = {key: sum(bool(re.search(pattern, tag + " " + message, re.I)) for tag, message in window)
              for key, pattern in SDK_LOGCAT_PATTERNS.items()}
    return sdk_logcat_evidence({"scope": "sdk_instrumentation_process_logcat_only", "status": "observed",
        "reason": "none", "scope_verified": True, "line_count": len(window),
        "counts_capped": any(count > 20 for count in counts.values()),
        "category_counts": {key: min(20, count) for key, count in counts.items()}})


def sdk_failure_logcat(lane, failure, nonce):
    """Never read member logs or persist raw lines, session IDs, PIDs or provider data."""
    if lane != "sdk" or not failure:
        return None
    if type(nonce) is not str or not re.fullmatch(r"[0-9a-f]{32}", nonce):
        return unavailable_sdk_logcat("session_unavailable")
    try:
        code, raw_scope = adb("shell", "run-as", APP_ID, "cat", "files/sdk-logcat-scope.json",
                              timeout=5, allow_failure=True)
        if code != 0 or len(raw_scope.encode("utf-8")) > 512:
            return unavailable_sdk_logcat("session_unavailable")
        def unique_fields(pairs):
            result = {}
            for key, item in pairs:
                require(key not in result, "VQ_AD_RUN_LOGCAT_SESSION")
                result[key] = item
            return result
        scope = json.loads(raw_scope, object_pairs_hook=unique_fields)
        if (type(scope) is not dict or set(scope) != {"version", "probe", "nonce", "pid"}
                or type(scope["version"]) is not int or scope["version"] != 1
                or scope["probe"] != "realGoogleDemoRendersAndDismisses_failure" or scope["nonce"] != nonce
                or type(scope["pid"]) is not int or not 0 < scope["pid"] < 2 ** 31):
            return unavailable_sdk_logcat("session_unavailable")
    except Exception:
        return unavailable_sdk_logcat("session_unavailable")
    try:
        # The test process may already be stopped by finishInstrumentation.
        # Its private nonce/PID plus unique BEGIN/END delimit this invocation.
        code, raw = adb("logcat", "-d", "-b", "main", "--pid=" + str(scope["pid"]), "-v", "threadtime",
                        "-t", str(SDK_LOGCAT_LIMIT), "*:V", timeout=10, allow_failure=True)
        if code != 0:
            return unavailable_sdk_logcat("capture_unavailable")
        return scoped_sdk_logcat(raw, scope["pid"], nonce)
    except Exception:
        return unavailable_sdk_logcat("capture_unavailable")


def phase_result(raw, class_name, method, allowed_tags):
    """Do not accept a runner exit code without the exact completed test case."""
    starts, finishes, fields = [], [], {}
    codes = []
    for line in raw.splitlines():
        match = re.fullmatch(r"INSTRUMENTATION_STATUS: (class|test|numtests)=(.*)", line.strip())
        if match:
            require(match[1] not in fields, "VQ_AD_RUN_AMBIGUOUS_RESULT")
            fields[match[1]] = match[2]
        code = re.fullmatch(r"INSTRUMENTATION_STATUS_CODE: (-?\d+)", line.strip())
        if code:
            number = int(code[1]); codes.append(number)
            if number == 1:
                starts.append(fields)
            elif number == 0:
                finishes.append(fields)
            fields = {}
    if any(code not in (0, 1) for code in codes) or "FAILURES!!!" in raw or "INSTRUMENTATION_FAILED" in raw:
        found = re.findall(r"(?<![A-Z0-9_])VQ_AD_(?:QA|SDK)_[A-Z0-9_]+(?![A-Z0-9_])", raw)
        raise CheckFailed(next((tag for tag in found if tag in allowed_tags), "VQ_AD_RUN_TEST_FAILED"))
    expected = {"class": class_name, "test": method, "numtests": "1"}
    require(starts == [expected] and finishes == [expected] and codes == [1, 0], "VQ_AD_RUN_INCOMPLETE_PHASE")
    require(re.findall(r"^INSTRUMENTATION_CODE: (-?\d+)\s*$", raw, re.M) == ["-1"], "VQ_AD_RUN_INCOMPLETE_RUNNER")
    require(re.search(r"\bOK \(1 test\)", raw), "VQ_AD_RUN_NO_JUNIT_SUCCESS")


def member_evidence(first, cold):
    common = {"ordinary_account_verified": True, "real_ad_free_entitlement": True,
              "entitlement_environment": "production", "native_ad_calls_suppressed": True,
              "no_sales_offer": True, "privacy_entry_available": True, "ump_privacy_outcome": "not_required",
              "gma_not_initialized": True, "privacy_form_displayed": False, "production_ads_enabled": False,
              "new_purchase_tested": False, "second_account_tested": False}
    reasons = {"active_membership", "three_day", "permanent_monthly", "permanent_annual", "permanent_purchase"}
    phases = [(first, {"phase": "first_session", "first_session_verified": True}),
              (cold, {"phase": "cold_start", "different_process": True, "same_account_restored": True,
                      "normal_ui_signed_out": True, "signed_out_unknown_suppressed": True})]
    for value, extras in phases:
        expected = {**common, **extras}
        require(type(value) is dict and set(value) == set(expected) | {"entitlement_reason"}, "VQ_AD_RUN_MEMBER_FIELDS")
        require(all(type(value[key]) is type(want) and value[key] == want for key, want in expected.items()), "VQ_AD_RUN_MEMBER_EVIDENCE")
        require(value["entitlement_reason"] in reasons, "VQ_AD_RUN_MEMBER_REASON")
    require(first["entitlement_reason"] == cold["entitlement_reason"], "VQ_AD_RUN_MEMBER_CHANGED")
    return {"first_session": first, "cold_start": cold}


def member_diagnostic(value):
    """Optional observation only; a response is never promoted to accepted rights."""
    fields = {"scope", "phase", "refresh_outcome", "decision", "final_read", "decision_context",
              "final_context", "transport", "request_count", "response_body", "response"}
    require(type(value) is dict and set(value) == fields, "VQ_AD_RUN_MEMBER_DIAGNOSTIC_FIELDS")
    require(value["scope"] == "member_entitlement_observation_only"
            and value["phase"] in {"first_session", "cold_start"}
            and value["refresh_outcome"] in {"pending", "resolved", "rejected"}
            and value["transport"] in {"not_observed", "http_success", "http_auth_rejected",
                "http_request_rejected", "http_server_failure", "http_other", "network_or_abort"}
            and value["request_count"] in {"none", "one", "multiple"}
            and value["response_body"] in {"not_observed", "parsed", "unreadable"}, "VQ_AD_RUN_MEMBER_DIAGNOSTIC_ENUM")
    nullable = {"ok", "verified", "is_ad_free", "active_membership"}
    snapshot_fields = nullable | {"read_state", "environment", "reason", "checked_at_fresh", "policy_valid", "classification"}
    reasons = {"permanent_monthly", "permanent_annual", "permanent_purchase", "three_day", "active_membership", "none",
               "entitlement_unavailable", "authentication_unavailable", "login_required", "verified_account_required",
               "invalid_origin", "invalid_request", "unknown"}
    for key in ("decision", "final_read", "response"):
        observed = value[key]
        require(type(observed) is dict and set(observed) == snapshot_fields, "VQ_AD_RUN_MEMBER_DIAGNOSTIC_SNAPSHOT")
        require(all(observed[field] is None or type(observed[field]) is bool for field in nullable)
                and type(observed["checked_at_fresh"]) is bool and type(observed["policy_valid"]) is bool
                and observed["read_state"] in {"null", "object", "other"}
                and observed["environment"] in {"production", "test", "unknown"}
                and observed["reason"] in reasons, "VQ_AD_RUN_MEMBER_DIAGNOSTIC_TYPES")
        if observed["policy_valid"]:
            require(observed["read_state"] == "object" and observed["ok"] is True and observed["verified"] is True
                    and observed["checked_at_fresh"] is True and observed["environment"] in {"production", "test"}
                    and type(observed["is_ad_free"]) is bool and type(observed["active_membership"]) is bool,
                    "VQ_AD_RUN_MEMBER_DIAGNOSTIC_VALIDITY")
            category = observed["environment"] + ("_ad_free" if observed["is_ad_free"] else "_free")
        else:
            category = "unknown" if observed["read_state"] == "null" else "invalid"
        require(observed["classification"] == category, "VQ_AD_RUN_MEMBER_DIAGNOSTIC_CLASSIFICATION")
        if observed["read_state"] == "null":
            require(all(observed[field] is None for field in nullable) and observed["environment"] == "unknown"
                    and observed["reason"] == "unknown" and not observed["checked_at_fresh"], "VQ_AD_RUN_MEMBER_DIAGNOSTIC_NULL")
    contexts = {"page_visible", "browser_online", "session_present", "player_identity_scope_present",
                "controller_busy", "privacy_control_unhidden"}
    for key in ("decision_context", "final_context"):
        require(type(value[key]) is dict and set(value[key]) == contexts
                and all(type(flag) is bool for flag in value[key].values()), "VQ_AD_RUN_MEMBER_DIAGNOSTIC_CONTEXT")
    if value["request_count"] == "none":
        require(value["transport"] == "not_observed" and value["response_body"] == "not_observed", "VQ_AD_RUN_MEMBER_DIAGNOSTIC_TRANSPORT")
    if value["response_body"] != "parsed":
        require(value["response"]["read_state"] == "null", "VQ_AD_RUN_MEMBER_DIAGNOSTIC_BODY")
    return value


def ump_signal_evidence(value, updated):
    fixed = {"scope": "sample_publisher_observation_only", "debug_geography_enabled": False,
             "production_admission_verified": False}
    booleans = {"can_request_ads", "form_available", "tc_string_present", "purpose_consents_present",
                "vendor_consents_present", "gpp_signal_present", "gpp_signal_recognized",
                "us_privacy_signal_present", "us_privacy_signal_recognized", "product_consent_policy_allows"}
    enums = {"observation_status", "gdpr_signal_before", "gdpr_signal_after", "privacy_options_status"}
    require(type(value) is dict and set(value) == set(fixed) | booleans | enums, "VQ_AD_RUN_UMP_SIGNAL_FIELDS")
    require(all(type(value[key]) is type(want) and value[key] == want for key, want in fixed.items())
            and all(type(value[key]) is bool for key in booleans)
            and all(type(value[key]) is str for key in enums), "VQ_AD_RUN_UMP_SIGNAL_TYPES")
    signals = {"MISSING", "ZERO", "ONE", "INVALID"}
    require(value["gdpr_signal_before"] in signals | {"NOT_OBSERVED", "READ_FAILED"}, "VQ_AD_RUN_UMP_SIGNAL_ENUM")
    if value["observation_status"] == "observed":
        require(updated and value["gdpr_signal_before"] != "NOT_OBSERVED"
                and value["gdpr_signal_after"] in signals
                and value["privacy_options_status"] in {"UNKNOWN", "NOT_REQUIRED", "REQUIRED"}, "VQ_AD_RUN_UMP_SIGNAL_ENUM")
        require((not value["gpp_signal_recognized"] or value["gpp_signal_present"])
                and (not value["us_privacy_signal_recognized"] or value["us_privacy_signal_present"]), "VQ_AD_RUN_UMP_SIGNAL_CONTRADICTION")
    else:
        require(value["observation_status"] == ("read_failed" if updated else "not_observed")
                and value["gdpr_signal_after"] == "NOT_OBSERVED"
                and value["privacy_options_status"] == "NOT_OBSERVED"
                and all(value[key] is False for key in booleans), "VQ_AD_RUN_UMP_SIGNAL_UNOBSERVED")
    return value


def sdk_diagnostic_evidence(value):
    """Validate bounded SDK observations; never export provider strings or IDs."""
    require(type(value) is dict and set(value) == {"scope", "initialization", "request_is_test_device", "load"}
            and value["scope"] == "google_demo_sdk_diagnostics_only", "VQ_AD_RUN_SDK_DIAGNOSTIC_FIELDS")
    require(type(value["request_is_test_device"]) is str
            and value["request_is_test_device"] in {"TRUE", "FALSE", "NOT_OBSERVED", "READ_FAILED"},
            "VQ_AD_RUN_SDK_TEST_DEVICE_ENUM")
    init = value["initialization"]
    require(type(init) is dict and set(init) == {"observation_status", "adapter_count", "ready_count"}
            and type(init["observation_status"]) is str
            and init["observation_status"] in {"observed", "not_observed", "read_failed"}
            and type(init["adapter_count"]) is int and type(init["ready_count"]) is int,
            "VQ_AD_RUN_SDK_INITIALIZATION_FIELDS")
    if init["observation_status"] == "observed":
        require(0 <= init["ready_count"] <= init["adapter_count"] <= 64, "VQ_AD_RUN_SDK_INITIALIZATION_COUNTS")
    else:
        require(init["adapter_count"] == init["ready_count"] == -1, "VQ_AD_RUN_SDK_INITIALIZATION_UNKNOWN")

    def error_evidence(error):
        require(type(error) is dict and set(error) == {"present", "domain", "code", "message_kind"}
                and type(error["present"]) is bool and type(error["code"]) is int
                and type(error["domain"]) is str and type(error["message_kind"]) is str,
                "VQ_AD_RUN_SDK_ERROR_FIELDS")
        if not error["present"]:
            require(error == {"present": False, "domain": "none", "code": -1, "message_kind": "none"},
                    "VQ_AD_RUN_SDK_ERROR_ABSENT")
        else:
            require(error["domain"] in {"google_mobile_ads", "google_internal", "undefined", "other"}
                    and (error["code"] == -2 or 0 <= error["code"] <= 100)
                    and error["message_kind"] in {"no_fill", "no_ad_config", "network_error", "internal_error",
                        "invalid_request", "account_not_approved", "timeout", "other"}, "VQ_AD_RUN_SDK_ERROR_ENUM")

    load = value["load"]
    flags = {"response_present", "response_id_present", "google_adapter_present"}
    counts = {"adapter_count", "adapter_error_count"}
    errors = {"error", "cause", "first_adapter_error"}
    require(type(load) is dict and set(load) == {"observation_status"} | flags | counts | errors
            and type(load["observation_status"]) is str
            and load["observation_status"] in {"failed", "loaded", "not_observed", "read_failed"}
            and all(type(load[key]) is bool for key in flags)
            and all(type(load[key]) is int for key in counts), "VQ_AD_RUN_SDK_LOAD_FIELDS")
    for key in errors:
        error_evidence(load[key])
    require(0 <= load["adapter_error_count"] <= load["adapter_count"] <= 64
            and load["first_adapter_error"]["present"] == (load["adapter_error_count"] > 0),
            "VQ_AD_RUN_SDK_ADAPTER_COUNTS")
    if not load["response_present"]:
        require(not load["response_id_present"] and not load["google_adapter_present"] and load["adapter_count"] == 0,
                "VQ_AD_RUN_SDK_RESPONSE_ABSENT")
    if load["google_adapter_present"]:
        require(load["adapter_count"] > 0, "VQ_AD_RUN_SDK_ADAPTER_ABSENT")
    require(not load["cause"]["present"] or load["error"]["present"], "VQ_AD_RUN_SDK_CAUSE_ABSENT")
    if load["observation_status"] in {"not_observed", "read_failed"}:
        require(all(not load[key] for key in flags) and all(load[key] == 0 for key in counts)
                and all(not load[key]["present"] for key in errors), "VQ_AD_RUN_SDK_LOAD_UNKNOWN")
    elif load["observation_status"] == "failed":
        require(load["error"]["present"], "VQ_AD_RUN_SDK_LOAD_ERROR_MISSING")
    else:
        require(not load["error"]["present"] and not load["cause"]["present"], "VQ_AD_RUN_SDK_LOADED_ERROR")
    return value


def sdk_evidence(value):
    expected = {"scope": "google_demo_sdk_probe_only", "stage": "complete", "sdk_version": "25.5.0",
                "demo_app_id": DEMO_APP_ID, "demo_unit_id": DEMO_UNIT_ID, "shown_callback": True,
                "impression_callback": True, "test_ad_label_visible": True, "dismissed_callback": True,
                "ad_clicks": 0, "load_error_code": -1, "show_error_code": -1, "under_age_of_consent": True,
                "account_login_performed": False, "product_ad_journey_verified": False,
                "publisher_cmp_verified": False, "passed": True}
    provider = {"ump_update_succeeded", "ump_consent_status", "ump_error_code", "ump_signals", "sdk_diagnostics"}
    require(type(value) is dict and set(value) == set(expected) | provider, "VQ_AD_RUN_SDK_FIELDS")
    require(all(type(value[key]) is type(want) and value[key] == want for key, want in expected.items()), "VQ_AD_RUN_SDK_EVIDENCE")
    require(type(value["ump_update_succeeded"]) is bool and type(value["ump_consent_status"]) is int
            and -1 <= value["ump_consent_status"] <= 3 and type(value["ump_error_code"]) is int
            and -1 <= value["ump_error_code"] <= 100, "VQ_AD_RUN_UMP_OBSERVATION")
    if value["ump_update_succeeded"]:
        require(value["ump_consent_status"] >= 0 and value["ump_error_code"] == -1, "VQ_AD_RUN_UMP_CONTRADICTION")
    ump_signal_evidence(value["ump_signals"], value["ump_update_succeeded"])
    sdk_diagnostic_evidence(value["sdk_diagnostics"])
    require(value["sdk_diagnostics"]["load"]["observation_status"] != "failed", "VQ_AD_RUN_SDK_LOAD_CONTRADICTION")
    return value


def read_json(path):
    require(path.is_file() and 0 < path.stat().st_size <= 32768, "VQ_AD_RUN_EVIDENCE_MISSING")
    try:
        return json.loads(path.read_text())
    except (ValueError, OSError):
        raise CheckFailed("VQ_AD_RUN_EVIDENCE_JSON") from None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--lane", choices=LANES, required=True)
    parser.add_argument("--artifact", type=Path, required=True)
    parser.add_argument("--test-apk", type=Path, required=True)
    parser.add_argument("--sdk", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--installed", action="store_true", help="Use only the hash-matching APK from the startup gate")
    args = parser.parse_args()
    os.umask(0o077)
    require(not args.output.exists(), "VQ_AD_RUN_NEW_OUTPUT_REQUIRED")
    args.output.mkdir(parents=True)
    report = {"source_commit": os.environ.get("GITHUB_SHA", "local"), "lane": args.lane, "passed": False,
              "real_sdk_demo_display_verified": False, "existing_member_no_ad_privacy_verified": False,
              "product_ad_display_verified": False, "publisher_cmp_message_verified": False,
              "second_account_switch_verified": False, "purchase_lifecycle_verified": False,
              "production_ads_enabled": False, "store_uploaded": False}
    owned = False
    private = tempfile.TemporaryDirectory(prefix="vq-ad-acceptance-", dir=os.environ.get("RUNNER_TEMP"))
    private_path = Path(private.name)
    failure = None
    sdk_logcat_nonce = None
    try:
        if args.lane == "member":
            require(os.environ.get("GITHUB_REF") == "refs/heads/main", "VQ_AD_RUN_MEMBER_MAIN_ONLY")
        receipt = read_json(args.artifact / "test-ads-build-receipt.json")
        apk = args.artifact / APK_NAME
        fields = receipt.get("compiled_debug_constants", {})
        require(receipt.get("application_id") == APP_ID and receipt.get("version_code") == 10000
                and receipt.get("admob_app_id") == DEMO_APP_ID and fields.get("VQ_ADS_MODE") == "test"
                and fields.get("VQ_ADS_ENABLED") is True and fields.get("VQ_ADMOB_INTERSTITIAL_ID") == DEMO_UNIT_ID
                and fields.get("VQ_PRODUCTION_PURCHASES") is False and fields.get("VQ_LICENSE_TEST_PURCHASES") is False,
                "VQ_AD_RUN_DEMO_BUILD_REQUIRED")
        require(re.fullmatch("[0-9a-f]{40}", receipt.get("source_commit", ""))
                and receipt["source_commit"] == command(["git", "-C", ROOT, "rev-parse", "HEAD"])[1].strip(), "VQ_AD_RUN_SOURCE_MISMATCH")
        require(apk.is_file() and digest(apk) == receipt.get("apk", {}).get("sha256"), "VQ_AD_RUN_APK_HASH")
        require(args.test_apk.is_file(), "VQ_AD_RUN_TEST_APK_MISSING")
        report.update({"source_commit": receipt["source_commit"], "apk_sha256": digest(apk), "test_apk_sha256": digest(args.test_apk)})
        analyzer = args.sdk / "cmdline-tools/latest/bin/apkanalyzer"
        manifest = ET.fromstring(command([analyzer, "manifest", "print", args.test_apk])[1])
        namespace = "{http://schemas.android.com/apk/res/android}"
        entries = manifest.findall("instrumentation")
        require(manifest.get("package") == APP_ID + ".test" and len(entries) == 1
                and entries[0].get(namespace + "targetPackage") == APP_ID
                and entries[0].get(namespace + "name") == "androidx.test.runner.AndroidJUnitRunner", "VQ_AD_RUN_TEST_APK_TARGET")
        signature = command([args.sdk / "build-tools/37.0.0/apksigner", "verify", "--verbose", "--print-certs", args.test_apk])[1]
        check_signature(signature, receipt["signing"]["certificate_sha256"])
        require(adb("shell", "getprop", "ro.kernel.qemu")[1].strip() == "1", "VQ_AD_RUN_DEDICATED_EMULATOR_REQUIRED")
        code, current = adb("shell", "pm", "path", APP_ID, allow_failure=True)
        if not args.installed:
            require(not current.strip(), "VQ_AD_RUN_FRESH_EMULATOR_REQUIRED")
            adb("install", str(apk)); owned = True
        else:
            require(code == 0 and current.strip(), "VQ_AD_RUN_INSTALL_MISSING")
        def same_apk():
            path = adb("shell", "pm", "path", APP_ID)[1].strip()
            require(re.fullmatch(r"package:/data/app/[A-Za-z0-9_~=/+.-]+/base\.apk", path), "VQ_AD_RUN_INSTALLED_PATH")
            target = private_path / "installed.apk"
            adb("pull", path.removeprefix("package:"), str(target))
            require(digest(target) == digest(apk), "VQ_AD_RUN_INSTALLED_HASH")
            target.unlink()
        same_apk(); owned = True
        adb("shell", "am", "force-stop", APP_ID)
        # This reset is only on the new, verified emulator test installation.
        # It never overwrites an existing Play package or manufactures rights.
        adb("shell", "pm", "clear", APP_ID)
        require(not adb("shell", "pm", "path", APP_ID + ".test", allow_failure=True)[1].strip(), "VQ_AD_RUN_FRESH_TEST_PACKAGE_REQUIRED")
        adb("install", str(args.test_apk))
        if args.lane == "member":
            email, password = os.environ.pop("VQ_QA_EMAIL", ""), os.environ.pop("VQ_QA_PASSWORD", "")
            require("@" in email and len(email) <= 254 and "\n" not in email and "\r" not in email
                    and 0 < len(password) <= 1024, "VQ_AD_RUN_CREDENTIALS_UNAVAILABLE")
            payload = json.dumps({"email": email, "password": password}).encode()
            adb("shell", "-T", "run-as " + APP_ID + " sh -c 'umask 077; mkdir -p files; cat > files/qa-ad-credentials.json'", payload=payload)
            del email, password, payload
        else:
            require(not os.environ.get("VQ_QA_EMAIL") and not os.environ.get("VQ_QA_PASSWORD"), "VQ_AD_RUN_SDK_NO_CREDENTIALS")
        java_name, methods, remote = LANES[args.lane]
        source = (ROOT / "mobile/native/android" / (java_name + ".java")).read_text()
        tags = set(re.findall(r'"(VQ_AD_(?:QA|SDK)_[A-Z0-9_]+)"', source))
        for method in methods:
            adb("shell", "am", "force-stop", APP_ID)
            diagnostic_args = []
            if args.lane == "sdk":
                sdk_logcat_nonce = uuid.uuid4().hex
                diagnostic_args = ["-e", "vqSdkLogcatNonce", sdk_logcat_nonce]
            code, raw = adb("shell", "am", "instrument", "-w", "-r", "-e", "class", APP_ID + "." + java_name + "#" + method,
                            *diagnostic_args, RUNNER, timeout=360, allow_failure=True)
            (private_path / (method + ".log")).write_text(raw)
            phase_result(raw, APP_ID + "." + java_name, method, tags)
            require(code == 0, "VQ_AD_RUN_INSTRUMENT_EXIT")
        same_apk()
        pulled = private_path / "evidence"
        pulled.mkdir()
        adb("pull", "/sdcard/Android/data/" + APP_ID + "/files/" + remote + "/.", str(pulled))
        if args.lane == "member":
            report["observations"] = member_evidence(read_json(pulled / "first.json"), read_json(pulled / "cold.json"))
            report["existing_member_no_ad_privacy_verified"] = True
        else:
            report["observations"] = sdk_evidence(read_json(pulled / "sdk.json"))
            png = pulled / "google-demo-interstitial.png"
            require(png.is_file() and 1024 < png.stat().st_size <= 8_000_000 and png.read_bytes()[:8] == b"\x89PNG\r\n\x1a\n", "VQ_AD_RUN_SDK_SCREENSHOT")
            shutil.copyfile(png, args.output / png.name)
            report["screenshot_sha256"] = digest(png)
            report["real_sdk_demo_display_verified"] = True
        report["installed_apk_hash_verified"] = True
        report["passed"] = True
    except CheckFailed as error:
        failure = str(error)
    except Exception:
        failure = "VQ_AD_RUN_UNEXPECTED_FAILURE"
    finally:
        os.environ.pop("VQ_QA_EMAIL", None); os.environ.pop("VQ_QA_PASSWORD", None)
        if owned and args.lane == "member":
            try:
                diagnostic = private_path / "member-rights-diagnostic.json"
                adb("pull", "/sdcard/Android/data/" + APP_ID + "/files/ad-privacy-evidence/rights-diagnostic.json", str(diagnostic))
                report["member_diagnostic"] = member_diagnostic(read_json(diagnostic))
            except Exception:
                report["member_diagnostic_status"] = "unavailable_or_rejected"
        if failure and owned and args.lane == "sdk":
            report["sdk_logcat"] = sdk_failure_logcat(args.lane, failure, sdk_logcat_nonce)
            try:
                diagnostic = private_path / "sdk-failure.json"
                adb("pull", "/sdcard/Android/data/" + APP_ID + "/files/sdk-ad-evidence/sdk.json", str(diagnostic))
                value = read_json(diagnostic)
                stages = {"signed_out_preflight", "ump_probe", "initialize", "load", "show", "dismiss", "complete"}
                if value.get("stage") in stages:
                    safe = {"stage": value["stage"]}
                    for key in ("load_error_code", "show_error_code", "ump_error_code", "ump_consent_status"):
                        if type(value.get(key)) is int and -1 <= value[key] <= 100:
                            safe[key] = value[key]
                    if type(value.get("ump_update_succeeded")) is bool:
                        safe["ump_signals"] = ump_signal_evidence(value.get("ump_signals"), value["ump_update_succeeded"])
                        safe["ump_update_succeeded"] = value["ump_update_succeeded"]
                    if "sdk_diagnostics" in value:
                        try:
                            safe["sdk_diagnostics"] = sdk_diagnostic_evidence(value["sdk_diagnostics"])
                        except CheckFailed:
                            safe["sdk_diagnostics_status"] = "unavailable_or_rejected"
                    report["sdk_diagnostic"] = safe
            except Exception:
                pass
        if owned:
            try:
                adb("shell", "am", "force-stop", APP_ID, allow_failure=True)
                adb("shell", "pm", "clear", APP_ID, allow_failure=True)
            except CheckFailed:
                pass
        private.cleanup()
        report["failure_code"] = failure
        (args.output / "acceptance.json").write_text(json.dumps(report, indent=2) + "\n")
        sums = [digest(path) + "  " + path.name for path in sorted(args.output.iterdir()) if path.is_file()]
        (args.output / "SHA256SUMS.txt").write_text("\n".join(sums) + "\n")
    print("Advertising " + args.lane + " acceptance: " + ("passed" if report["passed"] else failure or "failed"))
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
