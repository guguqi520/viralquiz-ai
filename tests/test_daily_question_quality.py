"""Behavioral release gates: disagreement, immutable evidence, clones, quotas."""
from __future__ import annotations

import copy
import unittest

import daily_question_quality as quality


def candidate(identifier="candidate-0001", tier="free"):
    row = {
        "id": identifier, "tier": tier, "category": "logic", "difficulty": "medium",
        "reasoning_key": "colored-token-disjoint-total",
        "question": [
            "A sealed box contains seven copper tokens and five silver tokens. How many tokens are in the box?",
            "一个封闭盒子里有七枚铜色代币和五枚银色代币，盒子里一共有多少枚代币？",
        ],
        "options": [["10", "10"], ["11", "11"], ["12", "12"], ["13", "13"]],
        "correct": 2,
        "explanation": [
            "The two groups contain different tokens, so add their sizes: seven plus five is twelve. The box contains both complete groups and no other tokens, which makes twelve the only possible total.",
            "两组代币互不重叠，把数量相加即可。七枚铜色代币加五枚银色代币等于十二枚。题目已给出盒子里的两组代币，而且没有其他代币，所以总数只能是十二枚。",
        ],
    }
    if tier == "premium":
        row["hints"] = [
            ["Check whether a token can belong to both stated groups.", "先确认两组代币是否可能重叠。"],
            ["Separate the copper group from the silver group and count each once.", "分别计算铜色和银色代币，每枚只计算一次。"],
            ["Combine the two group sizes without subtracting any overlap or introducing new tokens.", "把两组数量相加，不需要扣除重叠部分，也不能引入题目以外的代币。"],
        ]
    return row


def spelling_candidate(tier="free"):
    """Synthetic letter tokens, unrelated to any private or published puzzle."""
    row = candidate("synthetic-letter-rule-001", tier)
    row.update(category="words", reasoning_key="synthetic-letter-values-and-vowel-count",
               correct=0, question=[
        "Using A1Z26, which token has exactly two vowels A,E,I,O,U and a letter-value sum of 11?",
        "按A1Z26字母序号计分，哪个字符串恰好有两个元音A、E、I、O、U，且字母总分为11？",
    ], options=[[token, token] for token in ("BACE", "BICO", "DAFI", "FOUX")],
    explanation=[
        "BACE gives 2+1+3+5=11 and contains the vowels A and E. BICO totals 29, DAFI totals 20, and FOUX totals 66. Each other choice therefore fails the required total, so only the first token satisfies both conditions.",
        "BACE的字母分值为2+1+3+5=11，并且元音是A和E。BICO总分为29，DAFI为20，FOUX为66，后三个选项都不满足总分条件，因此只有第一个字符串同时满足两个条件。",
    ])
    if tier == "premium":
        row["hints"] = [
            ["Count the vowels in each token before adding letter values.", "先数每个字符串中的元音，再计算字母分值。"],
            ["Use the letter positions in the alphabet and keep each token's original spelling.", "按字母在字母表中的位置计分，不要改变原字符串。"],
            ["Compare each total with eleven, then keep only a token that also contains two vowels.", "把各字符串总分与十一比较，再保留同时具有两个元音的字符串。"],
        ]
    return row


def blind(row):
    return {
        "id": row["id"], "candidate_sha256": quality.snapshot_fingerprint(row),
        "answer_en": row["correct"], "answer_zh": row["correct"],
        "unique_en": True, "unique_zh": True, "self_contained": True,
        "confidence": "high",
        "brief_proof_en": "The distinct groups contain seven and five tokens; adding gives twelve.",
        "brief_proof_zh": "两组没有重叠，七枚加五枚等于十二枚。",
    }


def editorial(row):
    fields = quality.EDITORIAL_REVIEW_SCHEMA["properties"]["results"]["items"]["properties"]
    result = {key: True for key, spec in fields.items() if spec["type"] == "boolean"}
    result.update({
        "id": row["id"], "candidate_sha256": quality.snapshot_fingerprint(row),
        "play_score": 4, "confidence": "high", "verdict": "accept",
        "notes": "The translations agree and the explanation supports the unique answer.",
    })
    return result


class CandidateStructureTests(unittest.TestCase):
    def test_valid_rows_are_detached_and_not_publication_approvals(self):
        original = candidate(tier="premium")
        snapshot = copy.deepcopy(original)
        result = quality.validate_candidate(original, "premium")
        result["options"][0][0] = "changed"
        self.assertEqual(original, snapshot)
        self.assertNotIn("published", result)

    def test_malformed_indices_duplicate_translations_and_injection_are_rejected(self):
        variants = []
        for key in (True, -1, 4, "2"):
            row = candidate(); row["correct"] = key; variants.append(row)
        row = candidate(); row["options"][1][1] = row["options"][0][1]; variants.append(row)
        row = candidate(); row["question"][0] += "<script>"; variants.append(row)
        row = candidate(); row["explanation"][1] = "Only English is provided here."; variants.append(row)
        row = candidate(); row["unexpected_approval"] = True; variants.append(row)
        row = candidate(); row["question"][0] += "\u200b"; variants.append(row)
        for row in variants:
            with self.subTest(row=row), self.assertRaises(quality.QualityError):
                quality.validate_candidate(row)

    def test_premium_requires_worked_bilingual_solution_and_three_distinct_hints(self):
        quality.validate_candidate(candidate(tier="premium"))
        variants = []
        row = candidate(tier="premium"); row.pop("hints"); variants.append(row)
        row = candidate(tier="premium"); row["hints"][2] = row["hints"][1]; variants.append(row)
        row = candidate(tier="premium"); row["explanation"][0] = "Just add the values."; variants.append(row)
        row = candidate(tier="premium"); row["hints"][0][1] = "正确选项是第三个，直接选择即可。"; variants.append(row)
        for row in variants:
            with self.subTest(row=row), self.assertRaises(quality.QualityError):
                quality.validate_candidate(row)

    def test_tier_and_existing_audience_reasoning_gates_cannot_be_bypassed(self):
        with self.assertRaisesRegex(quality.QualityError, "tier_mismatch"):
            quality.validate_candidate(candidate(), "premium")
        row = candidate(); row["options"][0][0] = "Use medical advice"
        with self.assertRaisesRegex(quality.QualityError, "unsuitable_general_audience"):
            quality.validate_candidate(row)
        row = candidate(); row["question"][0] = "Exactly one statement is true. Which statement is correct?"
        with self.assertRaisesRegex(quality.QualityError, "unsupported_reasoning_genre"):
            quality.validate_candidate(row)


class LetterOptionPreservationTests(unittest.TestCase):
    def test_same_tokens_and_chinese_glosses_preserve_spelling_and_positions(self):
        for tier in ("free", "premium"):
            row = spelling_candidate(tier)
            expected = copy.deepcopy(row)
            self.assertEqual(quality.validate_candidate(row), expected)
            for option in row["options"]:
                option[1] = "字符串“" + option[0] + "”（保留原字母）"
            self.assertEqual(quality.validate_candidate(row)["options"], row["options"])

    def test_full_width_display_and_quoted_tokens_do_not_change_literal_word(self):
        row = spelling_candidate()
        for option in row["options"]:
            token = option[0]
            option[0] = "'" + token + "'"
            option[1] = "示例：" + "".join(chr(ord(c) + 0xFEE0) for c in token)
        self.assertEqual(quality.validate_candidate(row)["options"], row["options"])

    def test_substitution_reordering_and_missing_literal_tokens_are_rejected(self):
        substitutions = spelling_candidate()
        for option, replacement in zip(substitutions["options"], ("NORA", "TUKI", "VEMA", "SOLU")):
            option[1] = replacement
        reordered = spelling_candidate()
        reordered["options"][0][1], reordered["options"][1][1] = (
            reordered["options"][1][1], reordered["options"][0][1])
        gloss_only = spelling_candidate()
        gloss_only["options"][0][1] = "只有释义但没有原字符串"
        for row in (substitutions, reordered, gloss_only):
            with self.subTest(row=row["id"]), self.assertRaisesRegex(
                    quality.QualityError, "^letter_option_token_mismatch$"):
                quality.validate_candidate(row)

    def test_substrings_extra_tokens_and_case_changes_cannot_hide_a_replacement(self):
        for value in ("XBACE", "BACEX", "BACE或BICO", "bace"):
            row = spelling_candidate()
            row["options"][0][1] = value
            with self.subTest(value=value), self.assertRaisesRegex(
                    quality.QualityError, "^letter_option_token_mismatch$"):
                quality.validate_candidate(row)

    def test_explicit_letter_rules_apply_even_if_category_is_not_words(self):
        rules = [
            ["Which token has exactly two vowels and an alphabet-position sum of 11?",
             "哪个字符串恰好有两个元音，而且字母序号总和为11？"],
            ["Remove the first letter of each token. Which remaining string starts with A?",
             "删去每个字符串的首字母，哪个剩余字符串以A开头？"],
            ["Which token is an anagram of the provided letters A, B, C and E?",
             "哪个字符串由给出的A、B、C和E四个字母重新排列而成？"],
        ]
        for question in rules:
            row = spelling_candidate()
            row["category"] = "logic"
            row["question"] = question
            row["options"][0][1] = "NORA"
            with self.subTest(question=question), self.assertRaisesRegex(
                    quality.QualityError, "^letter_option_token_mismatch$"):
                quality.validate_candidate(row)

    def test_semantic_synonym_and_translation_questions_keep_normal_translation(self):
        questions = [
            ["Which word is a synonym of 'silent', a word with six letters?",
             "哪个词与silent意思相近？silent由六个字母组成。"],
            ["In this glossary, 'vok' means quiet. Which option translates 'vok', a code with three letters?",
             "本词表规定vok的意思是安静。这个含有三个字母的代码应该译成哪个选项？"],
        ]
        for question in questions:
            row = spelling_candidate()
            row["question"] = question
            row["options"] = [["quiet", "安静"], ["noisy", "吵闹"], ["rapid", "快速"], ["stiff", "僵硬"]]
            self.assertEqual(quality.validate_candidate(row)["options"], row["options"])

    def test_numeric_answers_and_digit_arrangements_are_outside_the_token_guard(self):
        row = spelling_candidate()
        row["question"] = [
            "Using A1Z26 letter values, what is the sum of the letters B and E?",
            "按A1Z26字母序号计分，B和E的字母分值之和是多少？",
        ]
        row["options"] = [["7", "七"], ["8", "八"], ["9", "九"], ["10", "十"]]
        self.assertEqual(quality.validate_candidate(row)["options"], row["options"])
        row["question"] = [
            "Rearrange the digits 8, 2 and 5 in ascending order. Which sequence results?",
            "把数字8、2、5按从小到大重新排列，得到哪个序列？",
        ]
        row["options"] = [["258", "二五八"], ["285", "二八五"], ["528", "五二八"], ["825", "八二五"]]
        self.assertEqual(quality.validate_candidate(row)["options"], row["options"])


class GeneratedOptionTests(unittest.TestCase):
    def test_count_mismatches_do_not_change_historical_replay(self):
        for tier in ("free", "premium"):
            for pair in (["24", "27 credits"], ["3", "7 quarters?"], ["１０", "１１积分"]):
                row = candidate(tier=tier)
                row["options"][0] = pair
                with self.subTest(pair=pair, tier=tier):
                    recorded = quality.snapshot_fingerprint(row)
                    with self.assertRaisesRegex(quality.QualityError, "^numeric_option_token_mismatch$"):
                        quality.validate_generated_candidate(row, tier)
                    self.assertEqual(quality.snapshot_fingerprint(row), recorded)

    def test_reordered_letters_are_literal_in_both_languages(self):
        row = spelling_candidate()
        row["question"] = [
            "For any 5-letter token, write its 1st, 3rd, 4th, 5th, then 2nd letter. Which becomes CRANE?",
            "按第 1、3、4、5、2 个字母重排。哪个选项会变成 CRANE？",
        ]
        row["options"] = [[w, w] for w in ("CERAN", "CEARN", "CARNE", "CENAR")]
        self.assertEqual(quality.validate_generated_candidate(row, "free"), row)
        row["options"][0][1], row["options"][1][1] = "CEARN", "CERAN"
        with self.assertRaisesRegex(quality.QualityError, "^letter_option_token_mismatch$"):
            quality.validate_generated_candidate(row, "free")

    def test_identical_english_sentences_need_translation_except_literal_tasks(self):
        row = candidate()
        choices = ["A uses more", "B uses more", "They use the same charge", "It cannot be told"]
        row["options"] = [[w, w] for w in choices]
        with self.assertRaisesRegex(quality.QualityError, "^untranslated_option_sentences$"):
            quality.validate_generated_candidate(row, "free")
        row["question"] = ["Which English sentence contains five words?", "哪一个英文句子有五个单词？"]
        self.assertEqual(quality.validate_generated_candidate(row, "free"), row)

    def test_conversions_names_and_translations_remain_eligible_for_review(self):
        row = candidate()
        for options in (
            [["1 kg", "1000 克"], ["2 hours", "120 分钟"], ["24", "24 积分"], ["3", "三"]],
            [[name, name] for name in ("New York", "Los Angeles", "Hong Kong", "Rio de Janeiro")],
            [["A uses more", "A 更多"], ["B uses more", "B 更多"], ["Equal", "相同"], ["Unknown", "未知"]],
        ):
            row["options"] = options
            self.assertEqual(quality.validate_generated_candidate(row, "free"), row)


class GeneratedCopyTests(unittest.TestCase):
    def check_new_only(self, row, code):
        snapshot = quality.snapshot_fingerprint(row)
        with self.assertRaisesRegex(quality.QualityError, "^" + code + "$"):
            quality.validate_generated_candidate(row, row["tier"])
        self.assertEqual(quality.snapshot_fingerprint(row), snapshot)

    def test_measurements_need_a_translated_connector(self):
        row = candidate()
        row["options"][0] = ["8 °C and 4.5 mg/L", "8 °C and 4.5 mg/L"]
        self.check_new_only(row, "untranslated_quantity_connector")
        for text in ("8 °C 和 4.5 mg/L", "8 °C、4.5 mg/L", "8°C / 4.5mg/L"):
            row["options"][0][1] = text
            self.assertEqual(quality.validate_generated_candidate(row, "free"), row)
        row["options"][0] = ["0 AND 1", "0 AND 1"]
        self.assertEqual(quality.validate_generated_candidate(row, "free"), row)

    def test_abandoned_arithmetic_draft_is_not_a_worked_solution(self):
        for lang, draft in enumerate([" First 5! /? No, start over.", " 先算 5！÷？不对，重算。"]):
            row = candidate()
            row["explanation"][lang] += draft
            self.check_new_only(row, "unfinished_solution_draft")
        row = candidate()
        row["explanation"][0] += " Does 6! work? No, because the two parts differ."
        self.assertEqual(quality.validate_generated_candidate(row, "free"), row)

    def test_complete_solution_in_either_language_or_any_hint_is_blocked(self):
        for lang, disclosure in enumerate([
            "The correct choice must match both 8 °C and 4.5 mg/L. Check your work.",
            "所以正确答案要同时对应 8°C 和 4.5 mg/L。然后再检查一次。",
        ]):
            for index in range(3):
                row = candidate(tier="premium")
                row["options"][row["correct"]] = ["8 °C and 4.5 mg/L", "8 °C 和 4.5 mg/L"]
                row["hints"][index][lang] = disclosure
                self.check_new_only(row, "hint_discloses_answer")

    def test_intermediate_values_and_prefixes_do_not_disclose_a_solution(self):
        for tail in ("120", "12.5", "12/7", "12 plus a remainder", "12 − 1"):
            row = candidate(tier="premium")
            row["hints"][0][0] = "Check whether the final result is " + tail + "."
            self.assertEqual(quality.validate_generated_candidate(row, "premium"), row)
        row = candidate(tier="premium")
        row["hints"][1][0] = "The final answer must be 12."
        self.check_new_only(row, "hint_discloses_answer")

    def test_count_claim_requires_contradictory_visible_cells(self):
        row = candidate()
        row["category"] = "patterns"
        row["question"] = [
            "Moving right adds one more shape. Row 1: ◆, △, ●; row 2: △, ●, ◆. What follows?",
            "形状依次变化，问下一项是什么？",
        ]
        self.check_new_only(row, "inconsistent_grid_symbol_counts")
        row["question"][0] = "Read the rows in order. Which shape should come next?"
        row["question"][1] = "第1行：△，●，◆；第2行：●，◆，△。下一个是什么？"
        row["explanation"][1] += "每向右一步，数量加一。"
        self.check_new_only(row, "inconsistent_grid_symbol_counts")
        row["question"][1] = "第1行：△，●●，◆◆◆；第2行：●，◆◆，△△△。下一个是什么？"
        self.assertEqual(quality.validate_generated_candidate(row, "free"), row)


class DuplicateTests(unittest.TestCase):
    def test_cross_tier_fingerprint_survives_option_reorder_and_new_ids(self):
        old = candidate()
        new = candidate("candidate-0002", "premium")
        new["difficulty"] = "hard"
        new["options"] = new["options"][1:] + new["options"][:1]
        new["correct"] = 1
        self.assertEqual(quality.content_fingerprint(old), quality.content_fingerprint(new))
        self.assertEqual(quality.duplicate_reason(new, [old]), "duplicate_english")

    def test_either_language_alone_catches_retranslated_repeat(self):
        old = candidate()
        for lang in (0, 1):
            new = candidate("candidate-0002")
            new["question"][1-lang] = ("A newly phrased English sentence with the same answer."
                                        if 1-lang == 0 else "一个重新表述但答案相同的新句子。")
            self.assertIsNotNone(quality.duplicate_reason(new, [old]))

    def test_numeric_and_venue_clones_are_rejected_against_minimal_private_history(self):
        row = candidate()
        row["question"] = ["At the gallery, add 863 and 971. What is their sum?", "在画廊，把863和971相加，结果是多少？"]
        history = [{"question": ["At the museum, add 145 and 262. What is their sum?", "在博物馆，把145和262相加，结果是多少？"], "tier": "premium"}]
        self.assertEqual(quality.duplicate_reason(row, history), "repeated_numeric_or_scenario_template")

    def test_different_mathematical_operators_are_not_collapsed_by_template(self):
        self.assertNotEqual(quality.template_key("Compute 147 + 216."),
                            quality.template_key("Compute 863 - 971."))

    def test_distinct_questions_can_share_general_topic(self):
        old = candidate()
        new = candidate("candidate-0002")
        new["question"] = ["A robot turns north, then makes two right turns. Which direction does it face?", "机器人先朝北，再向右转两次，最后朝哪个方向？"]
        new["options"] = [["North", "北"], ["East", "东"], ["South", "南"], ["West", "西"]]
        new["reasoning_key"] = "robot-two-quarter-turns"
        self.assertIsNone(quality.duplicate_reason(new, [old]))

    def test_legacy_public_rows_and_malformed_history(self):
        row = candidate()
        legacy = row["question"] + [["|".join(pair) for pair in row["options"]], row["correct"]]
        self.assertEqual(quality.content_fingerprint(row), quality.content_fingerprint(legacy))
        self.assertEqual(quality.duplicate_reason(row, [legacy]), "duplicate_english")
        with self.assertRaises(quality.QualityError):
            quality.duplicate_reason(row, [{"question": ["Missing Chinese"]}])
        with self.assertRaises(quality.QualityError):
            quality.duplicate_reason(row, [{"question": row["question"], "options": []}])


class IndependentReviewTests(unittest.TestCase):
    def test_blind_request_hides_key_solution_hints_and_mechanism(self):
        row = candidate(tier="premium")
        material = quality.blind_review_input([row])[0]
        self.assertEqual(set(material), {"id", "candidate_sha256", "question", "options"})
        for name in ("correct", "explanation", "hints", "reasoning_key"):
            self.assertNotIn(name, material)
        self.assertEqual(quality.editorial_review_input([row])[0]["explanation"], row["explanation"])

    def test_wrong_generator_key_and_bilingual_solver_disagreement_fail(self):
        row = candidate()
        for changes in ({"answer_en": 0}, {"answer_zh": 1}, {"answer_en": -1}):
            verdict = blind(row); verdict.update(changes)
            result = quality.validate_blind_results({"results": [verdict]}, [row])[row["id"]]
            self.assertFalse(result["passed"])
            self.assertIn("independent_answer_disagrees", result["reason_codes"])

    def test_ambiguity_external_facts_and_uncertainty_cannot_pass(self):
        row = candidate()
        for changes, reason in (
            ({"unique_zh": False}, "ambiguous_answer"),
            ({"self_contained": False}, "external_evidence_required"),
            ({"confidence": "medium"}, "solver_uncertain"),
        ):
            verdict = blind(row); verdict.update(changes)
            result = quality.validate_blind_results({"results": [verdict]}, [row])[row["id"]]
            self.assertFalse(result["passed"])
            self.assertIn(reason, result["reason_codes"])

    def test_reordered_results_map_by_identity_and_missing_or_forged_results_fail_closed(self):
        rows = [candidate(), candidate("candidate-0002")]
        payload = {"results": [blind(rows[1]), blind(rows[0])]}
        self.assertTrue(all(result["passed"] for result in quality.validate_blind_results(payload, rows).values()))
        for bad in (
            {"results": [blind(rows[0])]},
            {"results": [blind(rows[0]), blind(rows[0])]},
            {"results": [{**blind(rows[0]), "answer_en": True}, blind(rows[1])]},
            {"results": [{**blind(rows[0]), "unique_en": "true"}, blind(rows[1])]},
        ):
            with self.subTest(bad=bad), self.assertRaises(quality.QualityError):
                quality.validate_blind_results(bad, rows)

    def test_changed_answer_explanation_and_hint_invalidate_old_review_snapshot(self):
        original = candidate(tier="premium")
        payload = {"results": [blind(original)]}
        variants = []
        row = copy.deepcopy(original); row["correct"] = 0; variants.append(row)
        row = copy.deepcopy(original); row["explanation"][0] += " Extra assertion."; variants.append(row)
        row = copy.deepcopy(original); row["hints"][1][0] += " Another clue."; variants.append(row)
        for row in variants:
            with self.assertRaisesRegex(quality.QualityError, "review_snapshot_mismatch"):
                quality.validate_blind_results(payload, [row])

    def test_editorial_rejects_plausible_answer_with_bad_explanation_translation_or_triviality(self):
        row = candidate()
        for flag in ("translation_match", "options_semantically_distinct", "explanation_correct",
                     "explanation_complete", "self_contained", "not_trivial", "general_audience"):
            verdict = editorial(row); verdict[flag] = False
            result = quality.validate_editorial_results({"results": [verdict]}, [row])[row["id"]]
            self.assertFalse(result["passed"])
            self.assertIn(flag, result["reason_codes"])

    def test_premium_play_value_and_hint_semantics_are_stricter(self):
        row = candidate(tier="premium")
        verdict = editorial(row); verdict["play_score"] = 3; verdict["hints_no_answer_leak"] = False
        result = quality.validate_editorial_results({"results": [verdict]}, [row])[row["id"]]
        self.assertEqual(set(result["reason_codes"]), {"insufficient_play_value", "hints_no_answer_leak"})


class QuotaTests(unittest.TestCase):
    def test_resume_counts_unique_rows_and_rejects_duplicate_or_overfilled_state(self):
        row = candidate()
        self.assertEqual(quality.quota_remaining([row]), {"free": 49, "premium": 100})
        with self.assertRaisesRegex(quality.QualityError, "duplicate_accepted_row"):
            quality.quota_remaining([row, {**copy.deepcopy(row), "id": "different-id"}])
        with self.assertRaisesRegex(quality.QualityError, "daily_quota_exceeded"):
            quality.quota_remaining([row], {"free": 0, "premium": 1})

    def test_incomplete_batch_is_not_done_and_diversity_deficits_are_visible(self):
        report = quality.diversity_report([candidate()], 50)
        self.assertFalse(report["passed"])
        self.assertEqual(report["remaining"], 49)
        self.assertIn("quota_incomplete", report["blockers"])
        self.assertIn("category_diversity", report["blockers"])

    def test_full_premium_batch_still_requires_variety_and_difficulty(self):
        rows = []
        for number in range(10):
            row = candidate(f"candidate-{number:04d}", "premium")
            row["category"] = quality.CATEGORIES[number % 6]
            row["question"][0] += f" Puzzle {number}."
            row["question"][1] += f" 第{number}题。"
            row["correct"] = number % 4
            row["difficulty"] = "hard" if number < 4 else "medium"
            rows.append(row)
        self.assertTrue(quality.diversity_report(rows, 10)["passed"])
        for row in rows:
            row["category"] = "logic"
        report = quality.diversity_report(rows, 10)
        self.assertIn("category_concentration", report["blockers"])
        self.assertFalse(report["passed"])


class DerivedClueTests(unittest.TestCase):
    def test_rank_clues_validate_selected_order_in_both_languages(self):
        from daily_question_quality import _check_rank_choices, QualityError
        problem = dict(question=["G finishes immediately before H. F is exactly two places ahead of H. What is the finishing order?", "名次如何？"],
                       options=[["F G H J", "F、G、H、J"]], correct=0)
        _check_rank_choices(problem)
        for edition in (0, 1):
            old = problem["options"][0][edition]
            problem["options"][0][edition] = "F G J H"
            with self.assertRaisesRegex(QualityError, "ranking_clue_conflict"):
                _check_rank_choices(problem)
            problem["options"][0][edition] = old
        problem["question"][0] = "G ranks after H. J finishes 2 places behind F. What is the final ranking?"
        problem["options"] = [["F H J G", "F H J G"]]
        _check_rank_choices(problem)
        problem["options"] = [["F G H J", "F G H J"]]
        with self.assertRaisesRegex(QualityError, "ranking_clue_conflict"):
            _check_rank_choices(problem)
        problem["question"][0] = "J is before G. Which finishing order is impossible?"
        _check_rank_choices(problem)

    def test_explicit_units_and_path_probabilities(self):
        from daily_question_quality import _check_physical_assumptions, QualityError
        row = dict(question=["The mass equals the weight of the liquid.", "液体"], options=[])
        with self.assertRaisesRegex(QualityError, "inconsistent_physical_quantity"):
            _check_physical_assumptions(row)
        row.update(question=["Two disjoint paths have different success probabilities. Find the probability of at least one success.", "两条路径"],
                   options=[[s, s] for s in ("1/3", "1/5", "3/4", "2/7")])
        with self.assertRaisesRegex(QualityError, "route_independence_unspecified"):
            _check_physical_assumptions(row)
        row["question"][0] += " All component outcomes are mutually independent."
        row["question"][1] = "每一段的结果均相互独立。"
        _check_physical_assumptions(row)


if __name__ == "__main__":
    unittest.main()


class LiteralOptionIncidentTests(unittest.TestCase):
    def test_numeric_values_must_match_across_languages(self):
        row = candidate()
        row["options"][0] = ["10","11"]
        row["options"][1] = ["11","10"]
        with self.assertRaisesRegex(quality.QualityError,"numeric_option_token_mismatch"):
            quality.validate_candidate(row)
        row["options"] = [["10","１０"],["11","11"],["12","12"],["13","13"]]
        self.assertEqual(quality.validate_candidate(row)["correct"],2)

    def test_alphabet_order_translation_must_preserve_word(self):
        row = spelling_candidate()
        row["question"] = ["Which quoted English word has its letters in strict alphabetical order?",
                           "哪个引号内的英文单词字母严格按字母表顺序排列？"]
        row["options"] = [[x,x] for x in ("begin","brisk","climb","drift")]
        quality.validate_candidate(row)
        row["options"][0][1] = "close"
        with self.assertRaisesRegex(quality.QualityError,"letter_option_token_mismatch"):
            quality.validate_candidate(row)
