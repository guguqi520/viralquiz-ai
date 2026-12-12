#!/usr/bin/env python3
"""Prepare private Google Play configuration in the owner's Cloud Shell home.

Creates at most one API service-account key and stable HMAC/AES values. Nothing
is uploaded or printed except filenames, flags and SHA-256 digests. Existing
material is validated and reused, never silently replaced. Run only in the
owner's authenticated Cloud Shell, not CI or an agent environment.
"""

import base64
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import stat
import subprocess
import sys

PROJECT = "viralquiz-517414"
PROJECT_NUMBER = "638354274936"
API_EMAIL = f"viralquiz-play-api@{PROJECT}.iam.gserviceaccount.com"
API_SUBJECT = "107864370381016665719"
PUSH_EMAIL = f"viralquiz-rtdn-push@{PROJECT}.iam.gserviceaccount.com"
PUSH_SUBJECT = "115245012404501665509"
RECONCILE_EMAIL = f"viralquiz-reconcile@{PROJECT}.iam.gserviceaccount.com"
RECONCILE_SUBJECT = "101589922537196803165"
SUBSCRIPTION = f"projects/{PROJECT}/subscriptions/viralquiz-play-rtdn-push"
KEY_ID = "play-v1"
DIRECTORY = "viralquiz-google-play-private"
OUTPUT = "viralquiz-google-play-secrets.txt"


class SetupError(Exception):
    pass


def require(condition, message):
    if not condition:
        raise SetupError(message)


def compact(value):
    return json.dumps(value, ensure_ascii=True, separators=(",", ":"))


def gcloud(*args, key_creation=False):
    env = os.environ.copy()
    env.update(CLOUDSDK_CORE_LOG_HTTP="false", CLOUDSDK_CORE_VERBOSITY="error")
    command = ["gcloud", *args, f"--project={PROJECT}", "--no-log-http", "--verbosity=error", "--quiet"]
    if not key_creation:
        command.append("--format=json")
    result = subprocess.run(command, text=True, capture_output=True, env=env, check=False)
    # Never echo gcloud output: key creation can contain privateKeyData if a
    # local debug setting changes. All diagnostics below are fixed text.
    if result.returncode:
        if key_creation:
            raise SetupError("Google key creation did not finish successfully. Keep the private directory; do not delete files or create another key. Check IAM key-creation policy and retry this same script.")
        raise SetupError("A Google metadata read failed. No failed read is treated as an absent key. Check Cloud Shell authentication and project access, then retry.")
    if key_creation:
        return None
    try:
        return json.loads(result.stdout)
    except (ValueError, TypeError):
        raise SetupError("Google returned invalid metadata; preparation stopped.") from None


def private_directory(home):
    directory = home / DIRECTORY
    try:
        directory.mkdir(mode=0o700)
    except FileExistsError:
        pass
    info = directory.lstat()
    require(stat.S_ISDIR(info.st_mode) and info.st_uid == os.getuid()
            and stat.S_IMODE(info.st_mode) == 0o700,
            "The private directory must be an owner-only real directory (mode 0700). Existing files were not changed.")
    return directory


def validate_file(info):
    require(stat.S_ISREG(info.st_mode) and info.st_uid == os.getuid()
            and stat.S_IMODE(info.st_mode) == 0o600 and info.st_nlink == 1,
            "A private file has unexpected ownership, permissions or links. Existing material was not replaced.")


def read_private(path):
    descriptor = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    with os.fdopen(descriptor, "r", encoding="utf-8") as handle:
        validate_file(os.fstat(handle.fileno()))
        value = handle.read(100001)
    require(len(value) <= 100000, "A private file is unexpectedly large.")
    return value


def write_new(path, value):
    descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
        handle.write(value)
        handle.flush()
        os.fsync(handle.fileno())
    directory_descriptor = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(directory_descriptor)
    finally:
        os.close(directory_descriptor)


def exists(path):
    # lexists also detects broken symlinks, which must never count as absent.
    return os.path.lexists(path)


def read_json(path):
    try:
        return json.loads(read_private(path))
    except (ValueError, UnicodeError):
        raise SetupError("A private file is incomplete or invalid. Keep it for recovery; no replacement key or value was generated.") from None


def user_keys():
    value = gcloud("iam", "service-accounts", "keys", "list", f"--iam-account={API_EMAIL}", "--managed-by=user")
    require(isinstance(value, list) and all(isinstance(item, dict) for item in value),
            "Unexpected key-list response; no key was created.")
    return value


def validate_credential(value, keys):
    require(isinstance(value, dict), "The local Google credential has an invalid format.")
    require(value.get("type") == "service_account" and value.get("project_id") == PROJECT
            and value.get("client_email") == API_EMAIL and value.get("client_id") == API_SUBJECT
            and value.get("token_uri") == "https://oauth2.googleapis.com/token"
            and re.fullmatch(r"[0-9a-f]{40}", str(value.get("private_key_id", ""))) is not None,
            "The local Google credential does not match the confirmed API identity.")
    pem = value.get("private_key")
    require(isinstance(pem, str) and len(pem) <= 10000
            and pem.startswith("-----BEGIN PRIVATE KEY-----\n")
            and pem.rstrip().endswith("-----END PRIVATE KEY-----"),
            "The local Google private-key format is invalid.")
    try:
        der = base64.b64decode("".join(pem.strip().splitlines()[1:-1]), validate=True)
    except ValueError:
        raise SetupError("The local Google private-key encoding is invalid.") from None
    require(len(der) >= 1000 and der[:1] == b"0", "The local Google private-key encoding is invalid.")
    require(any(item.get("name", "").rsplit("/", 1)[-1] == value["private_key_id"]
                and item.get("disabled", False) is False for item in keys),
            "The local key is not yet visible as an enabled Google key. Preserve the files and retry after propagation; do not create another key.")
    return value


def stable_state(path, prior_material_exists):
    if not exists(path):
        require(not prior_material_exists, "Stable application secrets are missing but earlier setup material exists. Recover the original private files; do not regenerate values.")
        binding = secrets.token_hex(32)
        encryption = secrets.token_hex(32)
        while encryption == binding:
            encryption = secrets.token_hex(32)
        value = {"version": 1, "projectId": PROJECT, "apiSubject": API_SUBJECT,
                 "binding": binding, "keyring": {"active": KEY_ID, "keys": {KEY_ID: encryption}}}
        write_new(path, compact(value) + "\n")
    value = read_json(path)
    require(isinstance(value, dict) and value.get("version") == 1
            and value.get("projectId") == PROJECT and value.get("apiSubject") == API_SUBJECT,
            "Existing application-secret metadata does not match this setup.")
    binding = value.get("binding")
    keyring = value.get("keyring")
    require(isinstance(binding, str) and re.fullmatch(r"[0-9a-f]{64}", binding) is not None
            and isinstance(keyring, dict) and keyring.get("active") == KEY_ID
            and isinstance(keyring.get("keys"), dict) and set(keyring["keys"]) == {KEY_ID},
            "Existing application-secret format differs. Keep the original values for recovery.")
    encryption = keyring["keys"][KEY_ID]
    require(isinstance(encryption, str) and re.fullmatch(r"[0-9a-f]{64}", encryption) is not None
            and encryption != binding, "The two independent application secrets are invalid.")
    return value


def prepare(directory):
    project = gcloud("projects", "describe", PROJECT)
    require(isinstance(project, dict) and project.get("projectId") == PROJECT
            and str(project.get("projectNumber")) == PROJECT_NUMBER
            and project.get("lifecycleState") == "ACTIVE", "The Google project identity or state differs.")
    for email, subject in ((API_EMAIL, API_SUBJECT), (PUSH_EMAIL, PUSH_SUBJECT), (RECONCILE_EMAIL, RECONCILE_SUBJECT)):
        account = gcloud("iam", "service-accounts", "describe", email)
        require(isinstance(account, dict) and account.get("email") == email
                and str(account.get("uniqueId")) == subject and account.get("disabled", False) is False,
                "A Google service-account identity or enabled state differs.")

    credential_path = directory / "google-play-service-account.json"
    state_path = directory / "symmetric-secrets.json"
    output_path = directory / OUTPUT
    attempt_path = directory / "key-creation-attempt.json"
    attempt = {"version": 1, "projectId": PROJECT, "apiSubject": API_SUBJECT, "apiEmail": API_EMAIL}
    if exists(attempt_path):
        require(read_json(attempt_path) == attempt, "An earlier key-creation attempt needs recovery. Its marker was not replaced.")
    keys = user_keys()
    if not exists(credential_path):
        require(not keys and not exists(output_path) and not exists(attempt_path),
                "A Google key, import file or earlier creation attempt exists, but its original local credential is missing. Preserve the directory and recover the earlier attempt instead of creating a replacement.")
    else:
        validate_credential(read_json(credential_path), keys)

    state = stable_state(state_path, exists(output_path) or exists(credential_path) or exists(attempt_path))
    if not exists(credential_path):
        # A failed/lost response may hide a successfully created remote key until
        # IAM propagation finishes. A durable marker prevents a second creation.
        write_new(attempt_path, compact(attempt) + "\n")
        gcloud("iam", "service-accounts", "keys", "create", str(credential_path),
               f"--iam-account={API_EMAIL}", "--key-file-type=json", key_creation=True)
        keys = user_keys()
    credential = validate_credential(read_json(credential_path), keys)
    values = {
        "GOOGLE_PLAY_SERVICE_ACCOUNT_JSON": compact(credential),
        "GOOGLE_PLAY_ACCOUNT_BINDING_SECRET": state["binding"],
        "GOOGLE_PLAY_TOKEN_KEYRING_JSON": compact(state["keyring"]),
        "GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL": PUSH_EMAIL,
        "GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_SUBJECT": PUSH_SUBJECT,
        "GOOGLE_PLAY_RTDN_SUBSCRIPTION": SUBSCRIPTION,
        "GOOGLE_PLAY_RECONCILIATION_SERVICE_ACCOUNT_EMAIL": RECONCILE_EMAIL,
        "GOOGLE_PLAY_RECONCILIATION_SERVICE_ACCOUNT_SUBJECT": RECONCILE_SUBJECT,
        "GOOGLE_PLAY_BILLING_ENABLED": "false",
        "GOOGLE_PLAY_TEST_MODE": "false",
        "GOOGLE_PLAY_RTDN_ENABLED": "true",
        "GOOGLE_PLAY_RECONCILIATION_ENABLED": "false",
        "GOOGLE_PLAY_RECONCILIATION_OIDC_ENABLED": "false",
    }
    require(all(len(value) <= 24576 and "'" not in value and "\n" not in value and "\r" not in value
                for value in values.values()), "An import value cannot be represented safely.")
    # Supabase's Name-field paste parser removes one outer quote pair without
    # decoding backslashes. JSON's escaped PEM newlines therefore stay intact.
    content = "".join(f"{name}='{value}'\n" for name, value in values.items())
    if exists(output_path):
        require(read_private(output_path) == content,
                "The existing import file differs from this setup. It was not overwritten.")
    else:
        write_new(output_path, content)
    print(json.dumps({
        "result": "PRIVATE_CONFIG_READY", "projectId": PROJECT, "apiAccount": API_EMAIL,
        "file": str(output_path), "secretCount": len(values),
        "notificationListenerEnabledOnImport": True, "paymentEnabled": False,
        "testPurchasesEnabled": False, "reconciliationEnabled": False,
        "uploadedByThisScript": False,
        "valueSha256": {name: hashlib.sha256(value.encode("utf-8")).hexdigest() for name, value in values.items()},
    }, indent=2))


def main():
    os.umask(0o077)
    directory = private_directory(Path.home())
    lock_path = directory / "prepare.lock"
    descriptor = os.open(lock_path, os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    with os.fdopen(descriptor, "r+") as lock:
        validate_file(os.fstat(lock.fileno()))
        try:
            fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise SetupError("Another preparation is running. Wait for it to finish and reuse this script.") from None
        prepare(directory)


if __name__ == "__main__":
    try:
        main()
    except SetupError as exc:
        print(f"PREPARATION STOPPED: {exc}", file=sys.stderr)
        sys.exit(1)
    except (OSError, ValueError, TypeError, AttributeError):
        print("PREPARATION STOPPED: A local file or configuration could not be validated. Preserve the private directory; no secret is printed and existing material is not replaced.", file=sys.stderr)
        sys.exit(1)
