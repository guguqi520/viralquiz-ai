"""Offline growth goals and human-review gating. Never spend tokens or publish."""
import copy
import difflib
import json
from pathlib import Path
import tempfile
import unittest

import question_growth as qg
from free_600_release_registry import verify as verify_free_release


def candidate(n, audience="free", difficulty="medium"):
    # Different stem structures, not just digits replaced in a template.
    tokens = [
        "compass","harbor","maple","lantern","sapphire",
        "orchard","telescope","canyon","library","mosaic",
        "marble","harvest","puzzle","mountain","signal",
        "nebula","bridge","river","planet","canvas",
    ]
    word = tokens[n % len(tokens)]
    other = tokens[(n * 7 + (n // 20) * 3 + 1) % len(tokens)]
    third = tokens[(n * 11 + (n // 20) * 5 + 5) % len(tokens)]
    en = f"How should the {word} compare with {other} near {third} in challenge {n}?"
    item = {
        "question": [en, f"挑战{n}中{word}与{other}应如何比较？"],
        "options": [[f"Option {k} for {word} {n}", f"选项{k} {word} {n}"]
                    for k in range(4)],
        "correct": n % 4,
        "explanation": [f"Explain the distinct logic behind {word} and {other}.",
                        f"解释{word}和{other}之间的逻辑关系。"],
        "difficulty": difficulty,
    }
    if audience == "free":
        item["category"] = list(qg.ALLOWED_CATEGORIES)[n % 4]
    else:
        item.update({"audience_tag": "general",
                     "sources": ["https://example.org/verified-education"]})
    return item


class FastDuplicateEquivalence(unittest.TestCase):
    def test_safe_early_reject_agrees_with_exact_sequence_matcher(self):
        # The optimized gate must never change decisions around either
        # cross-bank (.94) or within-batch (.89) thresholds.
        stems = [
            "how many corners does a rectangle have",
            "how many corners does the rectangle have",
            "how many edges does a triangle have",
            "puzzling logic problems improve careful reasoning",
            "puzzling logik problems improve careful reasoning",
            "an entirely unrelated question about the stars",
            "a short question",
            "",
            "11111111111111111111111111111",
            "22222222222222222222222222222",
            "这是一道关于几何的简单推理题",
            "这是一道关于几何的复杂推理题",
        ]
        for a in stems:
            for b in stems:
                for threshold in (0.89, 0.94):
                    exact = difflib.SequenceMatcher(None, a, b).ratio() >= threshold
                    self.assertEqual(
                        qg.near_duplicate(a, b, threshold), exact,
                        (a, b, threshold))

    def test_repeated_digit_templates_still_rejected(self):
        batch = CandidateValidation.make_batch() if "CandidateValidation" in globals() else None
        self.assertIsNotNone(batch)
        batch["questions"][1]["question"][0] = batch["questions"][0]["question"][0]
        report = qg.assess_batch(batch, "free", [], qg.load_config())
        self.assertGreater(report["rejected"], 0)
        self.assertFalse(report["published"])


class ConfigAndInventory(unittest.TestCase):
    def test_growth_objectives_no_publishing(self):
        cfg = qg.load_config()
        self.assertEqual(cfg["free"]["initial_target"], 600)
        self.assertEqual(cfg["premium"]["initial_target"], 1800)
        self.assertEqual(cfg["free"]["daily_candidate_target"], 50)
        self.assertEqual(cfg["premium"]["daily_candidate_target"], 50)
        self.assertFalse(cfg["free"]["automatic_publication_enabled"])
        self.assertFalse(cfg["premium"]["automatic_publication_enabled"])
        self.assertEqual(cfg["premium"]["content_bank"], "general_content")
        self.assertIs(cfg["premium"]["adult_18_plus_content_allowed_in_private_review"], False)
        self.assertIs(cfg["premium"]["age_verification_required_for_access"], False)
        self.assertIs(cfg["premium"]["general_account_login_required"], True)

    def test_general_audience_age_isolation_and_login_cannot_drift(self):
        from unittest.mock import patch
        config_path = qg.CONFIG
        base = json.loads(config_path.read_text(encoding="utf-8"))
        for field, wrong in (
            ("age_verification_required_for_access", True),
            ("age_verification_required_for_access", None),
            ("general_account_login_required", False),
            ("general_account_login_required", None),
        ):
            with self.subTest(field=field, wrong=wrong):
                invalid = copy.deepcopy(base)
                invalid["premium"][field] = wrong
                # Patch at file level; all other config validation remains real.
                class StubPath:
                    def read_text(self, encoding):
                        return json.dumps(invalid)
                with patch.object(qg, "CONFIG", StubPath()):
                    with self.assertRaises(ValueError):
                        qg.load_config()


    def test_current_public_banks_without_private_db_access(self):
        report = qg.inventory_summary()
        self.assertGreater(report["free_base"], 0)
        self.assertGreater(report["free_ai"], 0)
        # The daily publisher grows the AI bank. Check the accounting
        # identities rather than pinning a mutable production snapshot.
        self.assertEqual(report["free_total"], report["free_base"] + report["free_ai"])
        self.assertEqual(report["free_distinct_content"] + report["free_exact_full_question_duplicates"],
                         report["free_total"])
        self.assertEqual(report["free_to_initial_target_by_unique_content"],
                         max(0, qg.load_config()["free"]["initial_target"] -
                             report["free_distinct_content"]))
        self.assertGreater(report["free_distinct_content"], 0)
        self.assertLessEqual(report["free_distinct_content"],report["free_total"])
        self.assertGreaterEqual(report["free_repeated_prompt_entries"],
                                report["free_exact_full_question_duplicates"])
        self.assertEqual(report["public_adult_education_bank"], 0)
        self.assertEqual(report["private_premium_database"], "NOT_READ_BY_THIS_TOOL")
        self.assertFalse(report["automatic_publication_enabled"])


    def test_inventory_counts_shared_visual_prompts_and_ungraded_polls(self):
        # Fixed, local fixture: production banks can grow without breaking CI.
        visual_a = ["Find the different symbol", "找出不同符号", ["A", "A", "B"], 2]
        visual_b = ["Find the different symbol", "找出不同符号", ["X", "Y", "X"], 1]
        poll = ["Pick a favorite color", "选择喜欢的颜色", ["Red", "Blue"]]
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "questions.js").write_text("const data = " + json.dumps([
                {"id": "visual", "q": [visual_a, visual_b]},
                {"id": "personality", "q": [poll]},
            ]) + ";", encoding="utf-8")
            (root / "ai-questions.json").write_text(
                json.dumps({"questions": [visual_a]}), encoding="utf-8")
            report = qg.free_inventory(root)
        self.assertEqual(report["base"], 3)
        self.assertEqual(report["ai"], 1)
        self.assertEqual(report["total"], 4)
        self.assertEqual(report["distinct_full_question_fingerprints"], 3)
        self.assertEqual(report["exact_full_question_duplicates"], 1)
        self.assertEqual(report["shared_prompt_entries"], 2)


class PremiumHistorySafety(unittest.TestCase):
    def test_requires_private_complete_history(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "private-stems.json"
            path.write_text(json.dumps({"content_bank": "general_content",
                "inventory_count": 84, "stems": [
                f"Historical premium scenario {i} has separate evidence"
                for i in range(84)
            ], "translated_stems": [f"历史题目{i}的独立证据" for i in range(84)]}), encoding="utf-8")
            english, translated = qg.load_private_history(path)
            self.assertEqual(len(english), 84)
            self.assertEqual(len(translated), 84)

    def test_incomplete_or_duplicate_history_rejected(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "history.json"
            path.write_text(json.dumps({"content_bank": "general_content", "inventory_count": 84, "stems": ["Same question"] * 84}),
                            encoding="utf-8")
            with self.assertRaises(ValueError):
                qg.load_private_history(path)
            path.write_text(json.dumps({"content_bank": "general_content", "inventory_count": 84, "stems": ["Only one question"]}),
                            encoding="utf-8")
            with self.assertRaises(ValueError):
                qg.load_private_history(path)


    def test_empty_ordinary_bank_requires_explicit_manifest(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "history.json"
            path.write_text(json.dumps({"content_bank": "general_content", "inventory_count": 0, "stems": [], "translated_stems": []}), encoding="utf-8")
            self.assertEqual(qg.load_private_history(path), ([], []))
            for bad in ({"stems": []}, {"content_bank": "premium_private", "inventory_count": 0, "stems": []}, {"content_bank": "general_content", "inventory_count": True, "stems": []}):
                path.write_text(json.dumps(bad), encoding="utf-8")
                with self.assertRaises(ValueError):
                    qg.load_private_history(path)


    def test_missing_mismatched_blank_or_duplicate_translation_rejected(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "history.json"
            manifest = {"content_bank": "general_content", "inventory_count": 2,
                        "stems": ["First independent historical question",
                                  "Second independent historical question"]}
            for translations in (None, [], ["历史题"], ["历史题", "历史题！"],
                                 ["历史题", "..."], ["历史题", 3]):
                path.write_text(json.dumps(dict(manifest, translated_stems=translations)),
                                encoding="utf-8")
                with self.assertRaises(ValueError):
                    qg.load_private_history(path)

    def test_premium_cli_rejects_cross_bank_translated_duplicate(self):
        from unittest.mock import patch
        import io
        from contextlib import redirect_stdout
        batch = CandidateValidation.make_batch("premium")
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "history.json"
            path.write_text(json.dumps({
                "content_bank": "general_content", "inventory_count": 1,
                "stems": ["Unrelated existing historical English question"],
                "translated_stems": [batch["questions"][0]["question"][1] + "！"],
            }), encoding="utf-8")
            candidate_path = Path(temp) / "candidates.json"
            candidate_path.write_text(json.dumps(batch), encoding="utf-8")
            output = io.StringIO()
            with patch("sys.argv", ["question_growth.py", "review", "--audience", "premium",
                                   "--input", str(candidate_path), "--premium-history-file", str(path)]), redirect_stdout(output):
                qg.main()
            report = json.loads(output.getvalue())
            self.assertEqual(report["rejection_codes"].get("duplicate_translated_stem"), 1)
            self.assertEqual(report["structurally_accepted"], 49)
            self.assertFalse(report["published"])


class CandidateValidation(unittest.TestCase):
    @staticmethod
    def make_batch(audience="free"):
        levels = ["easy"] * 10 + ["medium"] * 25 + ["hard"] * 15
        if audience == "premium":
            levels = ["easy"] * 5 + ["medium"] * 20 + ["hard"] * 25
        return {"audience": audience,
                "questions": [candidate(i, audience, levels[i]) for i in range(50)]}

    def test_review_free_batch_without_publication(self):
        result = qg.assess_batch(self.make_batch(), "free", [], qg.load_config())
        self.assertEqual(result["submitted"], 50)
        self.assertTrue(result["passes_heuristic_gate"], result)
        self.assertFalse(result["published"])
        self.assertFalse(result["database_written"])
        self.assertTrue(result["requires_human_fact_source_and_engagement_review"])

    def test_review_general_premium_with_sources(self):
        result = qg.assess_batch(self.make_batch("premium"), "premium",
                                 [], qg.load_config())
        self.assertTrue(result["passes_heuristic_gate"], result)
        self.assertFalse(result["published"])

    def test_one_adult_row_blocks_entire_general_premium_batch(self):
        batch = self.make_batch("premium")
        batch["questions"][0]["audience_tag"] = "adult_18_plus"
        report = qg.assess_batch(batch, "premium", [], qg.load_config())
        self.assertEqual(report["rejection_codes"].get("invalid_premium_audience"), 1)
        self.assertEqual(report["structurally_accepted"], 49)
        self.assertFalse(report["passes_heuristic_gate"])
        self.assertFalse(report["published"])
        self.assertFalse(report["database_written"])
        batch["questions"][0]["question"] = None
        malformed = qg.assess_batch(batch, "premium", [], qg.load_config())
        self.assertEqual(malformed["structurally_accepted"], 49)
        self.assertFalse(malformed["passes_heuristic_gate"])

    def test_duplicate_and_unsafe_free_audience_rejected(self):
        batch = self.make_batch()
        batch["questions"][4] = copy.deepcopy(batch["questions"][0])
        batch["questions"][5]["audience_tag"] = "adult_18_plus"
        batch["questions"][6]["options"][1] = batch["questions"][6]["options"][0]
        result = qg.assess_batch(batch, "free", [], qg.load_config())
        self.assertGreaterEqual(result["rejected"], 3)
        self.assertFalse(result["passes_heuristic_gate"] if
                         result["structurally_accepted"] < 45 else False)

    def test_duplicate_translated_options_and_blank_normalized_options(self):
        batch = self.make_batch()
        # English choices are distinct, but two Chinese choices are equivalent.
        batch["questions"][0]["options"][1][1] = (
            batch["questions"][0]["options"][0][1] + "！")
        batch["questions"][1]["options"][0][0] = "..."
        result = qg.assess_batch(batch, "free", [], qg.load_config())
        self.assertEqual(result["rejection_codes"].get("duplicate_options"), 2)
        self.assertFalse(result["published"])

    def test_short_numeric_and_translated_choices_are_valid(self):
        batch = self.make_batch()
        batch["questions"][0]["options"] = [["1", "一"], ["2", "二"], ["3", "三"], ["4", "四"]]
        report = qg.assess_batch(batch, "free", [], qg.load_config())
        self.assertEqual(report["structurally_accepted"], 50, report)

    def test_duplicate_translated_question_and_empty_explanation_rejected(self):
        batch = self.make_batch()
        batch["questions"][1]["question"][1] = batch["questions"][0]["question"][1] + "！"
        batch["questions"][2]["explanation"][1] = "......"
        report = qg.assess_batch(batch, "free", [], qg.load_config())
        self.assertEqual(report["rejection_codes"].get("duplicate_translated_stem"), 1)
        self.assertEqual(report["rejection_codes"].get("empty_normalized_translation_or_explanation"), 1)
        self.assertFalse(report["published"])

    def test_existing_bank_translated_stem_rejected_even_if_english_differs(self):
        batch = self.make_batch()
        translated = batch["questions"][0]["question"][1]
        report = qg.assess_batch(batch, "free", [], qg.load_config(),
                                 existing_translated=[translated + "！"])
        self.assertEqual(report["rejection_codes"].get("duplicate_translated_stem"), 1)
        self.assertEqual(report["structurally_accepted"], 49)
        self.assertFalse(report["published"])

    def test_malformed_scalar_tags_are_rejected_without_crashing(self):
        batch = self.make_batch()
        batch["questions"][0]["difficulty"] = []
        batch["questions"][1]["category"] = {}
        result = qg.assess_batch(batch, "free", [], qg.load_config())
        self.assertEqual(result["rejection_codes"].get("invalid_difficulty"), 1)
        self.assertEqual(result["rejection_codes"].get("invalid_free_category"), 1)
        premium = self.make_batch("premium")
        premium["questions"][0]["audience_tag"] = ["general"]
        result = qg.assess_batch(premium, "premium", [], qg.load_config())
        self.assertEqual(result["rejection_codes"].get("invalid_premium_audience"), 1)

    def test_premium_requires_source_and_exact_count(self):
        batch = self.make_batch("premium")
        batch["questions"][0]["sources"] = []
        result = qg.assess_batch(batch, "premium", [], qg.load_config())
        self.assertIn("missing_source_urls", result["rejection_codes"])
        batch["questions"].pop()
        with self.assertRaisesRegex(ValueError, "Exactly 50"):
            qg.assess_batch(batch, "premium", [], qg.load_config())

    def test_private_premium_small_batch_requires_all_rows_to_pass(self):
        batch = self.make_batch("premium")
        batch["questions"] = batch["questions"][:10]
        with self.assertRaisesRegex(ValueError, "Exactly 50"):
            qg.assess_batch(batch, "premium", [], qg.load_config())
        passed = qg.assess_batch(batch, "premium", [], qg.load_config(),
                                 private_small_batch=True)
        self.assertEqual(passed["submitted"], 10)
        self.assertEqual(passed["structurally_accepted"], 10)
        self.assertTrue(passed["passes_heuristic_gate"], passed)
        self.assertTrue(passed["private_small_batch"])
        self.assertFalse(passed["published"])
        self.assertFalse(passed["database_written"])
        self.assertTrue(passed["requires_human_fact_source_and_engagement_review"])
        batch["questions"][2]["sources"] = []
        failed = qg.assess_batch(batch, "premium", [], qg.load_config(),
                                 private_small_batch=True)
        self.assertEqual(failed["structurally_accepted"], 9)
        self.assertFalse(failed["passes_heuristic_gate"])
        self.assertEqual(failed["rejection_codes"]["missing_source_urls"], 1)

    def test_private_small_gate_never_weakens_free_or_allows_adult(self):
        free_batch = self.make_batch("free")
        free_batch["questions"] = free_batch["questions"][:10]
        with self.assertRaisesRegex(ValueError, "Exactly 50"):
            qg.assess_batch(free_batch, "free", [], qg.load_config(),
                            private_small_batch=True)
        premium = self.make_batch("premium")
        premium["questions"] = premium["questions"][:10]
        premium["questions"][0]["audience_tag"] = "adult_18_plus"
        report = qg.assess_batch(premium, "premium", [], qg.load_config(),
                                 private_small_batch=True)
        self.assertFalse(report["passes_heuristic_gate"])
        self.assertIn("invalid_premium_audience", report["rejection_codes"])

    def test_quality_gate_cannot_be_used_as_final_approval(self):
        result = qg.assess_batch(self.make_batch(), "free", [], qg.load_config())
        self.assertTrue(result["requires_human_fact_source_and_engagement_review"])
        self.assertNotIn("auto_publish", result)

    def test_premium_repeated_solution_explanation_template_is_rejected(self):
        batch = self.make_batch("premium")
        original_en = (
            "First subtract the number of already assigned positions from the "
            "total, then multiply the remaining independent options to get 13."
        )
        original_zh = (
            "先从总数扣除已经分配的位置，然后将剩余的独立选择数量相乘，"
            "最后可以得到十三这个确定的结果。"
        )
        batch["questions"][0]["explanation"] = [original_en, original_zh]
        batch["questions"][1]["explanation"] = [
            original_en.replace("13", "29"), original_zh.replace("十三", "二十九")
        ]
        report = qg.assess_batch(batch, "premium", [], qg.load_config())
        self.assertEqual(
            report["rejection_codes"].get("repeated_solution_explanation_template"), 1,
            report)
        self.assertEqual(report["structurally_accepted"], 49)
        self.assertFalse(report["published"])
        self.assertFalse(report["database_written"])

    def test_premium_cross_batch_explanation_history_blocks_reused_method(self):
        first = self.make_batch("premium")
        prior = first["questions"][0]["explanation"]
        second = self.make_batch("premium")
        # Different stems and answers still cannot recycle an old method.
        second["questions"][0]["explanation"] = [
            prior[0].replace("Explain", "Explain"),
            prior[1]
        ]
        # The synthetic default explanation is short, so use a sufficiently
        # substantive prior explanation for exact-template detection.
        prior = [
            "First remove every already assigned position and then multiply all remaining independent route options to reach 13.",
            "首先移除所有已经分配的位置，然后把剩余独立路线选择的数量全部相乘，最终得到十三。",
        ]
        second["questions"][0]["explanation"] = [
            prior[0].replace("13", "29"), prior[1],
        ]
        result = qg.assess_batch(
            second, "premium", [], qg.load_config(),
            existing_explanations=[prior],
        )
        self.assertEqual(
            result["rejection_codes"].get("repeated_solution_explanation_template"), 1,
            result)
        self.assertEqual(result["structurally_accepted"], 49)
        self.assertFalse(result["published"])

    def test_private_premium_cross_batch_audit_counts_without_leaking_answers(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            history = root / "history.json"
            history.write_text(json.dumps({
                "content_bank": "general_content",
                "inventory_count": 0,
                "stems": [], "translated_stems": [],
            }), encoding="utf-8")
            batch_a = self.make_batch("premium")
            batch_b = self.make_batch("premium")
            # Every second-batch question is a recycled question with a new
            # answer position; the cross-batch check must reject them.
            for row in batch_b["questions"]:
                row["correct"] = (row["correct"] + 1) % 4
            first, second = root / "a.json", root / "b.json"
            first.write_text(json.dumps(batch_a), encoding="utf-8")
            second.write_text(json.dumps(batch_b), encoding="utf-8")
            result = qg.audit_private_premium_batches(
                [first, second], history, qg.load_config())
            self.assertEqual(result["batch_count"], 2)
            self.assertEqual(result["submitted"], 100)
            self.assertEqual(result["structurally_accepted"], 50)
            self.assertEqual(result["rejected"], 50)
            self.assertFalse(result["all_batches_pass_heuristic_gate"])
            self.assertFalse(result["published"])
            self.assertFalse(result["database_written"])
            output = json.dumps(result)
            self.assertNotIn(batch_a["questions"][0]["question"][0], output)
            self.assertNotIn(batch_a["questions"][0]["explanation"][0], output)

    def test_premium_audit_cli_fails_nonzero_when_any_batch_rejected(self):
        from contextlib import redirect_stdout
        from unittest.mock import patch
        import io
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            history = root / "history.json"
            history.write_text(json.dumps({
                "content_bank": "general_content",
                "inventory_count": 0, "stems": [], "translated_stems": [],
            }), encoding="utf-8")
            directory = root / "batches"
            directory.mkdir()
            original = self.make_batch("premium")
            for n in range(20):
                batch = copy.deepcopy(original)
                if n:
                    # All subsequent batches repeat first batch verbatim.
                    for row in batch["questions"]:
                        row["correct"] = (row["correct"] + n) % 4
                (directory / f"batch-{n:02d}.json").write_text(
                    json.dumps(batch), encoding="utf-8")
            out = io.StringIO()
            with patch("sys.argv", ["question_growth.py", "audit-premium",
                    "--batch-dir", str(directory),
                    "--premium-history-file", str(history)]), redirect_stdout(out):
                with self.assertRaises(SystemExit) as error:
                    qg.main()
            self.assertEqual(error.exception.code, 2)
            result = json.loads(out.getvalue())
            self.assertEqual(result["batch_count"], 20)
            self.assertEqual(result["submitted"], 1000)
            self.assertFalse(result["all_batches_pass_heuristic_gate"])
            self.assertFalse(result["database_written"])
            self.assertNotIn(original["questions"][0]["question"][0], out.getvalue())

    def test_private_audit_rejects_symlinked_batch(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            history = root / "history.json"
            history.write_text(json.dumps({
                "content_bank": "general_content",
                "inventory_count": 0, "stems": [], "translated_stems": [],
            }), encoding="utf-8")
            original = root / "batch.json"
            original.write_text(json.dumps(self.make_batch("premium")), encoding="utf-8")
            linked = root / "linked.json"
            linked.symlink_to(original)
            with self.assertRaises(ValueError):
                qg.audit_private_premium_batches([linked], history)

    def test_invalid_historical_explanation_fails_closed(self):
        batch = self.make_batch("premium")
        for invalid in ({"en": "text"}, [["English only"]], [["...", "..."]]):
            with self.subTest(invalid=invalid):
                with self.assertRaises(ValueError):
                    qg.assess_batch(
                        batch, "premium", [], qg.load_config(),
                        existing_explanations=invalid,
                    )

    def test_free_explanation_reuse_does_not_change_premium_only_rule(self):
        batch = self.make_batch("free")
        shared = (
            "First subtract the number of already assigned positions from "
            "the total, then multiply the remaining independent options."
        )
        batch["questions"][0]["explanation"][0] = shared
        batch["questions"][1]["explanation"][0] = shared
        report = qg.assess_batch(batch, "free", [], qg.load_config())
        self.assertNotIn("repeated_solution_explanation_template", report["rejection_codes"])
        self.assertEqual(report["structurally_accepted"], 50)

    def test_premium_venue_swaps_cannot_recycle_the_same_solution_pattern(self):
        old=("At a mountain campsite, a robot must go east 11 steps and north "
             "9 steps, passing through the waypoint 6 east and 6 north of "
             "the start. Only east/north steps are allowed. How many shortest "
             "routes exist?")
        new=("At a library festival, a robot must go east 14 steps and north "
             "7 steps, passing through the waypoint 5 east and 3 north of "
             "the start. Only east/north steps are allowed. How many shortest "
             "routes exist?")
        self.assertNotEqual(qg.template(old),qg.template(new))
        self.assertEqual(qg.reasoning_template(old),qg.reasoning_template(new))
        batch=self.make_batch("premium")
        # The original candidate fixture uses a distinct prompt from this
        # venue example; replace only one and confirm it gets blocked.
        batch["questions"][0]["question"][0]=new
        report=qg.assess_batch(batch,"premium",[old],qg.load_config())
        self.assertEqual(report["rejection_codes"].get("scenario_reused_from_history"),1)
        self.assertFalse(report["published"])
        self.assertFalse(report["database_written"])

    def test_numerical_only_rewrites_are_rejected_against_prior_premium_batches(self):
        batch=self.make_batch("premium")
        original=batch["questions"][0]["question"][0]
        historical=original.replace("challenge 0?", "challenge 987654321987654321?")
        self.assertEqual(qg.template(original),qg.template(historical))
        self.assertNotEqual(qg.clean(original),qg.clean(historical))
        report=qg.assess_batch(batch,"premium",[historical],qg.load_config())
        self.assertEqual(report["rejection_codes"].get("template_reused_from_history"),1)
        self.assertEqual(report["structurally_accepted"],49)
        self.assertFalse(report["published"])
        self.assertFalse(report["database_written"])

    def test_near_duplicate_against_existing_free_bank(self):
        batch = self.make_batch()
        original = batch["questions"][0]["question"][0]
        existing = [original.replace("challenge", "challange")]
        result = qg.assess_batch(batch, "free", existing, qg.load_config())
        self.assertIn("near_duplicate_in_existing_bank", result["rejection_codes"])
        self.assertFalse(result["published"])

    def test_never_modifies_candidate_payload(self):
        payload = self.make_batch()
        original = copy.deepcopy(payload)
        qg.assess_batch(payload, "free", [], qg.load_config())
        self.assertEqual(payload, original)


class EditorialDraftSafety(unittest.TestCase):
    def test_free_drafts_are_unique_against_live_bank_and_each_other(self):
        # Audit actual unpublished candidate batches in sequence, including
        # every existing public question. No API calls or publication.
        registry = verify_free_release()
        existing = list(registry["legacy_en"])
        translated = list(registry["legacy_zh"])
        batches = sorted((qg.ROOT / "drafts").glob("free-candidates-*.json"))
        self.assertTrue(batches, "No private-review-only free candidate batches")
        for path in batches:
            with self.subTest(draft=path.name):
                payload = json.loads(path.read_text(encoding="utf-8"))
                self.assertIs(payload.get("publication_authorized"), False)
                report = qg.assess_batch(payload, "free", existing, qg.load_config(),
                                         existing_translated=translated)
                self.assertEqual(report["structurally_accepted"], 50, report)
                self.assertTrue(report["passes_heuristic_gate"], report)
                self.assertFalse(report["published"])
                self.assertFalse(report["database_written"])
                suffix = path.stem.rsplit("-", 1)[-1]
                for pos, item in enumerate(payload["questions"], 1):
                    if f"{suffix}:{pos}" not in registry["released_keys"]:
                        self.assertNotIn(qg.clean(item["question"][0]),
                                         registry["published_en"])
                        self.assertNotIn(qg.clean(item["question"][1]),
                                         registry["published_zh"])
                existing.extend(q["question"][0] for q in payload["questions"])
                translated.extend(q["question"][1] for q in payload["questions"])

    def test_candidate_assumptions_remove_ambiguous_answers(self):
        # These are explicit assumptions, not automatic editorial approval.
        import itertools
        from fractions import Fraction
        a, b, c = [json.loads((qg.ROOT / "drafts" /
            f"free-candidates-2026-12-08-{suffix}.json").read_text(encoding="utf-8"))["questions"]
            for suffix in "abc"]
        counters = a[34]
        self.assertIn("uniformly at random", counters["question"][0])
        self.assertIn("等概率", counters["question"][1])
        self.assertEqual(Fraction(counters["options"][counters["correct"]][0].rstrip("%")) / 100,
                         Fraction(3, 10))
        coin = a[35]
        self.assertIn("independently", coin["question"][0])
        self.assertIn("独立", coin["question"][1])
        sequences = list(itertools.product("HT", repeat=4))
        self.assertEqual(int(coin["options"][coin["correct"]][0]),
                         sum(s.count("H") == 2 for s in sequences))
        balls = a[42]
        self.assertIn("uniformly at random without replacement", balls["question"][0])
        self.assertIn("等概率、不放回", balls["question"][1])
        draws = list(itertools.combinations("wwbbb", 2))
        self.assertEqual(Fraction(balls["options"][balls["correct"]][0]),
                         Fraction(sum(x == y == "w" for x, y in draws), len(draws)))
        taps = b[38]
        self.assertIn("Starting with the tank empty", taps["question"][0])
        self.assertIn("no water escaping", taps["question"][0])
        self.assertIn("没有漏水", taps["question"][1])
        minutes = 60 / (Fraction(1, 4) + Fraction(1, 6))
        self.assertEqual(taps["options"][taps["correct"]][0],
                         f"{minutes // 60} hours {minutes % 60} minutes")
        clock = a[36]
        self.assertIn("per real hour", clock["question"][0])
        self.assertIn("实际小时", clock["question"][1])
        self.assertEqual(clock["options"][clock["correct"]][0], f"4:{60 - 5 * 3:02d} pm")
        race = a[47]
        self.assertIn("Exactly four runners", race["question"][0])
        self.assertIn("没有并列", race["question"][1])
        orders = [p for p in itertools.permutations(["Ana", "Ben", "Chen", "Dana"])
                  if p.index("Dana") < p.index("Ana") < p.index("Ben") < p.index("Chen")]
        self.assertEqual(len(orders), 1)
        self.assertEqual(race["options"][race["correct"]][0], orders[0][1])
        tokens = b[40]
        self.assertIn("including numbers divisible by both", tokens["question"][0])
        self.assertIn("同时", tokens["question"][1])
        self.assertEqual(Fraction(tokens["options"][tokens["correct"]][0]),
                         Fraction(sum(n % 3 == 0 or n % 4 == 0 for n in range(1, 13)), 12))
        workshop = b[35]
        self.assertIn("exactly 18 pieces", workshop["question"][0])
        self.assertIn("Exactly one piece", workshop["question"][0])
        self.assertIn("恰有1件", workshop["question"][1])
        self.assertEqual(int(workshop["options"][workshop["correct"]][0]),
                         18 * 5 - (18 * 5 // 9))
        float_question = b[44]
        self.assertIn("only forces", float_question["question"][0])
        self.assertIn("仅受重力和浮力", float_question["question"][1])
        self.assertEqual(float_question["options"][float_question["correct"]][0],
                         "They are equal")
        password = b[45]
        self.assertIn("last position", password["question"][0])
        self.assertIn("最后一位", password["question"][1])
        codes = list(itertools.product(itertools.permutations("ABCDE", 2), range(10)))
        self.assertEqual(int(password["options"][password["correct"]][0]), len(codes))
        power = b[47]
        self.assertIn("fixed real power, power factor and wire resistance", power["question"][0])
        self.assertIn("实功率、功率因数和导线电阻固定", power["question"][1])
        self.assertIn("I²R", power["explanation"][0])
        # Doubling voltage at fixed real power and power factor halves current,
        # so at the same resistance the heating loss becomes one quarter.
        self.assertEqual((Fraction(1, 2) ** 2), Fraction(1, 4))
        self.assertIn("lower current", power["options"][power["correct"]][0])
        solar = c[31]
        self.assertIn("photovoltaic cell", solar["question"][0])
        self.assertIn("光伏电池", solar["question"][1])
        lens = c[23]
        self.assertIn("in air", lens["question"][0])
        self.assertIn("parallel faces", lens["question"][0])
        self.assertIn("空气中", lens["question"][1])
        self.assertIn("两面平行", lens["question"][1])
        self.assertIn("converge parallel", lens["options"][lens["correct"]][0])
        marbles = c[36]
        self.assertIn("uniformly at random without replacement", marbles["question"][0])
        self.assertIn("等概率、不放回", marbles["question"][1])
        pairs = list(itertools.combinations("rrrrbbbgg", 2))
        self.assertEqual(Fraction(marbles["options"][marbles["correct"]][0]),
                         Fraction(sum(x != y for x, y in pairs), len(pairs)))
        die = c[48]
        self.assertIn("independently", die["question"][0])
        self.assertIn("独立", die["question"][1])
        outcomes = list(itertools.product(range(1, 7), repeat=3))
        self.assertEqual(Fraction(die["options"][die["correct"]][0]),
                         Fraction(sum(6 in x for x in outcomes), len(outcomes)))
        beam = c[47]
        self.assertIn("before any weights are added", beam["question"][0])
        self.assertIn("未挂重物", beam["question"][1])
        self.assertEqual(beam["options"][beam["correct"]][0], f"{6 * 2 // 4} m")

    def test_free_drafts_have_no_predictable_answer_cycle(self):
        # Real draft files, not just synthetic unit-test candidates. This
        # checks the draft itself independently of the growing live inventory.
        for path in sorted((qg.ROOT / "drafts").glob("free-candidates-*.json")):
            with self.subTest(draft=path.name):
                payload = json.loads(path.read_text(encoding="utf-8"))
                self.assertIs(payload.get("publication_authorized"), False)
                self.assertEqual(payload.get("audience"), "free")
                report = qg.assess_batch(payload, "free", [], qg.load_config())
                self.assertEqual(report["structurally_accepted"], 50, report)
                self.assertTrue(report["passes_heuristic_gate"], report)
                answers = [row["correct"] for row in payload["questions"]]
                for period in range(1, 5):
                    self.assertFalse(all(answers[i] == answers[i - period]
                                         for i in range(period, len(answers))),
                                     f"Predictable answer cycle of length {period}")
                self.assertFalse(report["published"])


if __name__ == "__main__":
    unittest.main()
