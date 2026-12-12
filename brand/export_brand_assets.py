"""Export every ViralQuiz icon from one reviewed image master.

ImageMagick only resizes, encodes and applies the shared opaque background.
The mark itself is the supplied image master; this script never redraws it.
"""
from __future__ import annotations

import base64
import hashlib
import json
from pathlib import Path
import shutil
import subprocess

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "brand/viralquiz-mark-master.png"
IOS = ROOT / "mobile/native/ios/assets/AppIcon-1024.png"
BACKGROUND = "#17213b"


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def export() -> dict:
    renderer = shutil.which("magick")
    if not renderer:
        raise RuntimeError("ImageMagick 7 is required to export reviewed brand assets")
    subprocess.run([renderer, str(SOURCE), "-filter", "Lanczos", "-resize", "1024x1024",
                    "-background", BACKGROUND, "-alpha", "remove", "-alpha", "off",
                    "-strip", "PNG24:" + str(IOS)], check=True)
    for size in (192, 512):
        subprocess.run([renderer, str(IOS), "-filter", "Lanczos", "-resize", f"{size}x{size}",
                        "-strip", "PNG24:" + str(ROOT / f"app-icon-{size}.png")], check=True)
    subprocess.run([renderer, str(SOURCE), "-filter", "Lanczos", "-resize", "192x192",
                    "-strip", "PNG32:" + str(ROOT / "brand-mark-192.png")], check=True)
    # Preserve the former public URL for installed clients. This is an explicitly
    # raster-backed SVG compatibility wrapper, not an independently drawn mark.
    data = base64.b64encode((ROOT / "app-icon-512.png").read_bytes()).decode("ascii")
    (ROOT / "app-icon.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
        'viewBox="0 0 512 512" role="img" aria-label="ViralQuiz AI">'
        '<title>ViralQuiz AI — puzzle Q</title>'
        f'<image width="512" height="512" xlink:href="data:image/png;base64,{data}"/>'
        '</svg>\n', encoding="utf-8")
    version = subprocess.run([renderer, "-version"], check=True, capture_output=True,
                             text=True).stdout.splitlines()[0]
    provenance = {
        "source": SOURCE.relative_to(ROOT).as_posix(), "source_sha256": digest(SOURCE),
        "output": IOS.relative_to(ROOT).as_posix(), "output_sha256": digest(IOS),
        "width": 1024, "height": 1024, "png_color_type": 2, "alpha": False,
        "background": BACKGROUND,
        "method": "Resize the reviewed transparent puzzle-Q master, composite the shared navy background, encode lossless opaque RGB PNG",
        "renderer": version,
    }
    (IOS.parent / "AppIcon-provenance.json").write_text(json.dumps(provenance, indent=2) + "\n")
    paths = [SOURCE, ROOT / "brand-mark-192.png", ROOT / "app-icon-192.png",
             ROOT / "app-icon-512.png", ROOT / "app-icon.svg", IOS]
    manifest = {"brand": "ViralQuiz AI", "design": "Puzzle Q", "source": provenance["source"],
                "background": BACKGROUND,
                "files": {p.relative_to(ROOT).as_posix(): {"sha256": digest(p), "bytes": p.stat().st_size}
                          for p in paths}}
    (ROOT / "brand/asset-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    return manifest


if __name__ == "__main__":
    print(json.dumps(export(), indent=2))
