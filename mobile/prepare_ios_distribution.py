"""Prepare an unsigned iOS device archive candidate; never sign or upload it.

Uses the current purchase-disabled iOS public bundle, but installs only the
native bridge. The simulator observer is deliberately never installed here.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import plistlib
import re

import brand_assets
from brand_assets import ICON, ICON_SOURCE, PROVENANCE, file_sha, opaque_icon, reviewed_icon
import ios_app_names
import install_storekit
import prepare_ios

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parent
BUNDLE_ID = "com.playviralquiz.mobile"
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
    brand_assets.icon_destination(ios)
    names = ios_app_names.plan(ios, info)
    # All guards above run before mutating the fresh generated target.
    install_storekit.apply(ios)
    settings["loggingBehavior"] = "none"
    settings.setdefault("server", {}).update(iosScheme="capacitor", hostname="localhost")
    settings.setdefault("ios", {})["webContentsDebuggingEnabled"] = False
    paths[2].write_text(json.dumps(settings, indent=2) + "\n")
    ios_app_names.write(names)
    info.update(CFBundleShortVersionString="$(MARKETING_VERSION)",
                CFBundleVersion="$(CURRENT_PROJECT_VERSION)",
                UIStatusBarStyle="UIStatusBarStyleLightContent", UIUserInterfaceStyle="Dark",
                UIFileSharingEnabled=False)
    # Export-compliance and privacy declarations are not invented here.
    paths[1].write_bytes(plistlib.dumps(info, sort_keys=False))
    brand_assets.install_icon(ios)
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
