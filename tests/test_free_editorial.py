"""Editorial corrections are public projections of unchanged accepted Free rows."""
import copy
import hashlib
import json
from pathlib import Path
import tempfile
import unittest

import build_site
import daily_free_publication as publication
import free_editorial
from tests.test_daily_free_publication import DAY, accepted_rows, fixture, bytes_snapshot


class FreeEditorialTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        base = Path(temp.name)
        self.root, self.dest = base / "source", base / "published"
        self.root.mkdir()
        fixture(self.root)
        (self.root / "index.html").write_text('<script>const VERSION = "3.6"</script>')
        (self.root / "free-library.html").write_text("<main></main>")
        self.rows = accepted_rows()[:7]
        publication.materialize(self.root, DAY, self.rows)
        self.archive = self.root / "free-daily-archive" / (DAY + ".json")
        self.original = json.loads(self.archive.read_text())["rows"][0]
        question = copy.deepcopy(self.original["question"])
        question[2][0] = question[2][0].split("|")[0] + "|修订后的第一项"
        self.entry = {"id": self.original["id"],
                      "source_sha256": publication.digest(self.original["question"]),
                      "question": question,
                      "explanation": ["Use the given order to check each choice.", "按题目指定的顺序逐一核对选项。"]}
        self.fixes = self.root / free_editorial.FIXES
        self.fixes.write_bytes(publication.encoded([self.entry]))

    def verify(self):
        return publication.verify_deployment(
            self.root, DAY, self.rows,
            lambda url: (self.dest / url.removeprefix("https://playviralquiz.com/")).read_bytes())

    def test_unchanged_source_and_all_public_outputs(self):
        before = bytes_snapshot(self.root)
        build_site.build(self.root, self.dest, "a" * 40)
        self.assertEqual(before, bytes_snapshot(self.root))
        self.assertFalse((self.dest / free_editorial.FIXES).exists())
        daily = json.loads((self.dest / "daily-questions.json").read_text())
        bank = json.loads((self.dest / "ai-questions.json").read_text())
        self.assertIn(self.entry["question"], bank["questions"])
        self.assertNotIn(self.original["question"], bank["questions"])
        index = daily["general"].index(self.entry["question"])
        self.assertEqual(daily["general_explanations"][index], self.entry["explanation"])
        status = json.loads((self.dest / "daily-status.json").read_text())
        old = json.loads((self.root / "daily-status.json").read_text())
        old["content_sha256"] = publication.digest(daily)
        self.assertEqual(status, old)
        self.assertEqual(self.verify()["verified_free_questions"], 7)
        self.assertEqual(publication.materialize(self.root, DAY, self.rows)["changed_files"], [])

    def test_correction_does_not_repair_or_replace_a_damaged_receipt(self):
        path = self.root / "daily-status.json"
        status = json.loads(path.read_text())
        status["automated_review"]["archive_sha256"] = "0" * 64
        path.write_bytes(publication.encoded(status))
        with self.assertRaisesRegex(ValueError, "archive receipt mismatch"):
            build_site.build(self.root, self.dest, "a" * 40)

    def test_unrevised_publication_does_not_prove_correction(self):
        self.fixes.write_text("[]")
        build_site.build(self.root, self.dest, "b" * 40)
        self.fixes.write_bytes(publication.encoded([self.entry]))
        with self.assertRaisesRegex(ValueError, "Not all accepted"):
            self.verify()

    def test_wrong_explanation_fails_even_if_shard_and_manifest_hashes_match(self):
        build_site.build(self.root, self.dest, "b" * 40)
        path = self.dest / "free-catalog" / "manifest.json"
        manifest = json.loads(path.read_text())
        for pointer in manifest["categories"][self.original["public_category"]]["shards"]:
            file = path.parent / pointer["name"]
            shard = json.loads(file.read_text())
            for record in shard["rows"]:
                if record.get("source_id") == self.entry["id"]:
                    record["explanation"]["zh-CN"] = "错误版本"
            file.write_bytes(publication.encoded(shard))
            pointer["sha256"] = hashlib.sha256(file.read_bytes()).hexdigest()
        path.write_bytes(publication.encoded(manifest))
        deployment = self.dest / "deployment.json"
        receipt = json.loads(deployment.read_text())
        receipt["files"]["free-catalog/manifest.json"]["sha256"] = hashlib.sha256(path.read_bytes()).hexdigest()
        deployment.write_bytes(publication.encoded(receipt))
        with self.assertRaisesRegex(ValueError, "explanation mismatch"):
            self.verify()

    def test_invalid_id_digest_answer_and_choices_fail_closed(self):
        q = self.entry["question"]
        for updates in ({"id": "unknown"}, {"source_sha256": "0" * 64}, {"private_notes": "no"},
                        {"question": [*q[:3], (q[3] + 1) % 4]},
                        {"question": [*q[:2], ["A|甲", "B|甲", "C|丙", "D|丁"], q[3]]},
                        {"question": [*q[:2], ["A|甲", "A|乙", "C|丙", "D|丁"], q[3]]},
                        {"explanation": ["Missing translation", "  "]}):
            with self.subTest(fields=updates):
                self.fixes.write_bytes(publication.encoded([{**self.entry, **updates}]))
                with self.assertRaises(ValueError):
                    free_editorial.corrections(self.root)
        self.fixes.write_bytes(publication.encoded([self.entry] * 2))
        with self.assertRaises(ValueError):
            free_editorial.corrections(self.root)

    def test_pre_daily_source_requires_exact_original_and_preserves_index(self):
        from free_catalog_shards import fingerprint
        legacy = self.archive.parent / "previously-reviewed.json"
        original = json.loads(legacy.read_text())["questions"][0]
        updated = copy.deepcopy(original)
        updated[0] = "Which answer is listed first?"
        updated[1] = "哪个选项排在第一位？"
        entry = {**self.entry, "id": "fq-legacy-" + fingerprint(original)[:32],
                 "source_sha256": publication.digest(original), "question": updated}
        self.fixes.write_bytes(publication.encoded([self.entry, entry]))
        before = bytes_snapshot(self.root)
        build_site.build(self.root, self.dest, "a" * 40)
        self.assertEqual(before, bytes_snapshot(self.root))
        self.assertIn(updated, json.loads((self.dest / "ai-questions.json").read_text())["questions"])
        for change in ({"source_sha256": "0" * 64}, {"id": "fq-legacy-" + "0" * 32},
                       {"question": [*updated[:3], (updated[3] + 1) % 4]}):
            self.fixes.write_bytes(publication.encoded([{**entry, **change}]))
            with self.assertRaises(ValueError):
                free_editorial.corrections(self.root)

class PromotedReadingTests(unittest.TestCase):
    def test_promoted_edits_only_touch_prompts_and_are_idempotent(self):
        root = Path(__file__).resolve().parents[1]
        source = (root / "questions.js").read_text(encoding="utf-8")
        revised = free_editorial.classic_copy(source)
        self.assertEqual(free_editorial.classic_copy(revised), revised)
        self.assertEqual(free_editorial.public_copies(root)["questions.js"], revised.encode())
        def unpack(s):
            return json.JSONDecoder().raw_decode(s, len("const data = "))[0]
        keys = set()
        for before, after in zip(unpack(source), unpack(revised), strict=True):
            self.assertEqual(before["id"], after["id"])
            for a, b in zip(before["q"], after["q"], strict=True):
                if a != b:
                    keys.add(publication.digest(a))
                    self.assertEqual(a[2:], b[2:])
                    self.assertTrue(all(0 < len(t) <= 350 for t in b[:2]))
        self.assertEqual(keys, set(free_editorial._PROMOTED_PROMPTS))
        self.assertEqual(len(keys), 14)
