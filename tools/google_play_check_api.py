#!/usr/bin/env python3
"""Read-only Google Play API check using the owner's existing JSON key.

No key creation, account switching, purchase/acknowledge/refund, catalog change,
or backend call. OAuth credentials and raw API responses are never printed.
Requires the official google-auth library and requests in the owner's Python.
"""
import argparse
import datetime as dt
import json
import logging
import os
from pathlib import Path
import stat
import sys
import time

PROJECT = "viralquiz-517414"
EMAIL = f"viralquiz-play-api@{PROJECT}.iam.gserviceaccount.com"
SUBJECT = "107864370381016665719"
PACKAGE = "com.playviralquiz.mobile"
OAUTH = "https://oauth2.googleapis.com/token"
API = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications/" + PACKAGE
SCOPE = "https://www.googleapis.com/auth/androidpublisher"
DEFAULT_KEY = Path.home() / "viralquiz-google-play-private" / "google-play-service-account.json"


class Stop(Exception):
    pass


def require(condition, reason):
    if not condition:
        raise Stop(reason)


def read_key(path):
    # Existing owner-only material is read as-is, never chmod'ed or regenerated.
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    with os.fdopen(fd, "r", encoding="utf-8") as stream:
        info = os.fstat(stream.fileno())
        require(stat.S_ISREG(info.st_mode) and info.st_uid == os.getuid()
                and info.st_mode & 0o077 == 0 and info.st_nlink == 1, "KEY_FILE_MUST_BE_OWNER_ONLY_REGULAR_FILE")
        raw = stream.read(100001)
        require(len(raw) <= 100000, "INVALID_KEY_FILE_SIZE")
        value = json.loads(raw)
    require(isinstance(value, dict) and value.get("type") == "service_account"
            and value.get("project_id") == PROJECT and value.get("client_email") == EMAIL
            and str(value.get("client_id")) == SUBJECT and value.get("token_uri") == OAUTH
            and value.get("universe_domain", "googleapis.com") == "googleapis.com",
            "KEY_IDENTITY_OR_ENDPOINT_MISMATCH")
    return value


def catalog_summary(value, product, option, subscription):
    require(isinstance(value, dict) and value.get("packageName") == PACKAGE
            and value.get("productId") == product, "CATALOG_IDENTITY_MISMATCH")
    entries = value.get("basePlans" if subscription else "purchaseOptions")
    key = "basePlanId" if subscription else "purchaseOptionId"
    require(isinstance(entries, list), "INVALID_CATALOG_OPTIONS")
    found = [x for x in entries if isinstance(x, dict) and x.get(key) == option]
    require(len(found) == 1, "REVIEWED_CATALOG_OPTION_MISSING_OR_AMBIGUOUS")
    entry = found[0]
    require(entry.get("state") == "ACTIVE", "REVIEWED_CATALOG_OPTION_NOT_ACTIVE")
    if subscription:
        duration = "P1M" if option == "monthly" else "P1Y"
        require(isinstance(entry.get("autoRenewingBasePlanType"), dict)
                and entry["autoRenewingBasePlanType"].get("billingPeriodDuration") == duration
                and not entry.get("prepaidBasePlanType") and not entry.get("installmentsBasePlanType"),
                "UNEXPECTED_SUBSCRIPTION_PLAN_TYPE_OR_DURATION")
    else:
        require(isinstance(entry.get("buyOption"), dict) and not entry.get("rentOption"), "UNEXPECTED_ONE_TIME_OPTION_TYPE")
    return {"productId": product, key: option, "state": "ACTIVE"}


def main(path):
    logging.disable(logging.CRITICAL)
    try:
        import requests
        from google.auth.transport.requests import Request
        from google.oauth2 import service_account
    except ImportError:
        raise Stop("PYTHON_DEPENDENCY_MISSING: use an environment with official google-auth and requests; no package installed by this script.") from None
    value = read_key(path)

    class FixedSession(requests.Session):
        def __init__(self):
            super().__init__()
            self.trust_env = False

        def request(self, method, url, **kwargs):
            require((method.upper() == "POST" and url == OAUTH)
                    or (method.upper() == "GET" and url.startswith(API + "/")), "UNEXPECTED_NETWORK_OPERATION")
            kwargs["allow_redirects"] = False
            kwargs["timeout"] = (10, 30)
            return super().request(method, url, **kwargs)

    with FixedSession() as session:
        credentials = service_account.Credentials.from_service_account_info(value, scopes=[SCOPE])
        try:
            credentials.refresh(Request(session=session))
        except Exception:
            raise Stop("GOOGLE_OAUTH_CHECK_FAILED; inspect existing key validity locally, without pasting its content.") from None

        def get(path, params=None):
            response = session.get(API + path, params=params,
                headers={"Authorization": "Bearer " + credentials.token, "Accept": "application/json"}, stream=True)
            with response:
                require(response.status_code == 200, "GOOGLE_PLAY_READ_FAILED_HTTP_" + str(response.status_code))
                raw = bytearray()
                for chunk in response.iter_content(chunk_size=16384):
                    raw.extend(chunk)
                    require(len(raw) <= 1_048_576, "GOOGLE_PLAY_RESPONSE_TOO_LARGE")
                data = json.loads(raw)
                require(isinstance(data, dict), "INVALID_GOOGLE_PLAY_RESPONSE")
                return data

        catalog = []
        for product, option in (("general_premium_monthly_google", "monthly"), ("general_premium_annual_google", "annual")):
            catalog.append(catalog_summary(get("/subscriptions/" + product), product, option, True))
        product = "general_pass_3d_google"
        catalog.append(catalog_summary(get("/oneTimeProducts/" + product), product, "three-day", False))
        now = int(time.time() * 1000)
        result = get("/purchases/voidedpurchases", {
            "startTime": str(now - 30 * 86400000 + 300000), "endTime": str(now - 30000),
            "type": "1", "includeQuantityBasedPartialRefund": "true", "pageSelection.maxResults": "1"})
        entries = result.get("voidedPurchases", [])
        pagination = result.get("tokenPagination", {})
        require(isinstance(entries, list) and len(entries) <= 1 and isinstance(pagination, dict), "INVALID_VOIDED_LIST_RESPONSE")
        print(json.dumps({"status": "PLAY_API_READ_ONLY_CHECK_PASSED", "project": PROJECT,
            "serviceAccount": EMAIL, "subject": SUBJECT, "package": PACKAGE,
            "checkedAt": dt.datetime.now(dt.timezone.utc).isoformat(), "catalog": catalog,
            "voidedListReadable": True, "voidedSampleCount": len(entries),
            "voidedHasMore": bool(pagination.get("nextPageToken")),
            "fullReconciliationPerformed": False, "purchaseLifecycleVerified": False,
            "resourceMutationPerformed": False}, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--key-file", type=Path, default=DEFAULT_KEY,
        help="Path to the existing owner-only Play API JSON; content is never printed.")
    args = parser.parse_args()
    try:
        main(args.key_file)
    except Stop as error:
        print("READ_ONLY_CHECK_STOPPED: " + str(error), file=sys.stderr)
        sys.exit(2)
    except (KeyboardInterrupt, Exception):
        print("READ_ONLY_CHECK_STOPPED: local input, dependency, or network failed; no diagnostic payload is printed.", file=sys.stderr)
        sys.exit(2)
