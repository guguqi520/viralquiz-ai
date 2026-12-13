#!/usr/bin/env python3
"""Prepare exact public Free sources for an explicitly reviewed habit import.

No network, generation, database connection, credential or deployment. Inputs
must match committed Git bytes. Output is a new directory outside the checkout.
The SQL files are review candidates; generating them approves nothing.
"""
from __future__ import annotations
import argparse
from collections import Counter
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import subprocess
import sys

sys.dont_write_bytecode = True
LOCALES = ("en", "zh-CN", "zh-TW", "es", "pt-BR", "ja", "de", "fr", "id", "ko")
ROOT = Path(__file__).resolve().parents[1]
MAX_CHUNK_BYTES = 200_000


def canonical(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def sha(value):
    return hashlib.sha256(value.encode("utf-8") if isinstance(value, str) else value).hexdigest()


def git(root, *args):
    return subprocess.check_output(["git", "-C", str(root), *args], stderr=subprocess.PIPE)


def verify_inputs(root):
    names = ["questions.js", "featured-free.js", "ai-questions.json",
             "localized-questions.js", "localized-content-new-locales.js", "free_catalog_shards.py", "public_free_routing.py"]
    if (root / "free-reviewed-expansion.json").exists():
        names.append("free-reviewed-expansion.json")
    archive = root / "free-daily-archive"
    if archive.is_symlink():
        raise ValueError("Public archive must not be a symlink")
    if archive.exists():
        names += [str(p.relative_to(root)) for p in sorted(archive.iterdir())]
    hashes = {}
    for name in names:
        path = root / name
        if path.is_symlink() or not path.is_file() or path.stat().st_size > 5_000_000:
            raise ValueError("Invalid public source file")
        content = path.read_bytes()
        if content != git(root, "show", "HEAD:" + name):
            raise ValueError("Commit and review public input changes before projecting: " + name)
        hashes[name] = sha(content)
    return git(root, "rev-parse", "HEAD").decode().strip(), hashes


def public_reader(root):
    sys.path.insert(0, str(root))
    spec = importlib.util.spec_from_file_location("vq_committed_free_catalog", root / "free_catalog_shards.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def generated_references(root, reader):
    result = {}
    archive = root / "free-daily-archive"
    for path in sorted(archive.glob("????-??-??.json")):
        obj = json.loads(path.read_text(encoding="utf-8"))
        if (obj.get("schema_version") not in (1, 2) or obj.get("audience") != "free"
                or obj.get("review_policy") != "ai_independent_review_v1"
                or obj.get("date") != path.stem or obj.get("accepted_count") != 50
                or not isinstance(obj.get("rows"), list) or len(obj["rows"]) != 50):
            raise ValueError("Only the existing complete published Free archive is accepted")
        for entry in obj["rows"]:
            identity = entry.get("id")
            if not isinstance(identity, str) or not re.fullmatch(r"fq-auto-[a-f0-9]{32}", identity):
                raise ValueError("Generated Free archive needs its original accepted source ID")
            fingerprint = reader.fingerprint(reader._normalize_question(entry["question"]))
            if fingerprint in result and result[fingerprint] != identity:
                raise ValueError("Multiple generated IDs share a catalog fingerprint; review aliases first")
            result[fingerprint] = identity
    return result


def record(identity, kind, source_id, category, descriptor, locales):
    descriptor = {"tier": "free", "canonical_id": identity, "source_question_id": source_id,
                  "category": category, **descriptor}
    source = canonical(descriptor)
    source_sha = sha(source)
    localized = []
    for locale in LOCALES:
        if locale not in locales:
            continue
        prompt, options, correct, explanation = locales[locale]
        if (not isinstance(prompt, str) or not 1 <= len(prompt.strip()) <= 1000
                or not isinstance(options, list) or not 2 <= len(options) <= 16
                or any(not isinstance(v, str) or not 1 <= len(v.strip()) <= 350 for v in options)
                or type(correct) is not int
                or not 0 <= correct < len(options) or not isinstance(explanation, str)
                or len(explanation) > 2000):
            raise ValueError("Invalid public locale payload for " + identity + "/" + locale)
        # Published visual grids contain repeated wrong symbols; the one correct
        # symbol must still be unique. Keep the original positional answer.
        if options.count(options[correct]) != 1:
            raise ValueError("Ambiguous correct option for " + identity + "/" + locale)
        payload = canonical({"canonical_id": identity, "source_sha256": source_sha, "locale": locale,
                             "prompt": prompt, "options": options, "correct_index": correct,
                             "explanation": explanation})
        localized.append({"locale": locale, "locale_sha256": sha(payload), "payload_canonical": payload})
    return {"canonical_id": identity, "source_kind": kind, "source_question_id": source_id,
            "category": category, "source_payload_canonical": source, "source_sha256": source_sha,
            "locales": localized}


def prepare(root):
    root = root.resolve()
    commit, file_hashes = verify_inputs(root)
    reader = public_reader(root)
    generated = generated_references(root, reader)
    groups, non_scored = reader._rows(root)
    reviewed = reader.reviewed_expansion(root)
    rows, seen, duplicates = [], set(), 0
    for category, items, provenance in groups:
        for raw in items:
            q = reader._normalize_question(raw)
            fingerprint = reader.fingerprint(q)
            if fingerprint in seen:
                duplicates += 1
                continue
            seen.add(fingerprint)
            # The accepted+published table owns these IDs and full source hashes.
            # Never create a second static canonical for the same daily source.
            if fingerprint in generated:
                continue
            identity = "free-catalog-v1:" + fingerprint
            locales = {}
            for index, locale in enumerate(("en", "zh-CN")):
                options = []
                for value in q[2]:
                    pieces = value.split("|")
                    if len(pieces) > 2:
                        raise ValueError("Ambiguous bilingual option")
                    options.append(pieces[index] if len(pieces) == 2 and pieces[index] else pieces[0])
                explanation=reviewed[fingerprint]["explanation"][index] if fingerprint in reviewed else ""
                locales[locale] = (q[index], options, q[3], explanation)
            rows.append(record(identity, "public-catalog-v1", category + "-" + fingerprint[:20],
                               category, {"question": q, "provenance": provenance}, locales))
    program = """
const api=require(process.argv[1]);
const rows=api.locales.flatMap(locale=>api.list(locale).map(q=>({
 id:q.id,locale,category:q.category,mechanism:q.mechanism,
 prompt:q[0],options:q[2],correct:q[3],explanation:q.explanation,proof:q.proof
})));
process.stdout.write(JSON.stringify({locales:api.locales,rows}));
"""
    exported = json.loads(subprocess.check_output(
        ["node", "-e", program, str(root / "localized-questions.js")], timeout=30))
    if (not isinstance(exported.get("locales"), list) or "en" not in exported["locales"]
            or any(locale not in LOCALES for locale in exported["locales"])):
        raise ValueError("Unexpected public locale inventory")
    localized = {}
    for q in exported["rows"]:
        prefix = q["category"] + "-local-" + q["locale"] + "-" + q["mechanism"] + "-"
        index = q["id"][len(prefix):] if q["id"].startswith(prefix) else ""
        if not re.fullmatch(r"[0-9]{1,5}", index):
            raise ValueError("Localized source ID needs its known stable mechanism/index")
        identity = "free-local-v1:" + q["category"] + ":" + q["mechanism"] + ":" + index
        locales = localized.setdefault(identity, {})
        if q["locale"] in locales:
            raise ValueError("Duplicate localized canonical")
        locales[q["locale"]] = q
    for identity, variants in sorted(localized.items()):
        english = variants.get("en")
        if english is None:
            raise ValueError("Localized source lacks its stable English source")
        rows.append(record(identity, "public-localized-v1", english["id"], english["category"],
                           {"mechanism": english["mechanism"], "source_question": english},
                           {locale: (q["prompt"], q["options"], q["correct"], q["explanation"])
                            for locale, q in variants.items()}))
    rows.sort(key=lambda q: q["canonical_id"])
    chunks, pending = [], []
    for row in rows:
        candidate = pending + [row]
        if pending and (len(candidate) > 50 or len(canonical(candidate).encode()) > MAX_CHUNK_BYTES):
            chunks.append(canonical(pending))
            pending = []
        pending.append(row)
    if pending:
        chunks.append(canonical(pending))
    counts = Counter(loc["locale"] for row in rows for loc in row["locales"])
    manifest = {
        "schema_version": 1, "audience": "free", "source_commit": commit,
        "status": "CANDIDATE_REQUIRES_OPERATOR_REVIEW", "source_file_hashes": file_hashes,
        "question_count": len(rows), "locales": {locale: counts[locale] for locale in LOCALES},
        "excluded_exact_duplicate_rows": duplicates, "excluded_non_scored_rows": non_scored,
        "generated_free_references": [{"canonical_id": identity, "legacy_fingerprint": fingerprint}
                                      for fingerprint, identity in sorted(generated.items())],
        "chunks": [{"index": i, "sha256": sha(chunk), "question_count": len(json.loads(chunk))}
                   for i, chunk in enumerate(chunks)],
    }
    return manifest, chunks


def sql_literal(text):
    # PostgreSQL standard_conforming_strings is set by each generated script.
    return "'" + text.replace("'", "''") + "'"


def write(root, output, review_reference):
    root, output = root.resolve(), output.resolve()
    if root == output or root in output.parents or output.exists():
        raise ValueError("Output must be a new directory outside the public checkout")
    if not isinstance(review_reference, str) or not 8 <= len(review_reference) <= 200 or "\x00" in review_reference:
        raise ValueError("A bounded review reference is required")
    manifest, chunks = prepare(root)
    text, digest = canonical(manifest), sha(canonical(manifest))
    prepared = {"manifest.json": text,
                "00-register.sql": "BEGIN;\nSET LOCAL standard_conforming_strings=on;\nSELECT daily_habit.register_static_manifest_v1("
                + ",".join(map(sql_literal, [text, digest, review_reference, "IMPORT_REVIEWED_PUBLIC_FREE"]))
                + ");\nCOMMIT;\n"}
    for index, chunk in enumerate(chunks):
        prepared[f"chunk-{index:04d}.json"] = chunk
        prepared[f"import-{index:04d}.sql"] = (
            "BEGIN;\nSET LOCAL standard_conforming_strings=on;\nSELECT daily_habit.import_static_chunk_v1("
            + sql_literal(digest) + "," + str(index) + "," + sql_literal(chunk) + ");\nCOMMIT;\n")
    output.mkdir(parents=True)
    for name, body in prepared.items():
        with (output / name).open("x", encoding="utf-8", newline="") as handle:
            handle.write(body)
    return {"status": manifest["status"], "manifest_sha256": digest, "source_commit": manifest["source_commit"],
            "question_count": manifest["question_count"], "locales": manifest["locales"],
            "generated_free_kept_on_existing_pipeline": len(manifest["generated_free_references"]),
            "chunks": len(chunks), "output": str(output), "deployed": False}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--review-reference", required=True)
    args = parser.parse_args()
    print(json.dumps(write(args.root, args.output, args.review_reference), sort_keys=True))


if __name__ == "__main__":
    main()
