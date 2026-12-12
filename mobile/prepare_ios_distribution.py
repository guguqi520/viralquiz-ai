"""Prepare an unsigned iOS device archive candidate; never sign or upload it.

Uses the current purchase-disabled iOS public bundle, but installs only the
native bridge. The simulator observer is deliberately never installed here.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import plistlib
import re
import shutil
import struct
import zlib

import install_storekit
import prepare_ios

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parent
BUNDLE_ID = "com.playviralquiz.mobile"
ICON = ROOT / "native/ios/assets/AppIcon-1024.png"
PROVENANCE = ROOT / "native/ios/assets/AppIcon-provenance.json"
STATUS = "IOS_UNSIGNED_DEVICE_ARCHIVE_PREPARATION_GATED"
SMOKE_MARKERS = ("VQSimulatorSmoke", "VQ_SIMULATOR_SMOKE", "ios-simulator-smoke.json",
                 "BEGIN VQ SIMULATOR PUBLIC SMOKE")
BLOCKERS = [
    "apple_team_and_registered_bundle_identity_unverified",
    "distribution_signing_and_provisioning_unverified",
    "app_store_connect_record_and_build_number_unverified",
    "app_privacy_and_required_reason_api_review_incomplete",
    "export_compliance_answer_unverified",
    "apple_purchase_restore_and_server_lifecycle_incomplete",
    "authenticated_member_device_acceptance_incomplete",
    "final_store_screenshots_and_review_access_unverified",
]


def release_numbers(version: str, build_number: str) -> tuple[str, str]:
    if not isinstance(version, str) or not re.fullmatch(r"(?:0|[1-9][0-9]{0,3})(?:\.(?:0|[1-9][0-9]{0,3})){2}", version):
        raise ValueError("Version must be three numeric components, for example 1.0.0")
    if not isinstance(build_number, str) or not re.fullmatch(r"[1-9][0-9]{0,3}", build_number):
        raise ValueError("Build number must be a positive integer from 1 to 9999")
    return version, build_number


def file_sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def opaque_icon(path: Path) -> dict:
    raw = path.read_bytes()
    if raw[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError("App icon is not a PNG")
    offset, chunks = 8, []
    while offset < len(raw):
        if offset + 12 > len(raw):
            raise ValueError("Truncated app icon")
        size = struct.unpack(">I", raw[offset:offset + 4])[0]
        end = offset + 12 + size
        if end > len(raw):
            raise ValueError("Truncated app icon chunk")
        kind, payload = raw[offset + 4:offset + 8], raw[offset + 8:offset + 8 + size]
        expected = struct.unpack(">I", raw[offset + 8 + size:end])[0]
        if zlib.crc32(kind + payload) & 0xffffffff != expected:
            raise ValueError("Invalid app icon chunk checksum")
        chunks.append((kind, payload))
        offset = end
        if kind == b"IEND":
            break
    if offset != len(raw) or not chunks or chunks[0][0] != b"IHDR" or chunks[-1] != (b"IEND", b""):
        raise ValueError("Invalid app icon structure")
    width, height, depth, colour, compression, filtering, interlace = struct.unpack(">IIBBBBB", chunks[0][1])
    if (width, height, depth, colour, compression, filtering, interlace) != (1024, 1024, 8, 2, 0, 0, 0):
        raise ValueError("App icon must be a 1024-square, opaque RGB PNG")
    if any(kind == b"tRNS" for kind, _ in chunks) or not any(kind == b"IDAT" for kind, _ in chunks):
        raise ValueError("App icon cannot have transparency or missing image data")
    return {"width": width, "height": height, "alpha": False, "sha256": file_sha(path)}


def reviewed_icon() -> dict:
    provenance = json.loads(PROVENANCE.read_text())
    icon = opaque_icon(ICON)
    if (provenance.get("source") != "app-icon.svg" or
            provenance.get("source_sha256") != file_sha(REPO / "app-icon.svg") or
            provenance.get("output_sha256") != icon["sha256"]):
        raise ValueError("Canonical brand source or exported icon changed; review a fresh export")
    return icon


def prepare(destination: Path, version: str, build_number: str) -> dict:
    release_numbers(version, build_number)
    icon = reviewed_icon()
    status = prepare_ios.prepare(destination)
    status.update(status=STATUS, version=version, build_number=build_number,
                  expected_bundle_identifier=BUNDLE_ID, device_family=[1, 2],
                  app_icon_sha256=icon["sha256"],
                  purchases_enabled=False, signing_configured=False,
                  upload_performed=False, store_submission_ready=False,
                  remaining_release_blockers=BLOCKERS)
    (destination / "native-build.json").write_text(json.dumps(status, indent=2, sort_keys=True) + "\n")
    return status


def configure(ios: Path, version: str, build_number: str) -> dict:
    release_numbers(version, build_number)
    icon = reviewed_icon()
    ios = ios.resolve()
    app = ios / "App/App"
    if app.is_symlink() or not app.resolve().is_relative_to(ios):
        raise ValueError("Generated app target must stay inside the iOS project")
    paths = [app / "CapacitorView.swift", app / "Info.plist", app / "capacitor.config.json",
             app / "public/native-build.json", app / "App.swift"]
    if any(not p.is_file() or p.is_symlink() or not p.resolve().is_relative_to(app.resolve()) for p in paths):
        raise ValueError("Expected a fresh generated iOS project with prepared public assets")
    for source in app.rglob("*.swift"):
        if any(marker in source.read_text() for marker in SMOKE_MARKERS):
            raise ValueError("Simulator observer found; generate a fresh device project")
    settings = json.loads(paths[2].read_text())
    server = settings.get("server", {})
    if (settings.get("appId") != BUNDLE_ID or not isinstance(server, dict) or
            "url" in server or server.get("allowNavigation", []) != [] or
            server.get("cleartext", False) is not False or
            server.get("iosScheme", "capacitor") != "capacitor" or
            server.get("hostname", "localhost") != "localhost"):
        raise ValueError("Unexpected app identity or remote/navigation configuration")
    metadata = json.loads(paths[3].read_text())
    if (metadata.get("status") != STATUS or metadata.get("version") != version or
            metadata.get("build_number") != build_number or
            metadata.get("expected_bundle_identifier") != BUNDLE_ID or
            metadata.get("app_icon_sha256") != icon["sha256"] or
            not re.fullmatch(r"[a-f0-9]{40}", metadata.get("source_commit", "")) or
            metadata.get("purchases_enabled") is not False or
            metadata.get("store_submission_ready") is not False):
        raise ValueError("Prepared device bundle does not match the requested archive")
    info = plistlib.loads(paths[1].read_bytes())
    ats = info.get("NSAppTransportSecurity", {})
    if (not isinstance(ats, dict) or ats.get("NSAllowsArbitraryLoads") is True or
            ats.get("NSAllowsArbitraryLoadsInWebContent") is True or ats.get("NSExceptionDomains")):
        raise ValueError("Unexpected transport-security exceptions")
    icon_set = app / "Assets.xcassets/AppIcon.appiconset"
    if (icon_set.is_symlink() or not icon_set.resolve().is_relative_to(app.resolve()) or
            (icon_set / ICON.name).is_symlink() or (icon_set / "Contents.json").is_symlink()):
        raise ValueError("App icon asset directory must be local")
    # All guards above run before mutating the fresh generated target.
    install_storekit.apply(ios)
    settings["loggingBehavior"] = "none"
    settings.setdefault("server", {}).update(iosScheme="capacitor", hostname="localhost")
    settings.setdefault("ios", {})["webContentsDebuggingEnabled"] = False
    paths[2].write_text(json.dumps(settings, indent=2) + "\n")
    info.update(CFBundleDisplayName="ViralQuiz AI", CFBundleShortVersionString="$(MARKETING_VERSION)",
                CFBundleVersion="$(CURRENT_PROJECT_VERSION)",
                UIStatusBarStyle="UIStatusBarStyleLightContent", UIUserInterfaceStyle="Dark",
                CFBundleLocalizations=list(prepare_ios.LOCALES), UIFileSharingEnabled=False)
    # Export-compliance and privacy declarations are not invented here.
    paths[1].write_bytes(plistlib.dumps(info, sort_keys=False))
    icon_set.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(ICON, icon_set / ICON.name)
    (icon_set / "Contents.json").write_text(json.dumps({
        "images": [{"filename": ICON.name, "idiom": "universal", "platform": "ios", "size": "1024x1024"}],
        "info": {"author": "xcode", "version": 1},
    }, indent=2) + "\n")
    result = {"status": "unsigned_device_project_prepared", "source_commit": metadata["source_commit"],
              "bundle_identifier": BUNDLE_ID, "version": version, "build_number": build_number,
              "device_family": [1, 2], "icon": icon,
              "native_bridge_sha256": file_sha(paths[0]), "swiftui_wrapper_sha256": file_sha(paths[4]),
              "native_safe_area_policy": "container_vertical_keyboard_ignored", "simulator_observer_installed": False,
              "signing_configured": False, "upload_performed": False, "store_submission_ready": False,
              "remaining_release_blockers": BLOCKERS}
    (ios / "distribution-preparation.json").write_text(json.dumps(result, indent=2) + "\n")
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["prepare", "configure"])
    parser.add_argument("--version", required=True)
    parser.add_argument("--build-number", required=True)
    parser.add_argument("--destination", type=Path, default=ROOT / "www")
    parser.add_argument("--ios", type=Path, default=ROOT / "ios")
    args = parser.parse_args()
    print(json.dumps(prepare(args.destination, args.version, args.build_number) if args.action == "prepare"
                     else configure(args.ios, args.version, args.build_number)))
