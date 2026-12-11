"""Inspect a real unsigned iOS device archive without signing, exporting or uploading."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import plistlib
import re
import subprocess

import prepare_ios_distribution as distribution


def regular_inside(path: Path, parent: Path) -> Path:
    if path.is_symlink() or not path.is_file() or not path.resolve().is_relative_to(parent.resolve()):
        raise ValueError("Expected a regular archive file inside the app bundle")
    return path


def manifest_inventory(app: Path) -> dict:
    rows = []
    keys = {"NSPrivacyTracking", "NSPrivacyTrackingDomains", "NSPrivacyCollectedDataTypes", "NSPrivacyAccessedAPITypes"}
    for path in sorted(app.rglob("PrivacyInfo.xcprivacy")):
        regular_inside(path, app)
        values = plistlib.loads(path.read_bytes())
        if (not isinstance(values, dict) or set(values) - keys or
                type(values.get("NSPrivacyTracking", False)) is not bool or
                any(not isinstance(values.get(key, []), list) for key in keys - {"NSPrivacyTracking"})):
            raise ValueError("Unexpected privacy manifest structure in the actual archive")
        rows.append({"path": path.relative_to(app).as_posix(), "sha256": distribution.file_sha(path), "declarations": values})
    if not any("Capacitor" in row["path"] for row in rows):
        raise ValueError("Expected locked Capacitor SDK privacy manifest was not archived")
    return {"app_manifest_present": any(row["path"] == "PrivacyInfo.xcprivacy" for row in rows),
            "manifests": rows, "final_first_party_privacy_review_complete": False}


def inspect_structure(archive: Path, preparation: dict) -> tuple[Path, dict]:
    archive = archive.resolve()
    archive_info = plistlib.loads(regular_inside(archive / "Info.plist", archive).read_bytes())
    relative = archive_info.get("ApplicationProperties", {}).get("ApplicationPath")
    if not isinstance(relative, str) or not re.fullmatch(r"Applications/[^/]+\.app", relative):
        raise ValueError("Unexpected archive application path")
    app = archive / "Products" / relative
    if app.is_symlink() or not app.is_dir() or not app.resolve().is_relative_to(archive):
        raise ValueError("Archive app is not a local device bundle")
    info = plistlib.loads(regular_inside(app / "Info.plist", app).read_bytes())
    if (info.get("CFBundleIdentifier") != distribution.BUNDLE_ID or
            info.get("CFBundleShortVersionString") != preparation.get("version") or
            info.get("CFBundleVersion") != preparation.get("build_number") or
            info.get("CFBundleSupportedPlatforms") != ["iPhoneOS"] or
            info.get("DTPlatformName") != "iphoneos" or
            set(info.get("UIDeviceFamily", [])) != {1, 2}):
        raise ValueError("Actual archive identity, version or device platform differs")
    minimum = info.get("MinimumOSVersion", "")
    if not re.fullmatch(r"\d+(?:\.\d+){0,2}", minimum) or tuple(map(int, minimum.split("."))) < (16,):
        raise ValueError("Unexpected iOS deployment target")
    ats = info.get("NSAppTransportSecurity", {})
    if (not isinstance(ats, dict) or ats.get("NSAllowsArbitraryLoads") is True or
            ats.get("NSAllowsArbitraryLoadsInWebContent") is True or ats.get("NSExceptionDomains")):
        raise ValueError("Archived transport-security exceptions differ from the prepared boundary")
    if info.get("UIFileSharingEnabled") is not False:
        raise ValueError("Unexpected app file-sharing access")
    if set(info.get("CFBundleLocalizations", [])) != set(distribution.prepare_ios.LOCALES):
        raise ValueError("Archived locale declarations differ from the shared app")
    for key in ("CFBundleIcons", "CFBundleIcons~ipad"):
        if info.get(key, {}).get("CFBundlePrimaryIcon", {}).get("CFBundleIconName") != "AppIcon":
            raise ValueError("Compiled iPhone/iPad app icon is missing")
    executable = info.get("CFBundleExecutable")
    if not isinstance(executable, str) or not re.fullmatch(r"[A-Za-z0-9_.-]+", executable):
        raise ValueError("Unexpected app executable")
    regular_inside(app / executable, app)
    regular_inside(app / "Assets.car", app)
    native = json.loads(regular_inside(app / "public/native-build.json", app).read_text())
    if (native.get("status") != distribution.STATUS or
            native.get("source_commit") != preparation.get("source_commit") or
            native.get("version") != preparation.get("version") or
            native.get("build_number") != preparation.get("build_number") or
            native.get("app_icon_sha256") != preparation.get("icon", {}).get("sha256") or
            native.get("purchases_enabled") is not False or native.get("store_submission_ready") is not False):
        raise ValueError("Archived web bundle is not the exact prepared candidate")
    config = json.loads(regular_inside(app / "capacitor.config.json", app).read_text())
    server = config.get("server", {})
    if (config.get("appId") != distribution.BUNDLE_ID or config.get("loggingBehavior") != "none" or
            config.get("ios", {}).get("webContentsDebuggingEnabled") is not False or
            server.get("iosScheme") != "capacitor" or server.get("hostname") != "localhost" or
            "url" in server or server.get("allowNavigation", []) != [] or server.get("cleartext", False) is not False):
        raise ValueError("Archived native configuration is not the prepared local boundary")
    for name in distribution.prepare_ios.prepare_app.EXCLUDE:
        if (app / "public" / name).exists():
            raise ValueError("Website-only asset entered the archived native bundle")
    return app, info


def inspect_archive(archive: Path, preparation: dict, evidence: Path | None = None) -> dict:
    if (preparation.get("status") != "unsigned_device_project_prepared" or
            preparation.get("simulator_observer_installed") is not False or
            preparation.get("signing_configured") is not False or
            not re.fullmatch(r"[a-f0-9]{40}", preparation.get("source_commit", ""))):
        raise ValueError("Missing exact unsigned-project preparation receipt")
    app, info = inspect_structure(archive, preparation)
    executable = app / info["CFBundleExecutable"]
    archs = subprocess.check_output(["xcrun", "lipo", "-archs", str(executable)], text=True).strip().split()
    if set(archs) != {"arm64"}:
        raise ValueError("Archive executable is not the expected arm64 device build")
    macho = subprocess.check_output(["xcrun", "vtool", "-show-build", str(executable)], text=True)
    if not re.search(r"\bplatform\s+IOS\b", macho) or "IOSSIMULATOR" in macho:
        raise ValueError("Mach-O load command is not the iOS device platform")
    strings = subprocess.check_output(["strings", "-a", str(executable)], text=True, errors="replace")
    if any(marker in strings for marker in distribution.SMOKE_MARKERS):
        raise ValueError("Simulator observer marker found in the archived executable")
    signing = subprocess.run(["codesign", "-dv", str(app)], capture_output=True, text=True)
    if signing.returncode == 0 or "not signed at all" not in signing.stderr:
        raise ValueError("This preparation lane expects a demonstrably unsigned archive")
    icons = json.loads(subprocess.check_output(["xcrun", "assetutil", "--info", str(app / "Assets.car")], text=True))
    if evidence is not None:
        (evidence / "compiled-assets-inventory.json").write_text(json.dumps(icons, indent=2) + "\n")
    compiled_icons = [row for row in icons if isinstance(row, dict) and "AppIcon" in str(row.get("Name", ""))]
    if not compiled_icons or not any(row.get("PixelWidth") == 1024 and row.get("PixelHeight") == 1024 for row in compiled_icons):
        raise ValueError("Actual archive asset catalog does not contain the App Store icon")
    privacy = manifest_inventory(app)
    return {"status": "unsigned_device_archive_verified", "source_commit": preparation["source_commit"],
            "bundle_identifier": info["CFBundleIdentifier"], "version": info["CFBundleShortVersionString"],
            "build_number": info["CFBundleVersion"], "platform": "iPhoneOS", "architecture": archs,
            "device_family": info["UIDeviceFamily"], "minimum_ios": info["MinimumOSVersion"],
            "executable_sha256": distribution.file_sha(executable),
            "assets_sha256": distribution.file_sha(app / "Assets.car"), "prepared_icon": preparation["icon"],
            "compiled_icon_catalog_entries": compiled_icons, "privacy": privacy,
            "simulator_observer_found": False, "signed": False, "exported_ipa": False,
            "upload_performed": False, "store_submission_ready": False,
            "authenticated_member_device_acceptance": False,
            "remaining_release_blockers": distribution.BLOCKERS}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--preparation", type=Path, required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    args = parser.parse_args()
    args.evidence.mkdir(parents=True, exist_ok=True)
    try:
        result = inspect_archive(args.archive, json.loads(args.preparation.read_text()), args.evidence)
    except Exception as exc:
        (args.evidence / "archive-verification-error.json").write_text(json.dumps({
            "status": "failed", "error_type": type(exc).__name__, "message": str(exc),
            "upload_performed": False, "store_submission_ready": False}, indent=2) + "\n")
        raise
    (args.evidence / "archive-verification.json").write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps({key: result[key] for key in ("status", "source_commit", "platform", "signed", "upload_performed", "store_submission_ready")}))
