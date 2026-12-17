"""Validate the local App Store preparation packet without account access/upload.

A valid draft is not a submittable app. The report keeps missing external and
signed-build evidence explicit; this tool never fills identity or credentials.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import re
import struct
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
DIRECTORY = ROOT / "mobile/store-listing"
LOCALES = {"en-US": "en", "zh-Hans": "zh-CN"}
PRIVATE_KEYS = {"password", "reviewer_password", "access_token", "refresh_token",
                "private_key", "api_key", "verification_code", "otp", "credentials"}


def read_json(path: Path) -> dict:
    def pairs(items):
        result = {}
        for key, value in items:
            if key in result:
                raise ValueError("Repeated JSON key: " + key)
            result[key] = value
        return result
    return json.loads(path.read_text(), object_pairs_hook=pairs,
                      parse_constant=lambda _: (_ for _ in ()).throw(ValueError("Non-finite JSON")))


def image_info(data: bytes) -> tuple[int, int, bool]:
    """Read actual PNG/JPEG dimensions and alpha; visual review stays separate."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        position, dimensions, alpha = 8, None, False
        ended = False
        while position + 12 <= len(data):
            size = struct.unpack(">I", data[position:position+4])[0]
            kind = data[position+4:position+8]
            end = position + 12 + size
            if end > len(data):
                raise ValueError("Truncated PNG")
            value = data[position+8:position+8+size]
            if kind == b"IHDR":
                if dimensions is not None or size != 13:
                    raise ValueError("Invalid PNG header")
                width, height, _, color = struct.unpack(">IIBB", value[:10])
                dimensions = width, height
                alpha = color in (4, 6)
            if kind == b"tRNS":
                alpha = True
            position = end
            if kind == b"IEND":
                ended = True
                break
        if dimensions is None or not ended:
            raise ValueError("Incomplete PNG")
        return *dimensions, alpha
    if data.startswith(b"\xff\xd8"):
        position = 2
        while position < len(data):
            if data[position] != 0xFF:
                raise ValueError("Invalid JPEG marker")
            while position < len(data) and data[position] == 0xFF:
                position += 1
            if position >= len(data):
                break
            marker = data[position]
            position += 1
            if marker in (0xD8, 0xD9, 0x01) or 0xD0 <= marker <= 0xD7:
                continue
            if position + 2 > len(data):
                break
            length = struct.unpack(">H", data[position:position+2])[0]
            if length < 2 or position + length > len(data):
                raise ValueError("Truncated JPEG")
            if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7,
                          0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                if length < 8:
                    raise ValueError("Invalid JPEG frame")
                height, width = struct.unpack(">HH", data[position+3:position+7])
                return width, height, False
            position += length
        raise ValueError("JPEG frame missing")
    raise ValueError("Screenshot must contain PNG or JPEG bytes")


def validate_draft(packet: dict, privacy: dict, screenshots: dict, *, root: Path = ROOT) -> dict:
    errors: list[str] = []
    blockers: list[str] = []
    counts = {}

    def check(condition, message):
        if not condition:
            errors.append(message)

    def secrets(value, prefix="packet"):
        if isinstance(value, dict):
            for key, item in value.items():
                if key.lower() in PRIVATE_KEYS and item is not None:
                    errors.append(prefix + "." + key + " must not store a credential")
                secrets(item, prefix + "." + key)
        elif isinstance(value, list):
            for item in value:
                secrets(item, prefix)

    secrets(packet)
    secrets(privacy, "privacy")
    secrets(screenshots, "screenshots")
    check(packet.get("schema_version") == "vq_ios_store_packet_v1", "Unsupported packet schema")
    check(packet.get("status") == "draft_prepared_not_submitted", "Packet must retain preparation status")
    check(packet.get("publishable_without_further_validation") is False, "Draft cannot self-declare publishable")
    check(set(packet.get("listings", {})) == set(LOCALES), "EN and Simplified Chinese listing drafts required")
    check(packet.get("draft_store_locales") == list(LOCALES), "Listing locale order mismatch")
    check(packet.get("source_checkpoint", {}).get("private_course_locales") == ["en", "zh-CN"],
          "Private course language availability must be explicit")
    check(packet.get("purchases", {}).get("native_purchasing_enabled") is False,
          "This preparation packet cannot mark the current purchase-disabled native app enabled")
    supported = read_json(root / "localization/ui-readiness.json")["supported"]
    check(packet.get("interface_locales") == supported, "Interface locales differ from iOS bundle")
    first = packet.get("app_record_draft", {}).get("first_version") is True
    for code, expected_ui in LOCALES.items():
        row = packet.get("listings", {}).get(code, {})
        check(row.get("ui_locale") == expected_ui, code + ": locale mapping mismatch")
        counts[code] = {}
        for field, limit in (("name", 30), ("subtitle", 30), ("promotional_text", 170), ("description", 4000)):
            value = row.get(field)
            check(isinstance(value, str) and bool(value.strip()), code + ": missing " + field)
            if isinstance(value, str):
                counts[code][field + "_characters"] = len(value)
                check(len(value) <= limit, code + ": " + field + " exceeds " + str(limit) + " characters")
                check(re.search(r"</?[A-Za-z][^>]*>", value) is None, code + ": " + field + " must be plain text")
        keywords = row.get("keywords", "")
        check(isinstance(keywords, str) and bool(keywords), code + ": keywords required")
        if isinstance(keywords, str):
            counts[code]["keywords_utf8_bytes"] = len(keywords.encode("utf-8"))
            check(len(keywords.encode("utf-8")) <= 100, code + ": keywords exceed 100 UTF-8 bytes")
            terms = [x.strip() for x in keywords.split(",")]
            check(all(len(x) > 2 for x in terms), code + ": every keyword needs more than two characters")
            check(len(set(x.casefold() for x in terms)) == len(terms), code + ": repeated keyword")
        for field in ("support_url", "marketing_url", "privacy_policy_url"):
            url = urlparse(row.get(field, ""))
            check(url.scheme == "https" and url.hostname == "playviralquiz.com" and not url.username and not url.password,
                  code + ": unverified " + field)
        check(not(first and row.get("whats_new")), code + ": first version has no What's New field")
    review = packet.get("review_information_draft", {})
    notes = review.get("notes", "")
    check(isinstance(notes, str) and bool(notes.strip()), "App Review notes required")
    if isinstance(notes, str):
        check(len(notes.encode("utf-8")) <= 4000, "App Review notes exceed 4000 UTF-8 bytes")
    check(privacy.get("schema_version") == "vq_ios_privacy_map_v1", "Unsupported privacy map")
    check(privacy.get("app_privacy_answers_submitted") is False, "Source map cannot claim Apple answers submitted")
    check(privacy.get("complete_application_declaration") is False, "Incomplete source map cannot claim complete application declaration")
    flows = privacy.get("data_flows", [])
    check(len({r.get("id") for r in flows}) == len(flows), "Duplicate privacy flow")
    feedback = next((r for r in flows if r.get("id") == "private_player_feedback"), {})
    check({"Email Address", "Customer Support"}.issubset(feedback.get("apple_data_types_proposed") or [])
          and "question-feedback.js" in (feedback.get("source_paths") or []),
          "Private feedback and optional reply address need source-backed review")
    for row in flows:
        check(row.get("linked_to_user") is True, "Potentially identifying flow cannot be marked anonymous: " + str(row.get("id")))
        check(bool(row.get("apple_data_types_proposed")) and bool(row.get("purposes_proposed")), "Privacy category/purpose missing")
        for source in row.get("source_paths", []):
            path = (root / source).resolve()
            check(path.is_relative_to(root.resolve()) and path.is_file(), "Missing privacy source: " + source)
    check(screenshots.get("schema_version") == "vq_ios_screenshot_plan_v1", "Unsupported screenshot plan")
    check(screenshots.get("alpha_allowed") is False, "Store screenshot plan must exclude alpha")
    check(screenshots.get("supported_device_families") == [1, 2], "Retained iPhone/iPad family must remain explicit")
    displays = {d["id"]: d for d in screenshots.get("required_displays", [])}
    approved = screenshots.get("approved_assets", [])
    verified_assets = []
    for asset in approved:
        display = displays.get(asset.get("display"))
        check(display is not None and asset.get("locale") in LOCALES, "Unknown screenshot display or locale")
        path = (root / asset.get("path", "")).resolve()
        check(path.is_relative_to(root.resolve()) and path.is_file(), "Approved screenshot file is missing or outside repository")
        check(asset.get("capture_kind") in ("ios_simulator", "ios_device") and asset.get("approved_for_store") is True,
              "Approved screenshot needs actual iOS capture and review")
        check(bool(re.fullmatch(r"[a-f0-9]{40}", str(asset.get("source_commit", "")))), "Screenshot source commit missing")
        if path.is_relative_to(root.resolve()) and path.is_file() and display:
            try:
                data = path.read_bytes()
                width, height, alpha = image_info(data)
                check([width, height] in display["accepted_portrait"], "Screenshot dimensions do not match the planned display")
                check(not alpha, "Screenshot includes alpha/transparency")
                check(hashlib.sha256(data).hexdigest() == asset.get("sha256"), "Screenshot hash mismatch")
                verified_assets.append({"path": asset["path"], "width": width, "height": height, "alpha": alpha})
            except (ValueError, struct.error) as exc:
                errors.append("Invalid screenshot: " + str(exc))
    identity = packet.get("apple_identity", {})
    if identity.get("organization_work_email_status") != "verified":
        blockers.append("organization_domain_work_email_verification")
    if not(identity.get("team_id") and identity.get("app_store_app_id") and identity.get("app_record_observed") is True):
        blockers.append("verified_apple_team_and_app_record")
    if identity.get("bundle_id_registered") != "verified":
        blockers.append("registered_bundle_id")
    if not(review.get("contact_name") and review.get("contact_phone")):
        blockers.append("review_contact_name_and_international_phone")
    if not(review.get("reviewer_account_verified") and review.get("reviewer_entitlement_verified") and review.get("account_can_complete_review_without_inbox_handoff")):
        blockers.append("ordinary_review_account_and_intended_feature_access")
    if packet.get("purchases", {}).get("storekit_purchase_restore_server_lifecycle") != "verified":
        blockers.append("membership_purchase_and_restore_release_behavior")
    if packet.get("source_checkpoint", {}).get("signed_distribution_archive") != "verified":
        blockers.append("signed_release_archive_and_device_acceptance")
    blockers.extend(["final_apple_privacy_and_required_reason_api_declarations", "age_rating_questionnaire_and_final_rating"])
    if review.get("deletion_fulfillment_verified") is not True:
        blockers.append("account_deletion_fulfillment_and_confirmation")
    for code in LOCALES:
        for display in displays:
            selected = [a for a in approved if a.get("locale") == code and a.get("display") == display]
            if not selected:
                blockers.append("approved_screenshots:" + code + ":" + display)
            check(len(selected) <= 10, "At most 10 screenshots per locale/display are allowed")
    if not screenshots.get("final_archive_device_families_verified"):
        blockers.append("final_archive_device_family_and_icon_verification")
    return {"status": "VALID_PREPARATION_DRAFT" if not errors else "INVALID_PREPARATION_DRAFT",
            "draft_valid": not errors, "submission_ready": False, "may_upload_or_submit": False,
            "field_counts": counts, "review_notes_utf8_bytes": len(notes.encode()) if isinstance(notes, str) else None,
            "source_confirmed_privacy_flows": len(flows), "verified_screenshot_headers": verified_assets,
            "errors": errors, "submission_blockers": blockers,
            "scope": "Local metadata/source/asset validation only. It neither proves real member access nor authorizes Apple submission."}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", type=Path, default=DIRECTORY)
    parser.add_argument("--require-submission-ready", action="store_true")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    report = validate_draft(read_json(args.directory / "ios-app-store-draft.json"),
                            read_json(args.directory / "ios-app-privacy-map.json"),
                            read_json(args.directory / "ios-screenshot-plan.json"))
    text = json.dumps(report, ensure_ascii=False, indent=2) + "\n"
    if args.output:
        args.output.write_text(text)
    print(text, end="")
    return 1 if not report["draft_valid"] else 2 if args.require_submission_ready and not report["submission_ready"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
