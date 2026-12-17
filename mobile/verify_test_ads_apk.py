"""Verify the actual test-ad APK and collect a narrowly scoped emulator artifact.

The SDK tools inspect the packaged manifest, DEX constants and APK signature.
This script never installs an app, contacts a backend or requests an ad.
"""
from pathlib import Path
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import tempfile
import xml.etree.ElementTree as ET
import zipfile

ROOT = Path(__file__).resolve().parents[1]
ANDROID = "{http://schemas.android.com/apk/res/android}"
APP_ID = "com.playviralquiz.mobile"
DEMO_APP_ID = "ca-app-pub-3940256099942544~3347511713"
DEMO_UNIT_ID = "ca-app-pub-3940256099942544/1033173712"
APK_NAME = "viralquiz-test-ads-10000-debug.apk"
FORBIDDEN_PERMISSIONS = {
    "com.google.android.gms.permission.AD_ID",
    "android.permission.READ_EXTERNAL_STORAGE", "android.permission.WRITE_EXTERNAL_STORAGE",
    "android.permission.MANAGE_EXTERNAL_STORAGE", "android.permission.READ_MEDIA_IMAGES",
    "android.permission.READ_MEDIA_VIDEO", "android.permission.READ_MEDIA_AUDIO",
    "android.permission.CAMERA", "android.permission.RECORD_AUDIO",
    "android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION",
    "android.permission.SCHEDULE_EXACT_ALARM", "android.permission.USE_EXACT_ALARM",
    "android.permission.USE_FULL_SCREEN_INTENT",
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def expected_fields(variant, version):
    return {
        "APPLICATION_ID": APP_ID, "BUILD_TYPE": variant, "VERSION_CODE": 10000,
        "VERSION_NAME": version, "VQ_ADS_ENABLED": True, "VQ_ADS_MODE": "test",
        "VQ_ADMOB_INTERSTITIAL_ID": DEMO_UNIT_ID,
        "VQ_LICENSE_TEST_PURCHASES": False, "VQ_PRODUCTION_PURCHASES": False,
    }


def check_constants(source, variant, version, *, dex=False):
    """Inspect required static constants without treating source as executable code."""
    fields = expected_fields(variant, version)
    if dex:
        require(re.search(r"^\.class\b[^\n]* Lcom/playviralquiz/mobile/BuildConfig;$", source, re.M),
                "Unexpected packaged BuildConfig class")
    for name, expected in fields.items():
        if dex:
            descriptor = "Z" if isinstance(expected, bool) else "I" if isinstance(expected, int) else "Ljava/lang/String;"
            pattern = (rf"^\.field[ \t]+([^\n]*?)[ \t]+{re.escape(name)}:{re.escape(descriptor)}"
                       rf"(?:[ \t]*=[ \t]*([^\n]+))?[ \t]*$")
            declarations = list(re.finditer(pattern, source, re.M))
            require(len(declarations) == 1, f"Missing or duplicate {variant} constant: {name}")
            require({"public", "static", "final"}.issubset(declarations[0].group(1).split()),
                    "Unexpected DEX field modifiers: " + name)
            write = rf"\bsput(?:-[a-z]+)?[ \t]+[^\n]*Lcom/playviralquiz/mobile/BuildConfig;->{re.escape(name)}:{re.escape(descriptor)}(?=[ \t\r\n]|$)"
            require(not re.search(write, source), "DEX constant is assigned by executable code: " + name)
            raw = declarations[0].group(2)
            if raw is None:
                # DEX static_values may omit trailing zero/default values. An
                # existing final boolean with no initializer and no sput is false.
                # https://source.android.com/docs/core/runtime/dex-format
                require(expected is False, "Missing non-default DEX value: " + name)
                raw = "false"
        else:
            kind = "boolean" if isinstance(expected, bool) else "int" if isinstance(expected, int) else "String"
            pattern = rf"\bpublic\s+static\s+final\s+{kind}\s+{re.escape(name)}\s*=\s*([^;\n]+);"
            values = re.findall(pattern, source, re.M)
            require(len(values) == 1, f"Missing or duplicate {variant} constant: {name}")
            raw = values[0]
        raw = raw.strip()
        if isinstance(expected, bool):
            require(raw in ("true", "false"), f"Nonliteral boolean: {name}")
            actual = raw == "true"
        elif isinstance(expected, int):
            actual = int(raw, 0)
        else:
            actual = json.loads(raw)
        require(actual == expected, f"Unexpected {variant} constant: {name}")
    return fields


def check_manifest(source, version):
    root = ET.fromstring(source)
    require(root.tag == "manifest" and root.get("package") == APP_ID, "Unexpected APK package")
    require(root.get(ANDROID + "versionCode") == "10000", "Unexpected APK version code")
    require(root.get(ANDROID + "versionName") == version, "Unexpected APK version name")
    sdk = root.find("uses-sdk")
    require(sdk is not None and sdk.get(ANDROID + "minSdkVersion") == "26"
            and sdk.get(ANDROID + "targetSdkVersion") == "37", "Unexpected APK SDK range")
    app = root.find("application")
    require(app is not None, "Missing APK application")
    for key, value in {"debuggable": "true", "allowBackup": "false", "usesCleartextTraffic": "false"}.items():
        require(app.get(ANDROID + key) == value, "Unexpected application flag: " + key)
    for key, value in {
        "com.google.android.gms.ads.APPLICATION_ID": DEMO_APP_ID,
        "com.google.android.gms.ads.DELAY_APP_MEASUREMENT_INIT": "true",
    }.items():
        matches = [item for item in app.findall("meta-data") if item.get(ANDROID + "name") == key]
        require(len(matches) == 1 and matches[0].get(ANDROID + "value") == value,
                "Unexpected packaged advertising metadata: " + key)
    permissions = sorted({node.get(ANDROID + "name", "") for node in root
                          if node.tag in ("uses-permission", "uses-permission-sdk-23")})
    require("android.permission.INTERNET" in permissions, "Missing network permission")
    require(not FORBIDDEN_PERMISSIONS.intersection(permissions), "Forbidden APK permission")
    return permissions


def check_signature(report, debug_certificate_sha256):
    require(re.search(r"^Verifies\s*$", report, re.M), "APK signature did not verify")
    require(re.search(r"^Verified using v2 scheme \(APK Signature Scheme v2\): true\s*$", report, re.M),
            "Expected APK v2 signature")
    require(re.search(r"^Number of signers: 1\s*$", report, re.M), "Expected one debug signer")
    # SDK 37 labels this single-v2-signer output "V2 Signer:". Earlier
    # apksigner versions use "Signer #1". Accept only these observed formats,
    # and bind the subject and digest to the same unique certificate record.
    names = re.findall(r"^([^\r\n]+?) certificate DN:[ \t]*([^\r\n]*)$", report, re.M)
    require(len(names) == 1 and names[0][0] in ("Signer #1", "V2 Signer:")
            and 0 < len(names[0][1].strip()) <= 2048, "Expected one nonempty certificate subject")
    digests = re.findall(r"^([^\r\n]+?) certificate SHA-256 digest:[ \t]*([^\r\n]*)$", report, re.M)
    require(len(digests) == 1 and digests[0][0] == names[0][0]
            and re.fullmatch(r"[0-9a-fA-F]{64}", digests[0][1].strip())
            and digests[0][1].strip().lower() == debug_certificate_sha256,
            "APK signer differs from this runner's generated debug certificate")
    # A display name is not a trust anchor. The actual certificate must match
    # Gradle's unique app/debug config and pass APK cryptographic verification.
    return {"kind": "android_default_debug", "verified": True, "certificate_sha256": digests[0][1].strip().lower(),
            "certificate_subject": names[0][1].strip()}


def public_signature_diagnostic(report):
    # This command emits public certificate/signature metadata, never keys or
    # passwords. Keep bounded raw output so a changed SDK label is diagnosable.
    return report[:8000]


def check_signing_report(report):
    """Use the actual app debug signing configuration, not a guessed home path."""
    tasks = re.findall(r"^> Task :app:signingReport[^\n]*\n(.*?)(?=^> Task |\Z)", report, re.M | re.S)
    require(len(tasks) == 1, "Expected the app signing-report task")
    variants = re.split(r"^Variant:[ \t]*", tasks[0], flags=re.M)[1:]
    debug = [block for block in variants if block.splitlines()[0].strip() == "debug"]
    require(len(debug) == 1, "Expected one app debug signing variant")
    details = {}
    for key in ("Config", "Store", "Alias", "SHA-256"):
        values = re.findall(rf"^{re.escape(key)}:[ \t]*(.+)$", debug[0], re.M)
        require(len(values) == 1, "Missing or duplicate debug signing field: " + key)
        details[key] = values[0].strip()
    require(details["Config"] == "debug", "Unexpected debug signing configuration")
    require(details["Alias"].lower() == "androiddebugkey", "Unexpected debug signing alias")
    require(Path(details["Store"]).is_absolute() and Path(details["Store"]).name == "debug.keystore",
            "Unexpected debug signing store")
    require(re.fullmatch(r"(?:[0-9a-fA-F]{2}:){31}[0-9a-fA-F]{2}", details["SHA-256"]),
            "Missing verified debug signing fingerprint")
    return {"variant": "debug", "configuration": details["Config"], "alias": details["Alias"],
            "store": details["Store"], "certificate_sha256": details["SHA-256"].replace(":", "").lower()}


def check_provenance(source_sha, pr_head_sha, run_id, run_attempt, checked_out_sha, source_event='pull_request'):
    require(re.fullmatch(r"[0-9a-f]{40}", source_sha or ""), "Invalid source SHA")
    require(source_event in ("pull_request", "workflow_dispatch"), "Invalid source event")
    if source_event == "pull_request":
        require(re.fullmatch(r"[0-9a-f]{40}", pr_head_sha or ""), "Invalid PR head SHA")
    else:
        require(not pr_head_sha, "Manual runs must not claim a PR head SHA")
    require(source_sha == checked_out_sha, "Checked-out source does not match the workflow SHA")
    require(re.fullmatch(r"[1-9][0-9]*", run_id or ""), "Invalid workflow run ID")
    require(re.fullmatch(r"[1-9][0-9]*", run_attempt or ""), "Invalid workflow attempt")
    return {"source_commit": source_sha, "source_event": source_event, "pull_request_head": pr_head_sha or None,
            "workflow_run_id": run_id, "workflow_run_attempt": int(run_attempt)}


def command(args):
    result = subprocess.run([str(item) for item in args], capture_output=True, timeout=90)
    if result.returncode != 0:
        # These commands receive no passwords or account credentials. Preserve a
        # bounded SDK error so a failed verification can be diagnosed from CI.
        detail = (result.stderr or result.stdout).decode("utf-8", errors="replace").strip()[:1500]
        raise ValueError(f"Verification command failed: {Path(str(args[0])).name} ({result.returncode}): {detail}")
    return result.stdout.decode("utf-8")


def write_artifact(output, apk, evidence, receipt):
    """Publish a fresh evidence directory only after every check has succeeded."""
    require(not output.exists(), "Refusing to mix an artifact with a previous attempt")
    require(apk.is_file() and apk.stat().st_size > 0, "Missing APK")
    apk_hash = hashlib.sha256(apk.read_bytes()).hexdigest()
    receipt = {**receipt, "apk": {"name": APK_NAME, "sha256": apk_hash, "size_bytes": apk.stat().st_size}}
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="vq-test-ads-", dir=output.parent) as temporary:
        staged = Path(temporary) / "artifact"
        staged.mkdir()
        shutil.copyfile(apk, staged / APK_NAME)
        for name, text in evidence.items():
            require(Path(name).name == name, "Invalid evidence filename")
            (staged / name).write_text(text, encoding="utf-8")
        (staged / "test-ads-build-receipt.json").write_text(json.dumps(receipt, indent=2) + "\n")
        checksums = [f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}\n"
                     for path in sorted(staged.iterdir())]
        (staged / "SHA256SUMS.txt").write_text("".join(checksums))
        staged.rename(output)
    return receipt


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--android", type=Path, required=True)
    parser.add_argument("--sdk", type=Path, required=True)
    parser.add_argument("--source-sha", required=True)
    parser.add_argument("--source-event", choices=("pull_request", "workflow_dispatch"), default="pull_request")
    parser.add_argument("--pr-head-sha", default="")
    parser.add_argument("--run-id", required=True)
    parser.add_argument("--run-attempt", required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    provenance = check_provenance(args.source_sha, args.pr_head_sha, args.run_id, args.run_attempt,
                                 command(["git", "-C", ROOT, "rev-parse", "HEAD"]).strip(), args.source_event)
    require(not args.output.exists(), "Artifact output must be new")
    android = args.android.resolve()
    apk = android / "app/build/outputs/apk/debug/app-debug.apk"
    require(apk.is_file(), "Missing compiled debug APK")
    with zipfile.ZipFile(apk) as archive:
        require({"AndroidManifest.xml", "classes.dex", "assets/public/index.html"}.issubset(archive.namelist()),
                "Incomplete Android APK")
    version = json.loads((ROOT / "mobile/package.json").read_text())["version"]
    require(re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version), "Unexpected source version")
    evidence = {}
    for variant in ("debug", "release"):
        configs = [path for path in (android / "app/build/generated").rglob("BuildConfig.java")
                   if variant in path.parts and path.as_posix().endswith("/com/playviralquiz/mobile/BuildConfig.java")]
        require(len(configs) == 1, "Expected one generated " + variant + " BuildConfig")
        source = configs[0].read_text()
        check_constants(source, variant, version)
        evidence[variant + "-BuildConfig.java"] = source
    analyzer = args.sdk / "cmdline-tools/latest/bin/apkanalyzer"
    signer = args.sdk / "build-tools/37.0.0/apksigner"
    manifest = command([analyzer, "manifest", "print", apk])
    manifest_root = ET.fromstring(manifest)
    manifest_app = manifest_root.find("application")
    print(json.dumps({"stage": "apk_public_manifest", "package": manifest_root.get("package"),
                      "version_code": manifest_root.get(ANDROID + "versionCode"),
                      "application_flags": dict(manifest_app.attrib) if manifest_app is not None else None,
                      "admob_metadata": [dict(node.attrib) for node in manifest_root.findall("application/meta-data")
                                         if node.get(ANDROID + "name", "").startswith("com.google.android.gms.ads.")]})[:6000])
    permissions = check_manifest(manifest, version)
    dex = command([analyzer, "dex", "code", "--class", APP_ID + ".BuildConfig", apk])
    fields = check_constants(dex, "debug", version, dex=True)
    signature = command([signer, "verify", "--verbose", "--print-certs", apk])
    print(json.dumps({"stage": "apk_public_signature", "report": public_signature_diagnostic(signature)}))
    # Ask Gradle for the configuration that signed this app. This avoids guessing
    # an AGP/runner keystore location, exports no key and compares independent
    # configured-certificate evidence with cryptographic verification of the APK.
    signing_report = command([android / "gradlew", "--no-daemon", "--console=plain", "--project-dir", android,
                              ":app:signingReport", "-PviralquizAdsMode=test", "-PviralquizEnableProductionAds=false",
                              "-PviralquizLicenseTestPurchases=false", "-PviralquizProductionPurchases=false",
                              "-PviralquizSignRelease=false", "-PviralquizVersionCode=10000"])
    signing_config = check_signing_report(signing_report)
    print(json.dumps({"stage": "apk_public_debug_signing_config", **signing_config})[:6000])
    signing = check_signature(signature, signing_config["certificate_sha256"])
    evidence.update({"debug-manifest.xml": manifest, "debug-BuildConfig.smali": dex,
                     "debug-signature.txt": signature,
                     "debug-signing-config.json": json.dumps(signing_config, indent=2) + "\n",
                     "README.md": (ROOT / "mobile/ANDROID_TEST_ADS_APK.md").read_text()})
    receipt = {"phase": "verified_test_ads_debug_apk", **provenance,
               "application_id": APP_ID, "version_code": 10000, "version_name": version,
               "compiled_debug_constants": fields, "admob_app_id": DEMO_APP_ID,
               "permissions": permissions, "signing": signing,
               "production_ads_enabled": False, "production_purchases_enabled": False,
               "license_test_purchases_enabled": False, "entitlement_verification_required": True,
               "installation_scope": "dedicated_emulator_only", "not_a_10020_update": True,
               "device_install_verified": False, "cold_start_verified": False, "home_visible_verified": False,
               "ads_display_acceptance_complete": False,
               "membership_acceptance_complete": False, "store_submission_ready": False,
               "store_uploaded": False}
    result = write_artifact(args.output.resolve(), apk, evidence, receipt)
    print(json.dumps({"artifact": str(args.output), "source_commit": args.source_sha,
                      "apk": result["apk"], "device_install_verified": False}, indent=2))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, subprocess.SubprocessError, zipfile.BadZipFile, ET.ParseError) as error:
        raise SystemExit("Test-ad artifact verification failed: " + str(error)) from error
