"""Check the published masters against their source credits at packaging time.

A Twist prologue has its own footage, even when a shot is cropped, reversed or
composited. Keep every source URL in the corresponding section of the credits.
The check covers declared sources and exact files, not visual similarity.
"""
from collections import defaultdict
from pathlib import Path
import re

TWISTS = frozenset("rotate spot route mirror dots coffee fish sleight bell film".split())
VIDEO = re.compile(r"https://(?:www\.)?pexels\.com/video/(?:[^/\s)]*-)?(\d+)/?(?=[?#)\s]|$)")
MASTER = re.compile(r"^SHA-256 `([a-f0-9]{64})`$", re.M)


def read_credits(docs: Path) -> dict[str, tuple[str, set[str]]]:
    """The two original, longer films have a separate shot-by-shot credit sheet."""
    records = {}

    def add(name, body, digests):
        sources = set(VIDEO.findall(body))
        if name in records or not sources or len(digests) != 1:
            raise ValueError(f"Missing or ambiguous film credits for {name}")
        records[name] = (digests[0], sources)

    collection = (docs / "film-collection-20261221.md").read_text(encoding="utf-8")
    for section in re.split(r"^## ", collection, flags=re.M)[1:]:
        name, _, body = section.partition("\n")
        add(name.strip(), body, MASTER.findall(body))

    originals = (docs / "live-action-20261221.md").read_text(encoding="utf-8")
    markers = {"Sleight of Time": "sleight", "The Corridor Rule": "echo"}
    for section in re.split(r"^### ", originals, flags=re.M)[1:]:
        heading, _, body = section.partition("\n")
        name = markers.get(heading.partition(" · ")[0])
        if not name:
            raise ValueError(f"Unknown original film title {heading}")
        digests = re.findall(r"^([a-f0-9]{64})  vq-film-" + name + r"\.mp4$", originals, re.M)
        add(name, body, digests)
    return records


def check(records, masters):
    if set(masters) != set(records) or not TWISTS.issubset(masters):
        missing = (set(records) ^ set(masters)) | (TWISTS - set(masters))
        raise ValueError(f"Unmatched films and credits: {sorted(missing)}")
    uses = defaultdict(set)
    seen = {}
    for name, digest in masters.items():
        expected, sources = records[name]
        if digest != expected:
            raise ValueError(f"Review footage and refresh the master digest for {name}")
        if digest in seen:
            raise ValueError(f"Identical films: {seen[digest]} and {name}")
        seen[digest] = name
        for source in sources:
            uses[source].add(name)
    conflicts = [f"{source} ({', '.join(sorted(names))})"
                 for source, names in sorted(uses.items()) if len(names) > 1 and TWISTS & names]
    if conflicts:
        raise ValueError("Twist footage reused across films: " + ", ".join(conflicts))


def validate(docs: Path, files: dict) -> None:
    masters = {path.removeprefix("vq-film-").removesuffix(".mp4"): row["sha256"]
               for path, row in files.items() if path.startswith("vq-film-") and path.endswith(".mp4")}
    check(read_credits(docs), masters)
