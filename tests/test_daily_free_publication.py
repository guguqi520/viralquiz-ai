"""Free archive/publication behavior, including remote complete-quota proof."""
from __future__ import annotations

import copy
import hashlib
import json
from pathlib import Path
import tempfile
import unittest

import daily_free_publication as publication
import free_catalog_shards as catalog
from tests.test_daily_question_pipeline import puzzle


DAY = "2026-12-11"


def accepted_rows(first=0):
    result = []
    for index in range(50):
        row = puzzle(first + index, category=("logic", "math", "patterns", "science", "words")[index % 5])
        result.append({"id": row["id"], "question": row,
                       "review": {"private_notes": "PRIVATE_REVIEW_NOT_FOR_PUBLICATION"}})
    return result


def fixture(root, old_count=5):
    old = [[f"Previously reviewed legacy puzzle number {index}.", f"此前审核通过的旧题第{index}题。",
            ["First|第一", "Second|第二", "Third|第三", "Fourth|第四"], index % 4]
           for index in range(old_count)]
    (root / "questions.js").write_text('const data = [{"id":"logic","q":[]}];\n')
    (root / "featured-free.js").write_text("const FREE_FEATURED_QUESTIONS = [];\n")
    (root / "ai-questions.json").write_text(json.dumps({"source": "openai", "questions": old}))
    (root / "daily-questions.json").write_text(json.dumps({"date": "2026-12-10"}))
    (root / "daily-status.json").write_text(json.dumps({"date": "2026-12-10"}))
    return old


def bytes_snapshot(root):
    return {str(path.relative_to(root)): path.read_bytes() for path in root.rglob("*") if path.is_file()}


class FreePublicationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.base = Path(self.temp.name)
        self.root = self.base / "site"
        self.root.mkdir()
        self.rows = accepted_rows()

    def test_complete_free_archive_is_idempotent_and_preserves_evicted_legacy_window(self):
        old = fixture(self.root, old_count=2000)
        first = publication.materialize(self.root, DAY, self.rows)
        self.assertEqual(first["accepted"], 50)
        bank = json.loads((self.root / "ai-questions.json").read_text())
        self.assertEqual(len(bank["questions"]), 2000)
        self.assertNotIn(old[0], bank["questions"])
        legacy = json.loads((self.root / publication.ARCHIVE_DIR / "previously-reviewed.json").read_text())
        self.assertEqual(legacy["questions"], old)
        before = bytes_snapshot(self.root)
        rerun = publication.materialize(self.root, DAY, list(reversed(self.rows)))
        self.assertEqual(rerun["changed_files"], [])
        self.assertEqual(bytes_snapshot(self.root), before)
        # The public catalog must still serve the oldest entries after the
        # bounded quick-play file evicts them.
        output = self.base / "catalog"
        catalog.stage(self.root, output)
        manifest = json.loads((output / "manifest.json").read_text())
        actual = []
        for category in manifest["categories"].values():
            for shard in category["shards"]:
                actual.extend(row["question"] for row in json.loads((output / shard["name"]).read_text())["rows"])
        self.assertIn(old[0], actual)
        self.assertEqual(len(actual), 2050)

    def test_premium_input_and_incomplete_quota_fail_before_any_public_write(self):
        fixture(self.root)
        before = bytes_snapshot(self.root)
        premium = copy.deepcopy(self.rows)
        premium[0]["question"] = puzzle(0, tier="premium")
        for rows in (self.rows[:49], premium):
            with self.subTest(count=len(rows)), self.assertRaises(ValueError):
                publication.materialize(self.root, DAY, rows)
            self.assertEqual(bytes_snapshot(self.root), before)

    def test_published_archive_is_immutable_and_private_review_bodies_are_omitted(self):
        fixture(self.root)
        publication.materialize(self.root, DAY, self.rows)
        before = bytes_snapshot(self.root)
        all_bytes = b"\n".join(before.values())
        self.assertNotIn(b"PRIVATE_REVIEW_NOT_FOR_PUBLICATION", all_bytes)
        self.assertNotIn(b"private_notes", all_bytes)
        changed = copy.deepcopy(self.rows)
        changed[0]["question"]["explanation"][0] += " The candidate was changed."
        with self.assertRaisesRegex(ValueError, "immutable"):
            publication.materialize(self.root, DAY, changed)
        self.assertEqual(bytes_snapshot(self.root), before)

    def test_backlog_materialization_keeps_the_newer_live_daily_round(self):
        fixture(self.root)
        publication.materialize(self.root, DAY, self.rows)
        names = ("daily-questions.json", "daily-status.json")
        before = {name: (self.root / name).read_bytes() for name in names}
        result = publication.materialize(self.root, "2026-12-10", accepted_rows(1000))
        self.assertTrue(result["ready"])
        self.assertEqual({name: (self.root / name).read_bytes() for name in names}, before)
        self.assertTrue((self.root / publication.ARCHIVE_DIR / "2026-12-10.json").is_file())

    def remote(self, *, omit_one=False):
        fixture(self.root)
        publication.materialize(self.root, DAY, self.rows)
        output = self.base / "deployed-catalog"
        catalog.stage(self.root, output, shard_size=10)
        manifest = json.loads((output / "manifest.json").read_text())
        objects = {"free-catalog/" + path.name: path.read_bytes()
                   for path in output.iterdir() if path.is_file()}
        if omit_one:
            desired = publication.archive_record(DAY, self.rows)["rows"][0]["question"]
            removed = False
            for shard in [shard for category in manifest["categories"].values() for shard in category["shards"]]:
                name = "free-catalog/" + shard["name"]
                value = json.loads(objects[name])
                kept = [row for row in value["rows"] if row["question"] != desired]
                if len(kept) != len(value["rows"]):
                    removed = True
                    value["rows"] = kept
                    objects[name] = publication.encoded(value)
                    shard["sha256"] = hashlib.sha256(objects[name]).hexdigest()
                    shard["count"] = len(kept)
            self.assertTrue(removed)
        objects["free-catalog/manifest.json"] = publication.encoded(manifest)
        objects["deployment.json"] = publication.encoded({
            "commit": "a" * 40,
            "files": {"free-catalog/manifest.json": {
                "sha256": hashlib.sha256(objects["free-catalog/manifest.json"]).hexdigest()}},
        })
        return objects

    @staticmethod
    def fetcher(objects):
        def fetch(url):
            prefix = "https://playviralquiz.com/"
            if not url.startswith(prefix):
                raise AssertionError("Unexpected remote URL")
            return objects[url[len(prefix):]]
        return fetch

    def test_local_fifty_with_only_fortynine_deployed_is_not_a_success(self):
        objects = self.remote(omit_one=True)
        with self.assertRaisesRegex(ValueError, "Not all fifty"):
            publication.verify_deployment(self.root, DAY, self.rows, self.fetcher(objects))

    def test_all_fifty_across_deployment_bound_shards_prove_publication(self):
        objects = self.remote()
        result = publication.verify_deployment(self.root, DAY, self.rows, self.fetcher(objects))
        self.assertEqual(result, {"day": DAY, "verified_free_questions": 50, "commit": "a" * 40})

    def test_tampered_shard_or_unbound_manifest_cannot_confirm_publication(self):
        objects = self.remote()
        manifest = json.loads(objects["free-catalog/manifest.json"])
        name = "free-catalog/" + manifest["categories"]["ai"]["shards"][0]["name"]
        tampered = dict(objects)
        tampered[name] += b" "
        with self.assertRaisesRegex(ValueError, "digest mismatch"):
            publication.verify_deployment(self.root, DAY, self.rows, self.fetcher(tampered))
        tampered = dict(objects)
        tampered["free-catalog/manifest.json"] += b" "
        with self.assertRaisesRegex(ValueError, "differs from deployed revision"):
            publication.verify_deployment(self.root, DAY, self.rows, self.fetcher(tampered))


if __name__ == "__main__":
    unittest.main()
