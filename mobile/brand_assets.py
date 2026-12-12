"""Validate and install the reviewed iOS icon for device and simulator targets."""
from __future__ import annotations

import hashlib
import json
from pathlib import Path
import shutil
import struct
import zlib

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parent
ICON_SOURCE = "brand/viralquiz-mark-master.png"
ICON = ROOT / "native/ios/assets/AppIcon-1024.png"
PROVENANCE = ROOT / "native/ios/assets/AppIcon-provenance.json"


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
    if (provenance.get("source") != ICON_SOURCE or
            provenance.get("source_sha256") != file_sha(REPO / ICON_SOURCE) or
            provenance.get("output_sha256") != icon["sha256"]):
        raise ValueError("Canonical brand source or exported icon changed; review a fresh export")
    return icon


def icon_destination(ios: Path) -> Path:
    """Check the asset destination before the caller mutates its native target."""
    ios = ios.resolve()
    app = ios / "App/App"
    if app.is_symlink() or not app.resolve().is_relative_to(ios):
        raise ValueError("Generated app target must stay inside the iOS project")
    icon_set = app / "Assets.xcassets/AppIcon.appiconset"
    if (icon_set.is_symlink() or not icon_set.resolve().is_relative_to(app.resolve()) or
            (icon_set / ICON.name).is_symlink() or (icon_set / "Contents.json").is_symlink()):
        raise ValueError("App icon asset directory must be local")
    return icon_set


def install_icon(ios: Path) -> dict:
    icon = reviewed_icon()
    icon_set = icon_destination(ios)
    icon_set.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(ICON, icon_set / ICON.name)
    (icon_set / "Contents.json").write_text(json.dumps({
        "images": [{"filename": ICON.name, "idiom": "universal", "platform": "ios", "size": "1024x1024"}],
        "info": {"author": "xcode", "version": 1},
    }, indent=2) + "\n")
    return icon
