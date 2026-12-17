"""Offline consistency check only. Never build, sign, request ads or grant approval.

Use --plan-stdin with a private JSON object. Without it the expected mode is disabled.
Optionally check the unmodified android-signed-release artifact ZIP against its
independently obtained GitHub digest and reviewed main commit. See docs/android-admob-candidate.md.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import sys
import xml.etree.ElementTree as ET
import zipfile
import zlib

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = "com.playviralquiz.mobile"
ANDROID = "{http://schemas.android.com/apk/res/android}"
DEMO = "3940256099942544"
INFO = "viralquiz-build-info.json"
CONFIG = "release-BuildConfig.java"
MANIFEST = "release-manifest.xml"
SUMS = "SHA256SUMS.txt"


class Mismatch(Exception):
    """Only fixed codes may reach stdout."""


def require(condition, code):
    if not condition:
        raise Mismatch(code)


def unique_object(items):
    obj = dict(items)
    require(len(obj) == len(items), "duplicate_field")
    return obj


def parse_plan(raw, app_ads):
    cfg = json.loads(raw, object_pairs_hook=unique_object)
    require(isinstance(cfg, dict), "plan")
    mode = cfg.get("viralquizAdsMode", "disabled")
    approved = cfg.get("viralquizEnableProductionAds", False)
    flags = {"viralquizAdsMode", "viralquizEnableProductionAds"}
    if mode == "disabled":
        require(approved is False and set(cfg) <= flags, "disabled_conflict")
        return mode, "", ""
    require(mode == "production" and approved is True, "production_not_approved")
    require(set(cfg) == flags | {"viralquizAdMobAppId", "viralquizAdMobInterstitialId"}, "plan_fields")
    app, unit = cfg["viralquizAdMobAppId"], cfg["viralquizAdMobInterstitialId"]
    require(isinstance(app, str) and isinstance(unit, str), "id_format")
    app_match = re.fullmatch(r"ca-app-pub-([0-9]{16})~[0-9]{10}", app)
    unit_match = re.fullmatch(r"ca-app-pub-([0-9]{16})/[0-9]{10}", unit)
    require(app_match and unit_match, "id_format")
    publisher = app_match[1]
    require(publisher == unit_match[1] and publisher != DEMO, "publisher")
    sellers = set()
    for line in app_ads.read_text(encoding="utf-8").splitlines():
        fields = [s.strip() for s in line.partition("#")[0].split(",")]
        if len(fields) == 4 and fields[0].lower() == "google.com" and fields[2:] == ["DIRECT", "f08c47fec0942fa0"]:
            sellers.add(fields[1])
    require("pub-" + publisher in sellers, "app_ads_publisher")
    return mode, app, unit


def check_compiled(plan, info, source, xml):
    mode, app_id, unit = plan
    code, version = info.get("version_code"), info.get("version_name")
    require(type(code) is int and 0 < code < 10**9 and isinstance(version, str)
            and re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+(?:-license-test)?", version), "version")
    fields = {
        "APPLICATION_ID": PACKAGE, "BUILD_TYPE": "release", "DEBUG": False,
        "VERSION_CODE": code, "VERSION_NAME": version, "VQ_ADS_ENABLED": mode == "production",
        "VQ_ADS_MODE": mode, "VQ_ADMOB_INTERSTITIAL_ID": unit,
    }
    # Inspect generated Java literals only. Never compile or execute artifact code.
    source = re.sub(r"/\*.*?\*/|//[^\n]*", "", source, flags=re.S)
    require(re.search(r"^package com\.playviralquiz\.mobile;\s*$", source, re.M), "package")
    for name, expected in fields.items():
        kind = {bool: "boolean", int: "int", str: "String"}[type(expected)]
        pattern = rf"^\s*public static final {kind} {name}\s*=\s*([^;\n]+);\s*$"
        values = re.findall(pattern, source, re.M)
        require(len(re.findall(rf"\b{name}\s*=", source)) == 1 and len(values) == 1
                and values[0].strip() == json.dumps(expected), "build_config_" + name)
    require("<!DOCTYPE" not in xml, "manifest_format")
    root = ET.fromstring(xml)
    require(root.tag == "manifest" and root.get("package") == PACKAGE
            and root.get(ANDROID + "versionCode") == str(code)
            and root.get(ANDROID + "versionName") == version, "manifest_identity")
    require(len(root.findall("application")) == 1, "application")
    app = root.find("application")
    require(app.get(ANDROID + "debuggable", "false") == "false"
            and app.get(ANDROID + "allowBackup") == "false"
            and app.get(ANDROID + "usesCleartextTraffic") == "false", "release_flags")
    require(not any(p.tag.startswith("uses-permission") and p.get(ANDROID + "name")
                    == "com.google.android.gms.permission.AD_ID" for p in root), "ad_id_permission")
    for key, wanted in (("APPLICATION_ID", app_id), ("DELAY_APP_MEASUREMENT_INIT", "true")):
        entries = [p for p in app.findall("meta-data")
                   if p.get(ANDROID + "name") == "com.google.android.gms.ads." + key]
        require(len(entries) == 1 and entries[0].get(ANDROID + "value") == wanted
                and ANDROID + "resource" not in entries[0].attrib, "manifest_" + key)


def sha256(stream):
    digest = hashlib.sha256()
    for chunk in iter(lambda: stream.read(1024 * 1024), b""):
        digest.update(chunk)
    return digest.hexdigest()


def check_candidate(plan, path, digest, commit):
    require(re.fullmatch(r"[0-9a-f]{40}", commit or "") and path is not None
            and re.fullmatch(r"(?:sha256:)?[0-9a-f]{64}", digest or ""), "candidate_inputs")
    with path.open("rb") as src:
        require(sha256(src) == digest.removeprefix("sha256:"), "artifact_digest")
        with zipfile.ZipFile(src) as archive:
            names = archive.namelist()
            require(len(names) == 5 and len(set(names)) == 5
                    and {INFO, CONFIG, MANIFEST, SUMS} <= set(names), "artifact_layout")
            bundle = next(n for n in names if n not in {INFO, CONFIG, MANIFEST, SUMS})
            require(re.fullmatch(r"viralquiz-[a-z0-9.-]+-signed\.aab", bundle), "bundle_name")
            require(all(0 < f.file_size <= (512 if f.filename == bundle else 2) * 1024**2
                        for f in archive.infolist()), "artifact_size")
            sums = archive.read(SUMS).decode("utf-8").splitlines()
            require(len(sums) == 4, "checksum_list")
            hashes = {}
            for name in (INFO, MANIFEST, CONFIG, bundle):
                with archive.open(name) as f:
                    hashes[name] = sha256(f)
                require(f"{hashes[name]}  {name}" in sums, "artifact_checksum")
            info = json.loads(archive.read(INFO), object_pairs_hook=unique_object)
            require(isinstance(info, dict) and info.get("source_commit") == commit
                    and info.get("application_id") == PACKAGE and info.get("source_ref") == "refs/heads/main"
                    and info.get("phase") == "verified_compiled_artifact"
                    and info.get("workflow_event") == "workflow_dispatch"
                    and info.get("signing") == "signed-existing-upload-key"
                    and info.get("store_submission_ready") is False
                    and info.get("store_uploaded") is False, "candidate_metadata")
            require(info.get("signed_bundle") == {"name": bundle, "sha256": hashes[bundle],
                    "size_bytes": archive.getinfo(bundle).file_size}, "bundle_metadata")
            check_compiled(plan, info, archive.read(CONFIG).decode(), archive.read(MANIFEST).decode())


class PrivateParser(argparse.ArgumentParser):
    def error(self, message):
        self.exit(2, '{"match": false, "reason": "arguments"}\n')


def main(argv=None):
    parser = PrivateParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--plan-stdin", action="store_true")
    parser.add_argument("--app-ads", type=Path, default=ROOT / "app-ads.txt")
    parser.add_argument("--candidate", type=Path)
    parser.add_argument("--artifact-sha256")
    parser.add_argument("--commit")
    args = parser.parse_args(argv)
    try:
        plan = parse_plan(sys.stdin.read() if args.plan_stdin else "{}", args.app_ads)
        if any(v is not None for v in (args.candidate, args.artifact_sha256, args.commit)):
            check_candidate(plan, args.candidate, args.artifact_sha256, args.commit)
    except Mismatch as exc:
        print(json.dumps({"match": False, "reason": str(exc)}))
        return 1
    except (ValueError, OSError, RuntimeError, LookupError, ET.ParseError, zipfile.BadZipFile, zlib.error, EOFError):
        print(json.dumps({"match": False, "reason": "invalid_input"}))
        return 1
    print(json.dumps({"match": True, "expected_mode": plan[0],
                      "scope": "candidate_metadata" if args.candidate else "plan_only",
                      "release_approved_by_tool": False, "live_ads_verified": False}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
