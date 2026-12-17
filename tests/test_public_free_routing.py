"""Offline inventory balancing and immutable publication destination regressions."""
from collections import Counter
from contextlib import redirect_stdout
import copy
import hashlib
import io
import json
from pathlib import Path
import tempfile
import unittest

import daily_free_publication as publication
import daily_question_pipeline as pipeline
import free_catalog_shards as catalog
import public_free_routing as routing
from tests.test_daily_free_publication import accepted_rows, fixture
from tests.test_daily_question_pipeline import FakeAI, FakeGateway, puzzle


class AllocationTests(unittest.TestCase):
    def test_high_existing_logic_is_not_grown_as_fast_as_low_visible_inventory(self):
        visible = {"logic": 307, "trivia": 128, "visual": 126, "featured": 85, "ai": 89}
        plan = routing.daily_targets(visible, {})
        self.assertEqual(plan, {"logic": 1, "math": 20, "patterns": 6, "science": 3, "words": 20})
        self.assertEqual(sum(plan.values()), 50)
        self.assertTrue(all(1 <= count <= 20 for count in plan.values()))
        first = routing.next_batch(visible, {})
        self.assertCountEqual(first, routing.CONTENT_CATEGORIES)
        # Five categories are requested in one existing call, not five new jobs.
        self.assertEqual(len(first), 5)

    def test_water_filling_converges_to_equal_inventory_and_then_adds_ten_each(self):
        visible = {"logic": 307, "trivia": 128, "visual": 126, "featured": 85, "ai": 89}
        old_gap = max(visible.values()) - min(visible.values())
        for _ in range(40):
            plan = routing.daily_targets(visible, {})
            self.assertEqual(sum(plan.values()), 50)
            self.assertTrue(all(1 <= count <= 20 for count in plan.values()))
            for category, count in plan.items():
                visible[routing.public_category(category)] += count
            gap = max(visible.values()) - min(visible.values())
            self.assertLessEqual(gap, old_gap)
            old_gap = gap
        self.assertEqual(len(set(visible.values())), 1)
        self.assertEqual(set(routing.daily_targets(visible, {}).values()), {10})

    def test_checkpoint_counts_are_kept_and_batches_never_overshoot_target_shares(self):
        visible = {"logic": 500, "trivia": 100, "visual": 100, "featured": 100, "ai": 100}
        accepted = {"logic": 18, "math": 3, "science": 1}
        initial = dict(accepted)
        while sum(accepted.values()) < 50:
            batch = routing.next_batch(visible, accepted)
            self.assertTrue(1 <= len(batch) <= 5)
            for category in batch:
                accepted[category] = accepted.get(category, 0) + 1
        self.assertEqual(sum(accepted.values()), 50)
        self.assertTrue(all(accepted[k] >= v for k, v in initial.items()))
        self.assertEqual(accepted["logic"], 18)
        self.assertTrue(all(accepted.get(c, 0) >= 1 for c in routing.CONTENT_CATEGORIES))
        self.assertEqual(routing.next_batch(visible, accepted), [])
        # Historic category metadata is preserved and counted, not discarded.
        legacy = routing.daily_targets(visible, {"trivia": 6})
        self.assertGreaterEqual(legacy["science"], 6)

    def test_inventory_reads_the_real_deduplicated_public_source_after_additions(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp); fixture(root, old_count=5)
            before = routing.visible_inventory(root)
            self.assertEqual(before, {"logic": 0, "trivia": 0, "visual": 0, "featured": 0, "ai": 5})
            old = json.loads((root / "ai-questions.json").read_text())["questions"][0]
            # The same source in another input is one canonical in one category.
            (root / "featured-free.js").write_text("const FREE_FEATURED_QUESTIONS = " + json.dumps([old]) + ";")
            moved = routing.visible_inventory(root)
            self.assertEqual(sum(moved.values()), 5); self.assertEqual(moved["featured"], 1)
            publication.materialize(root, "2030-01-01", accepted_rows(1000))
            after = routing.visible_inventory(root)
            self.assertEqual(sum(after.values()), 55)
            for category in routing.PUBLIC_CATEGORIES:
                self.assertEqual(after[category] - moved[category], 10)
            self.assertNotEqual(routing.daily_targets(before, {}), routing.daily_targets(after, {}))

    def test_invalid_counts_unknown_categories_and_impossible_quotas_fail(self):
        good = dict.fromkeys(routing.PUBLIC_CATEGORIES, 0)
        for visible, accepted, target in [
            ({**good, "memory": 1}, {}, 50), ({**good, "ai": -1}, {}, 50),
            ({**good, "logic": True}, {}, 50), (good, {"reflex": 1}, 50),
            (good, {"logic": 51}, 50), (good, {}, 0)]:
            with self.subTest(visible=visible, accepted=accepted), self.assertRaises(ValueError):
                routing.daily_targets(visible, accepted, target)

    def test_budget_batch_prioritizes_scarcity_from_first_candidate(self):
        stock = {"logic": 300, "math": 90, "patterns": 130, "science": 129, "words": 3}
        self.assertEqual(routing.budget_batch(stock, {}, 50, 5), ["words"] * 5)
        # Preserve the existing diversity ceiling; all slots still individually reviewed.
        self.assertEqual(routing.budget_batch(stock, {"words": 20}, 50, 5), ["math"] * 5)

    def test_plain_text_or_numeric_patterns_do_not_count_as_visual(self):
        row = puzzle(300, category="patterns")
        self.assertTrue(routing.visible_pattern(row))
        row["question"] = ["The sequence adds two each time: 2, 4, 6. What follows?",
                           "这个数列每次加二：2、4、6。下一个数是什么？"]
        self.assertFalse(routing.visible_pattern(row))
        row["question"] = ["A decorative star ★ before a numeric puzzle with no drawn pattern.",
                           "数字题前放一个装饰用的星星★，没有实际图形规律。"]
        self.assertFalse(routing.visible_pattern(row))


class RoutedPublicationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(); self.addCleanup(self.temp.cleanup)
        self.base = Path(self.temp.name); self.root = self.base / "site"; self.root.mkdir()
        fixture(self.root, old_count=5)
        self.day = "2030-01-01"; self.rows = accepted_rows(2000)

    def stage(self, name="catalog"):
        output = self.base / name
        catalog.stage(self.root, output, 10)
        manifest = json.loads((output / "manifest.json").read_text())
        rows = {category: [row for shard in value["shards"]
                          for row in json.loads((output / shard["name"]).read_text())["rows"]]
                for category, value in manifest["categories"].items()}
        return output, manifest, rows

    def test_new_archives_keep_original_ids_and_content_categories_in_real_destinations(self):
        publication.materialize(self.root, self.day, self.rows)
        archive = json.loads((self.root / publication.ARCHIVE_DIR / (self.day + ".json")).read_text())
        self.assertEqual(archive["schema_version"], 2)
        self.assertEqual(archive["routing_policy"], routing.ROUTING_POLICY)
        self.assertEqual({r["id"] for r in archive["rows"]}, {r["id"] for r in self.rows})
        _, manifest, rows = self.stage()
        self.assertEqual({c: v["question_count"] for c, v in manifest["categories"].items()},
                         {"logic": 10, "trivia": 10, "visual": 10, "featured": 10, "ai": 15})
        for accepted in self.rows:
            question = accepted["question"]; category = routing.public_category(question["category"])
            copies = [r for r in rows[category] if r.get("source_id") == accepted["id"]]
            self.assertEqual(len(copies), 1)
            self.assertEqual(copies[0]["content_category"], question["category"])
            self.assertTrue(copies[0]["id"].startswith(category + "-"))
        bank = json.loads((self.root / "ai-questions.json").read_text())
        self.assertEqual(len(bank["questions"]), len(bank["question_categories"]))
        self.assertEqual(Counter(bank["question_categories"]), Counter({"ai": 15, "logic": 10, "trivia": 10, "visual": 10, "featured": 10}))

    def test_published_version_one_archive_and_its_history_ids_never_move(self):
        legacy = publication.archive_record(self.day, self.rows, schema_version=1)
        path = self.root / publication.ARCHIVE_DIR / (self.day + ".json"); path.parent.mkdir()
        path.write_bytes(publication.encoded(legacy)); original = path.read_bytes()
        publication.materialize(self.root, self.day, self.rows)
        _, _, before = self.stage("old-catalog")
        legacy_ids = {row["id"] for row in before["ai"]}
        self.assertEqual(len(legacy_ids), 55)
        publication.materialize(self.root, "2030-01-02", accepted_rows(4000))
        _, _, after = self.stage("new-catalog")
        self.assertEqual(path.read_bytes(), original)
        self.assertTrue(legacy_ids.issubset({row["id"] for row in after["ai"]}))
        self.assertEqual(len(after["ai"]), 65)

    def test_bad_archive_destination_and_forged_quickplay_routes_fail_closed(self):
        publication.materialize(self.root, self.day, self.rows)
        path = self.root / publication.ARCHIVE_DIR / (self.day + ".json")
        original = path.read_bytes(); archive = json.loads(original)
        archive["rows"][0]["public_category"] = "memory"
        path.write_bytes(publication.encoded(archive))
        with self.assertRaisesRegex(ValueError, "destination"):
            catalog.stage(self.root, self.base / "bad-archive")
        path.write_bytes(original)
        bank_path = self.root / "ai-questions.json"; bank = json.loads(bank_path.read_text())
        bank["question_categories"][0] = "visual"
        bank_path.write_bytes(publication.encoded(bank))
        with self.assertRaisesRegex(ValueError, "immutable archive"):
            catalog.stage(self.root, self.base / "bad-quickplay")

    def test_matching_payload_in_wrong_category_is_not_complete_publication(self):
        publication.materialize(self.root, self.day, self.rows)
        output, manifest, rows = self.stage()
        objects = {"free-catalog/" + p.name: p.read_bytes() for p in output.iterdir()}
        original = next(r for r in rows["visual"] if r.get("source_id"))
        # A fake deployment has every body and valid SHA pointers, but routes one
        # reviewed visual source into ai. It still cannot confirm the quota.
        source_pointer = manifest["categories"]["visual"]["shards"][0]
        source_name = "free-catalog/" + source_pointer["name"]
        source = json.loads(objects[source_name])
        source["rows"] = [r for r in source["rows"] if r["id"] != original["id"]]
        objects[source_name] = publication.encoded(source); source_pointer["count"] -= 1
        source_pointer["sha256"] = hashlib.sha256(objects[source_name]).hexdigest()
        destination_pointer = manifest["categories"]["ai"]["shards"][0]
        destination_name = "free-catalog/" + destination_pointer["name"]
        destination = json.loads(objects[destination_name])
        destination["rows"].append({**original, "id": "ai-" + original["id"].split("-", 1)[1]})
        objects[destination_name] = publication.encoded(destination); destination_pointer["count"] += 1
        destination_pointer["sha256"] = hashlib.sha256(objects[destination_name]).hexdigest()
        objects["free-catalog/manifest.json"] = publication.encoded(manifest)
        objects["deployment.json"] = publication.encoded({"commit": "a" * 40, "files": {
            "free-catalog/manifest.json": {"sha256": hashlib.sha256(objects["free-catalog/manifest.json"]).hexdigest()}}})
        with self.assertRaisesRegex(ValueError, "Not all fifty"):
            publication.verify_deployment(self.root, self.day, self.rows,
                lambda url: objects[url.removeprefix("https://playviralquiz.com/")])


class AllocationPipelineTests(unittest.TestCase):
    def test_real_worker_prioritizes_low_inventory_in_both_tiers(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp); fixture(root, old_count=5)
            gateway, ai = FakeGateway(), FakeAI()
            with redirect_stdout(io.StringIO()):
                result = pipeline.DailyPipeline(gateway, ai, root).run("2030-01-01", max_batches=2)
            self.assertEqual(result["accepted"], {"free": 5, "premium": 5})
            free = [r["question"] for r in gateway.accepted if r["question"]["tier"] == "free"]
            premium = [r["question"] for r in gateway.accepted if r["question"]["tier"] == "premium"]
            self.assertNotIn("math", [r["category"] for r in free])
            self.assertCountEqual([r["category"] for r in premium], routing.CONTENT_CATEGORIES)
            self.assertEqual(ai.calls, 6)  # existing generate/blind/editorial per batch

    def test_unrendered_visual_candidate_stops_before_paid_independent_review(self):
        class UnrenderedAI:
            calls = 0
            def invoke(self, stage, tier, payload):
                self.calls += 1
                if stage != "generate":
                    raise AssertionError("Unrendered visual candidate reached paid review")
                raw = puzzle(99999)
                raw["category"] = "patterns"; raw.pop("id"); raw.pop("tier")
                raw["hints"] = []
                return {"questions": [raw]}, "synthetic-unrendered-visual"
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp); fixture(root, old_count=5)
            gateway, ai = FakeGateway(), UnrenderedAI()
            with redirect_stdout(io.StringIO()) as logs:
                result = pipeline.DailyPipeline(gateway, ai, root).run("2030-01-01", max_batches=1)
            self.assertEqual(result["accepted"], {"free": 0, "premium": 0})
            self.assertEqual(ai.calls, 1)
            self.assertIn("quality_visual_symbols_required", logs.getvalue())
            self.assertNotIn("directed-label", logs.getvalue())


if __name__ == "__main__":
    unittest.main()
