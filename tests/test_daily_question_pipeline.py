"""Offline pipeline behavior with durable fake storage and structured AI fixtures."""
from __future__ import annotations

from collections import Counter
from contextlib import redirect_stdout
import copy
import hashlib
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import daily_question_pipeline as pipeline
import daily_question_quality as quality


DAY = "2026-12-11"


def puzzle(number, tier="free", category="logic"):
    # Distinct symbolic graphs make stable, self-contained fixtures without
    # monkeypatching the real structural and cross-language duplicate gates.
    tokens = [hashlib.sha256(f"node-{number}-{i}".encode()).hexdigest()[:22].translate(
        str.maketrans("0123456789", "ghijklmnop")) for i in range(5)]
    a, b, c, d, e = tokens
    row = {
        "id": f"fixture-{number:06d}", "tier": tier, "category": category,
        "difficulty": "hard" if tier == "premium" else "medium",
        "question": [
            f"Use these directed links: {a} leads to {b}, and {b} leads to {c}. Start at {a}. Which label is reached after exactly two links?",
            f"使用以下单向连接：{a}连接到{b}，{b}连接到{c}。从{a}出发，恰好沿两条连接后到达哪个标签？",
        ],
        "options": [[token, token] for token in (a, c, d, e)],
        "correct": 1,
        "explanation": [
            f"Follow the first stated link to {b}; then follow its outgoing link to {c}. Both moves are explicitly supplied, and no other outgoing choice exists at either step, so the second listed option is unique.",
            f"先沿第一条连接到达{b}，再沿题目给出的第二条连接到达{c}。每一步都只有题目明确给出的去向，不能自行添加新的连接，所以第二个选项是唯一正确答案。",
        ],
        "reasoning_key": f"directed-label-composition-{a}-{c}",
    }
    if category == "patterns":
        row["question"] = [
            f"Read the displayed arrow path: {a} → {b} → {c} → {e}. Start at {a} and follow exactly two arrows. Which label do you reach?",
            f"观察显示的箭头路径：{a} → {b} → {c} → {e}。从{a}开始，恰好沿两条箭头移动后，到达哪个标签？",
        ]
    if tier == "premium":
        row["hints"] = [
            ["First find the outgoing connection from the starting label.", "先找出发标签连接到哪个标签。"],
            ["After one move, use only the connection that starts at your new label.", "走完第一步后，只使用当前标签出发的连接。"],
            ["Write the two transitions in order, counting an arrival only after each complete move.", "把两次移动按顺序写出来，每沿一条完整连接后才计算一次到达。"],
        ]
    return row


def write_public_fixture(root):
    (root / "questions.js").write_text('const data = [{"id":"logic","q":[]}];\n')
    (root / "featured-free.js").write_text("const FREE_FEATURED_QUESTIONS = [];\n")
    (root / "ai-questions.json").write_text('{"source":"openai","questions":[]}\n')


class FakeGateway:
    """A checkpoint store whose state outlives any individual worker object."""

    def __init__(self):
        self.accepted = []
        self.calls = []
        self.attempts = []
        self.reservations = {}
        self.budget_allowed = True
        self.budget_reason = "monthly_budget_cap"
        self.complete = False

    def call(self, action, payload):
        self.calls.append((action, copy.deepcopy(payload)))
        if action == "status":
            counts = Counter(item["question"]["tier"] for item in self.accepted)
            categories = {tier: dict(Counter(item["question"]["category"] for item in self.accepted
                                            if item["question"]["tier"] == tier))
                          for tier in pipeline.TARGETS}
            return {"accepted": {tier: counts[tier] for tier in pipeline.TARGETS},
                    "category_counts": categories, "complete": self.complete}
        if action == "inventory":
            rows = [{"question": item["question"]["question"],
                     "tier": item["question"]["tier"], "id": item["id"],
                     "category": item["question"]["category"],
                     "reasoning_key": item["question"]["reasoning_key"]}
                    for item in self.accepted]
            offset, limit = payload["offset"], payload["limit"]
            subset = rows[offset:offset + limit]
            return {"rows": subset,
                    "next_offset": offset + limit if offset + limit < len(rows) else None}
        if action == "accept":
            row = payload["question"]
            if sum(item["question"]["tier"] == row["tier"] for item in self.accepted) >= pipeline.TARGETS[row["tier"]]:
                return {"accepted": False, "reason": "quota_complete"}
            fingerprint = quality.content_fingerprint(row)
            if any(quality.content_fingerprint(item["question"]) == fingerprint for item in self.accepted):
                return {"accepted": False, "reason": "duplicate"}
            self.accepted.append({"id": row["id"], "question": copy.deepcopy(row),
                                  "review": copy.deepcopy(payload["review"])})
            return {"accepted": True}
        if action == "record_attempt":
            self.attempts.append(copy.deepcopy(payload))
            return {"ok": True}
        if action == "reserve_call":
            if not self.budget_allowed:
                return {"allowed": False, "reason": self.budget_reason}
            key = payload["request_key"]
            if key in self.reservations:
                return {"allowed": True, "replayed": True}
            self.reservations[key] = {**copy.deepcopy(payload), "liability": payload["max_cost_usd"],
                                      "outcome": "reserved"}
            return {"allowed": True, "replayed": False}
        if action == "settle_call":
            item = self.reservations[payload["request_key"]]
            item.update(copy.deepcopy(payload))
            item["liability"] = payload["actual_cost_usd"]
            return {"ok": True}
        raise AssertionError("Unexpected gateway action: " + action)


class FakeAI:
    def __init__(self, *, failures=False, first_number=0, pause_at=None):
        self.calls = 0
        self.generations = 0
        self.next_number = first_number
        self.failures = failures
        self.pause_at = pause_at
        self.by_question = {}
        self.generated = []
        self.rejected_stems = set()

    def invoke(self, stage, tier, payload):
        self.calls += 1
        if self.pause_at == self.calls:
            raise pipeline.PipelinePaused("openai_temporarily_unavailable")
        data = json.loads(payload["input"])
        if stage == "generate":
            self.generations += 1
            requested = data.get("requested_categories")
            if requested is None:
                category = next(category for category in pipeline.CATEGORIES
                                if "category " + category + "." in payload["instructions"])
                requested = [category] * data["count"]
            rows = []
            for index in range(data["count"]):
                row = puzzle(self.next_number, tier, requested[index])
                self.next_number += 1
                row.pop("id"); row.pop("tier")
                row.setdefault("hints", [])
                marker = (self.generations, index)
                self.by_question[row["question"][0]] = (copy.deepcopy(row), marker)
                if self.failures and marker == (1, 0):
                    row["options"][1] = row["options"][0]
                    self.rejected_stems.add(row["question"][0])
                rows.append(row)
            self.generated.extend(copy.deepcopy(rows))
            return {"questions": rows}, f"request-generation-{self.generations}"
        results = []
        for item in data:
            raw, marker = self.by_question[item["question"][0]]
            if stage == "blind":
                result = {
                    "id": item["id"], "candidate_sha256": item["candidate_sha256"],
                    "answer_en": raw["correct"], "answer_zh": raw["correct"],
                    "unique_en": True, "unique_zh": True, "self_contained": True,
                    "confidence": "high",
                    "brief_proof_en": "The first transition gives the middle label, and the second gives the unique final label.",
                    "brief_proof_zh": "第一条连接到中间标签，第二条连接到唯一的最终标签。",
                }
                if self.failures and marker == (2, 0):
                    result["answer_en"] = (raw["correct"] + 1) % 4
                    self.rejected_stems.add(item["question"][0])
                if self.failures and marker[0] == 4:
                    self.rejected_stems.add(item["question"][0])
                    if marker[1] == 0:
                        result["candidate_sha256"] = "0" * 64
            elif stage == "editorial":
                fields = quality.EDITORIAL_REVIEW_SCHEMA["properties"]["results"]["items"]["properties"]
                result = {key: True for key, spec in fields.items() if spec["type"] == "boolean"}
                result.update({"id": item["id"], "candidate_sha256": item["candidate_sha256"],
                               "play_score": 4, "confidence": "high", "verdict": "accept",
                               "notes": "The bilingual derivation and options match the supplied rules."})
                if self.failures and marker == (3, 0):
                    result["explanation_correct"] = False
                    result["verdict"] = "reject"
                    self.rejected_stems.add(item["question"][0])
            else:
                raise AssertionError("Unexpected AI stage: " + stage)
            results.append(result)
        return {"results": results}, f"request-{stage}-{self.calls}"


class ThemePlanningTests(unittest.TestCase):
    def test_legacy_bilingual_history_counts_one_copy_and_keeps_tiers_separate(self):
        public = {"tier": "free", "question": ["Which position?", "箭头旋转后在哪个位置？"]}
        known = [public, dict(public, day=DAY, id="archived"),
                 dict(public, tier="premium", day="2026-12-10"),
                 {"tier": "premium", "question": ["Time?", "时间？"], "reasoning_key": "clock offsets"}]
        free = pipeline.ThemePlanner(known, DAY, "free", 1)
        premium = pipeline.ThemePlanner(known, DAY, "premium", 0)
        self.assertEqual(free.stock, {"rotate": 1})
        self.assertEqual(free.today, {"rotate": 1})
        self.assertEqual(premium.stock, {"rotate": 1, "bell": 1})
        self.assertFalse(premium.today)

    def test_low_stock_then_daily_coverage_and_no_credit_for_rejections(self):
        planner = pipeline.ThemePlanner([], DAY, "free", 0)
        planner.stock.update({k: 50 for k in pipeline.THEMES if k != "fish"})
        self.assertEqual(planner.batch(["logic"]), ["fish"])
        self.assertEqual(planner.stock["fish"], 0)
        self.assertFalse(planner.today)
        planner.accept({"question": ["Two fish in a bowl", "鱼缸里的两条鱼"]})
        self.assertEqual(planner.today["fish"], 1)
        self.assertEqual(planner.stock["fish"], 1)
        self.assertEqual(planner.pending["fish"], 0)
        self.assertNotIn("fish", planner.batch(["logic"] * 16))

    def test_all_ten_have_opportunities_alongside_legacy_content_in_each_bank(self):
        expected = {"rotate", "spot", "route", "mirror", "dots", "coffee", "fish", "cards", "bell", "film"}
        self.assertEqual(set(pipeline.THEMES), expected)
        for tier, target in pipeline.TARGETS.items():
            planner = pipeline.ThemePlanner([], DAY, tier, 0)
            offered = Counter()
            stock = dict.fromkeys(pipeline.CATEGORIES, 0)
            counts = Counter()
            for i in range(target):
                size = 1 if i % 2 else 5
                if sum(counts.values()) == target:
                    break
                categories = pipeline.free_routing.budget_batch(stock, dict(counts), target, size)
                themes = planner.batch(categories)
                self.assertEqual(len(themes), len(categories))
                for cat, theme in zip(categories, themes):
                    if theme != "open":
                        self.assertIn(cat, pipeline.THEMES[theme][0])
                    counts[cat] += 1
                    stock[cat] += 1
                    offered[theme] += 1
            self.assertEqual(set(offered), expected | {"open"})
            self.assertGreaterEqual(offered["open"], target * .4)
            self.assertEqual(sum(offered.values()), target)


class DailyPipelineBehaviorTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        write_public_fixture(self.root)

    def run_worker(self, gateway, ai, **kwargs):
        with redirect_stdout(io.StringIO()) as output:
            result = pipeline.DailyPipeline(gateway, ai, self.root).run(DAY, **kwargs)
        return result, output.getvalue()

    def test_static_themes_use_existing_generation_calls_and_both_reviews(self):
        ai = FakeAI()
        with patch.object(ai, "invoke", wraps=ai.invoke) as calls:
            result, _ = self.run_worker(FakeGateway(), ai, max_batches=2)
        self.assertEqual(result["accepted"], {"free": 5, "premium": 5})
        self.assertEqual([call.args[:2] for call in calls.call_args_list],
                         [(stage, tier) for tier in ("free", "premium")
                          for stage in ("generate", "blind", "editorial")])
        for call in calls.call_args_list:
            stage, _, payload = call.args
            if stage != "generate":
                self.assertNotIn("requested_themes", payload["input"])
                continue
            data = json.loads(payload["input"])
            self.assertIn("static four-choice", payload["instructions"])
            self.assertEqual(len(data["requested_themes"]), len(data["requested_categories"]))
            self.assertIn("open", data["requested_themes"])
            self.assertEqual(set(data["theme_briefs"]), set(data["requested_themes"]) - {"open"})

    def test_generation_schema_prevents_tier_hint_and_category_format_failures(self):
        free = pipeline.generation_schema(3, "free", ["words", "words", "math"])
        premium = pipeline.generation_schema(2, "premium", ["patterns", "patterns"])
        fp = free["properties"]["questions"]["items"]["properties"]
        pp = premium["properties"]["questions"]["items"]["properties"]
        self.assertEqual((fp["hints"]["minItems"], fp["hints"]["maxItems"]), (0, 0))
        self.assertEqual((pp["hints"]["minItems"], pp["hints"]["maxItems"]), (3, 3))
        self.assertEqual(fp["category"]["enum"], ["math", "words"])
        self.assertEqual(pp["category"]["enum"], ["patterns"])
        self.assertEqual(pipeline.GENERATION_SCHEMA["properties"]["questions"]["items"]["properties"]["hints"]["maxItems"], 3)
        with self.assertRaises(ValueError):
            pipeline.generation_schema(2, "free", ["words"])

    def test_complete_rejection_focuses_only_affected_tier_and_preserves_reviews(self):
        class FocusAI(FakeAI):
            def __init__(self):
                super().__init__()
                self.requests = []

            def invoke(self, stage, tier, payload):
                result, request_id = super().invoke(stage, tier, payload)
                if stage == "generate":
                    self.requests.append((tier, json.loads(payload["input"])))
                    if self.generations == 1:
                        for row in result["questions"]:
                            row["options"][1] = row["options"][0]
                return result, request_id

        gateway, ai = FakeGateway(), FocusAI()
        result, logs = self.run_worker(gateway, ai, max_batches=3)
        self.assertEqual([t for t, _ in ai.requests], ["free", "premium", "free"])
        self.assertEqual([p["count"] for _, p in ai.requests], [5, 5, 3])
        self.assertEqual(ai.requests[1][1]["recent_failures"], {})
        self.assertEqual(ai.requests[2][1]["recent_failures"]["quality_duplicate_options"], 5)
        self.assertEqual(result["accepted"], {"free": 3, "premium": 5})
        self.assertTrue(all(item["review"]["checks"]["answer"] == "PASS" for item in gateway.accepted))
        self.assertIn('"next_batch_size": 3', logs)

    def test_mismatched_letter_tokens_are_rejected_before_paid_review_or_persistence(self):
        from tests.test_daily_question_quality import spelling_candidate

        class MismatchedLetterAI:
            def __init__(self):
                self.calls = 0
                self.stages = []

            def invoke(self, stage, tier, payload):
                self.calls += 1
                self.stages.append(stage)
                if stage != "generate":
                    raise AssertionError("Invalid bilingual tokens reached an independent review request")
                row = spelling_candidate(tier)
                row.pop("id"); row.pop("tier")
                row.setdefault("hints", [])
                row["options"][0][1] = "NORA"
                return {"questions": [row]}, "synthetic-letter-generation"

        gateway, ai = FakeGateway(), MismatchedLetterAI()
        result, logs = self.run_worker(gateway, ai, max_batches=1)
        self.assertEqual(ai.stages, ["generate"])
        self.assertEqual(result["accepted"], {"free": 0, "premium": 0})
        self.assertEqual(gateway.accepted, [])
        self.assertFalse(any(action == "accept" for action, _ in gateway.calls))
        evidence = json.dumps(gateway.calls, ensure_ascii=False)
        self.assertIn("quality_letter_option_token_mismatch", evidence)
        for private_token in ("BACE", "NORA"):
            self.assertNotIn(private_token, evidence)
            self.assertNotIn(private_token, logs)

    def test_full_daily_quota_replaces_bad_rows_and_never_persists_failed_bodies(self):
        gateway, ai = FakeGateway(), FakeAI(failures=True)
        result, logs = self.run_worker(gateway, ai)
        self.assertEqual(result["accepted"], {"free": 50, "premium": 100})
        self.assertEqual(len(gateway.accepted), 150)
        self.assertGreater(len(ai.generated), 150)
        self.assertFalse(result["complete"], "Free deployment is still a separate verified step")
        persisted_stems = {item["question"]["question"][0] for item in gateway.accepted}
        self.assertFalse(persisted_stems & ai.rejected_stems)
        self.assertGreaterEqual(len(ai.rejected_stems), 8)
        self.assertEqual(len({quality.content_fingerprint(item["question"]) for item in gateway.accepted}), 150)
        serialized_gateway = json.dumps(gateway.calls, ensure_ascii=False)
        for stem in ai.rejected_stems:
            self.assertNotIn(stem, serialized_gateway)
            self.assertNotIn(stem, logs)
        for item in gateway.accepted:
            self.assertEqual(item["review"]["checks"]["source"], "SELF_CONTAINED")
            self.assertEqual(item["review"]["checks"]["answer"], "PASS")

    def test_rerun_at_quota_makes_zero_ai_calls_and_does_not_count_free_as_deployed(self):
        gateway = FakeGateway()
        gateway.accepted = [{"id": f"old-{tier}-{number}", "question": puzzle(number, tier)}
                            for tier, count in pipeline.TARGETS.items() for number in range(count)]
        ai = FakeAI()
        result, _ = self.run_worker(gateway, ai)
        self.assertEqual(ai.calls, 0)
        self.assertEqual(result["new_api_calls"], 0)
        self.assertFalse(result["complete"])
        self.assertEqual([action for action, _ in gateway.calls], ["status"])

    def test_provider_outage_keeps_checkpoint_and_next_worker_fills_only_remaining_quota(self):
        gateway, ai = FakeGateway(), FakeAI(pause_at=4)
        with patch.object(pipeline, "TARGETS", {"free": 3, "premium": 4}), patch.object(pipeline, "BATCH_SIZE", 2):
            result, _ = self.run_worker(gateway, ai)
            self.assertFalse(result["complete"])
            self.assertEqual(result["reason"], "openai_temporarily_unavailable")
            self.assertEqual(result["accepted"], {"free": 2, "premium": 0})
            checkpoint = copy.deepcopy(gateway.accepted)
            resumed, _ = self.run_worker(gateway, FakeAI(first_number=1000))
            self.assertEqual(resumed["accepted"], {"free": 3, "premium": 4})
            self.assertEqual(gateway.accepted[:2], checkpoint)
            self.assertEqual(len(gateway.accepted), 7)

    def test_free_generation_exclusions_never_include_private_premium_stems(self):
        public = puzzle(900001, "free")
        private = puzzle(900002, "premium")
        gateway = FakeGateway()
        gateway.accepted = [
            {"id": public["id"], "question": public},
            {"id": private["id"], "question": private},
        ]

        class RecordingAI(FakeAI):
            def __init__(self):
                # The first generated Free row deliberately copies the private
                # history, proving local cross-bank dedupe remains active.
                super().__init__(first_number=900002)
                self.free_inputs = []

            def invoke(self, stage, tier, payload):
                if stage == "generate" and tier == "free":
                    self.free_inputs.append(json.loads(payload["input"]))
                return super().invoke(stage, tier, payload)

        ai = RecordingAI()
        result, logs = self.run_worker(gateway, ai, max_batches=1)
        self.assertEqual(len(ai.free_inputs), 1)
        self.assertEqual(ai.free_inputs[0]["prior_stems"], [public["question"]])
        request_text = json.dumps(ai.free_inputs, ensure_ascii=False)
        for text in private["question"]:
            self.assertNotIn(text, request_text)
            self.assertNotIn(text, logs)
        self.assertEqual(result["accepted"], {"free": 5, "premium": 1})
        self.assertTrue(all(
            item["question"]["question"] != private["question"]
            for item in gateway.accepted if item["question"]["tier"] == "free"
        ))

    def test_monthly_budget_exhaustion_reports_incomplete_without_provider_request(self):
        gateway = FakeGateway()
        gateway.accepted.append({"id": "checkpoint", "question": puzzle(999)})
        gateway.budget_allowed = False
        calls = []
        ai = pipeline.PaidAI(gateway, DAY, "sk-offline-placeholder-never-sent",
                             transport=lambda *args, **kwargs: calls.append(args))
        result, _ = self.run_worker(gateway, ai)
        self.assertFalse(result["complete"])
        self.assertEqual(result["reason"], "monthly_budget_cap")
        self.assertEqual(result["accepted"], {"free": 1, "premium": 0})
        self.assertEqual(calls, [])
        self.assertEqual(ai.calls, 0)


def provider_response(body, *, usage=None):
    return {"id": "provider-request-fixture", "status": "completed",
            "usage": {"input_tokens": 20, "output_tokens": 30} if usage is None else usage,
            "output": [{"content": [{"type": "output_text", "text": json.dumps(body)}]}]}


class PaidRequestAccountingTests(unittest.TestCase):
    def payload(self):
        return pipeline.api_payload("Return structured test data.", {},
                                    pipeline.object_schema({"ok": {"type": "boolean"}}),
                                    "accounting_fixture", 100)

    def test_reservation_is_durable_before_transport_then_settled_to_reported_usage(self):
        gateway, events = FakeGateway(), []

        def transport(*args, **kwargs):
            self.assertEqual(len(gateway.reservations), 1)
            reservation = next(iter(gateway.reservations.values()))
            self.assertEqual(reservation["outcome"], "reserved")
            self.assertGreater(reservation["liability"], 0)
            events.append("provider_called")
            return provider_response({"ok": True})

        ai = pipeline.PaidAI(gateway, DAY, "sk-offline-placeholder-never-sent", transport)
        body, identifier = ai.invoke("generate", "free", self.payload())
        self.assertEqual(body, {"ok": True})
        self.assertEqual(identifier, "provider-request-fixture")
        self.assertEqual(events, ["provider_called"])
        self.assertEqual([action for action, _ in gateway.calls], ["reserve_call", "settle_call"])
        reservation = next(iter(gateway.reservations.values()))
        self.assertEqual(reservation["outcome"], "completed")
        self.assertEqual(reservation["liability"], pipeline.reported_cost(provider_response({})))

    def test_timeout_is_not_retried_and_retains_full_reserved_liability(self):
        gateway, calls = FakeGateway(), []

        def transport(*args, **kwargs):
            calls.append(True)
            raise TimeoutError("response unavailable")

        ai = pipeline.PaidAI(gateway, DAY, "sk-offline-placeholder-never-sent", transport)
        payload = self.payload()
        with self.assertRaisesRegex(pipeline.PipelinePaused, "temporarily_unavailable"):
            ai.invoke("generate", "premium", payload)
        self.assertEqual(len(calls), 1)
        self.assertEqual(ai.calls, 1)
        reservation = next(iter(gateway.reservations.values()))
        self.assertEqual(reservation["liability"], pipeline.maximum_cost(payload))
        self.assertEqual(reservation["outcome"], "uncertain")

    def test_missing_usage_cannot_release_unverified_liability(self):
        gateway = FakeGateway()
        ai = pipeline.PaidAI(gateway, DAY, "sk-offline-placeholder-never-sent",
                             lambda *args, **kwargs: provider_response({"ok": True}, usage={}))
        payload = self.payload()
        with self.assertRaises(ValueError):
            ai.invoke("generate", "free", payload)
        reservation = next(iter(gateway.reservations.values()))
        self.assertEqual(reservation["liability"], pipeline.maximum_cost(payload))

    def test_cap_denial_does_not_contact_provider_or_claim_completed_request(self):
        gateway = FakeGateway(); gateway.budget_allowed = False
        called = []
        ai = pipeline.PaidAI(gateway, DAY, "sk-offline-placeholder-never-sent",
                             lambda *args, **kwargs: called.append(True))
        with self.assertRaisesRegex(pipeline.PipelinePaused, "monthly_budget_cap"):
            ai.invoke("editorial", "premium", self.payload())
        self.assertEqual(called, [])
        self.assertEqual(gateway.reservations, {})
        self.assertEqual(ai.calls, 0)


class PolicyReadinessGateway:
    def __init__(self, state, selected_day="2026-12-17"):
        self.state, self.selected_day, self.calls = copy.deepcopy(state), selected_day, []

    def call(self, action, payload):
        self.calls.append((action, copy.deepcopy(payload)))
        if action == "resume_day":
            # Status may observe a newer policy state than this first read.
            return {"day": self.selected_day, "ready": False, "waiting": True}
        if action == "status":
            return copy.deepcopy(self.state)
        raise AssertionError("Waiting CLI must not perform a mutation: " + action)


class NoPaidKeyEnvironment(dict):
    def get(self, key, default=None):
        if key == "OPENAI_API_KEY":
            raise AssertionError("Waiting CLI read the paid API key")
        return super().get(key, default)


class ScheduledPolicyCliTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.output_path = Path(self.temp.name) / "github-output"

    def state(self, *, enabled=True, waiting=False, complete=False):
        return {
            "enabled": enabled, "waiting": waiting, "ready": enabled and not waiting,
            "starts_on": "2026-12-17",
            "reason": "automation_disabled" if not enabled else
                      "scheduled_start_pending" if waiting else "ready",
            "complete": complete,
            "accepted": {"free": 50 if complete else 0, "premium": 100 if complete else 0},
        }

    def cli(self, command, gateway, *, day="2026-12-17", allow_ai=False):
        self.output_path.write_text("", encoding="utf-8")
        env = {"GITHUB_OUTPUT": str(self.output_path)}
        if allow_ai:
            env["OPENAI_API_KEY"] = "sk-offline-placeholder-never-sent"
        else:
            env = NoPaidKeyEnvironment(env)
        output, failure = io.StringIO(), None
        with patch.object(pipeline, "Gateway", return_value=gateway), \
                patch.object(pipeline, "PaidAI") as paid, \
                patch.object(pipeline, "DailyPipeline") as worker, \
                patch.object(pipeline.os, "environ", env), \
                patch.object(pipeline.sys, "argv", ["daily_question_pipeline.py", command, "--day", day]), \
                redirect_stdout(output):
            worker.return_value.run.return_value = {"day": day, "complete": False, "new_api_calls": 0}
            try:
                pipeline.main()
            except pipeline.PipelinePaused as error:
                failure = error
        text = output.getvalue()
        result = json.loads(text) if text else None
        outputs = dict(line.split("=", 1) for line in self.output_path.read_text().splitlines())
        return result, outputs, paid, worker, failure

    def test_select_day_reports_waiting_and_latest_ready_state_without_claiming_completion(self):
        for waiting, complete in ((True, False), (False, False), (False, True)):
            with self.subTest(waiting=waiting, complete=complete):
                gateway = PolicyReadinessGateway(self.state(waiting=waiting, complete=complete))
                day = "2026-12-11" if waiting else "2026-12-17"
                result, outputs, paid, worker, failure = self.cli("select-day", gateway, day=day)
                self.assertIsNone(failure)
                self.assertEqual(result["day"], "2026-12-17")
                self.assertIs(result["ready"], not waiting)
                self.assertIs(result["waiting"], waiting)
                self.assertIs(result["complete"], complete)
                self.assertEqual(outputs, {
                    "day": "2026-12-17", "ready": "false" if waiting else "true",
                    "waiting": "true" if waiting else "false", "complete": "true" if complete else "false",
                    "generate_today": "false" if waiting else "true",
                })
                self.assertEqual(gateway.calls, [
                    ("resume_day", {"day": day}), ("status", {"day": "2026-12-17"}),
                ])
                paid.assert_not_called()
                worker.assert_not_called()

    def test_old_under_target_is_not_paid_again_but_unpublished_free_recovers(self):
        outer = self
        class BacklogGateway(PolicyReadinessGateway):
            def __init__(self, published):
                super().__init__(outer.state(), selected_day="2026-12-16")
                self.published = published
            def call(self, action, payload):
                if action == "status":
                    self.calls.append((action, copy.deepcopy(payload)))
                    state = outer.state()
                    if payload["day"] == "2026-12-16":
                        state["accepted"] = {"free": 8, "premium": 4}
                        state["published"] = {"free": self.published, "premium": 4}
                    else:
                        state["published"] = {"free": 0, "premium": 0}
                    state["starts_on"] = "2026-12-16"
                    return state
                return super().call(action, payload)
        for published, requested in ((8, "2026-12-17"), (3, "2026-12-16")):
            gateway = BacklogGateway(published)
            result, outputs, paid, worker, failure = self.cli("select-day", gateway)
            self.assertIsNone(failure)
            self.assertEqual(result["day"], requested)
            self.assertEqual(result["generate_today"], published == 8)
            paid.assert_not_called()
            worker.assert_not_called()

    def test_manual_run_before_start_or_disabled_does_not_read_key_or_create_worker(self):
        for enabled, waiting in ((True, True), (False, True), (False, False)):
            with self.subTest(enabled=enabled, waiting=waiting):
                gateway = PolicyReadinessGateway(self.state(enabled=enabled, waiting=waiting))
                day = "2026-12-11" if waiting else "2026-12-17"
                result, _, paid, worker, failure = self.cli("run", gateway, day=day)
                self.assertIsNone(failure)
                self.assertFalse(result["ready"])
                self.assertFalse(result["complete"])
                self.assertEqual(result["new_api_calls"], 0)
                self.assertEqual(result["reason"], "automation_disabled" if not enabled else
                                 "scheduled_start_pending")
                self.assertEqual(gateway.calls, [("status", {"day": day})])
                paid.assert_not_called()
                worker.assert_not_called()

    def test_manual_run_can_continue_when_server_reports_start_date_ready(self):
        gateway = PolicyReadinessGateway(self.state())
        _, _, paid, worker, failure = self.cli("run", gateway, allow_ai=True)
        self.assertIsNone(failure)
        paid.assert_called_once_with(gateway, "2026-12-17", "sk-offline-placeholder-never-sent")
        worker.assert_called_once_with(gateway, paid.return_value, pipeline.ROOT)
        worker.return_value.run.assert_called_once_with("2026-12-17", max_seconds=2100)

    def test_missing_malformed_or_inconsistent_policy_metadata_fails_closed(self):
        variants = [{}]
        for key, value in (("ready", "true"), ("waiting", "false"), ("enabled", 1),
                           ("waiting", True), ("reason", "PRIVATE_POLICY_REASON"),
                           ("starts_on", "PRIVATE_POLICY_REASON")):
            state = self.state()
            state[key] = value
            variants.append(state)
        for command in ("run", "select-day"):
            for state in variants:
                with self.subTest(command=command, fields=list(state)):
                    result, outputs, paid, worker, failure = self.cli(
                        command, PolicyReadinessGateway(state),
                    )
                    self.assertIsInstance(failure, pipeline.PipelinePaused)
                    self.assertTrue(str(failure).startswith("policy_"))
                    self.assertNotIn("PRIVATE_POLICY_REASON", str(failure))
                    self.assertIsNone(result)
                    self.assertEqual(outputs, {})
                    paid.assert_not_called()
                    worker.assert_not_called()

    def test_workflow_requires_explicit_ready_and_not_waiting_at_every_mutating_stage(self):
        source = (Path(__file__).resolve().parents[1] /
                  ".github/workflows/daily-question-generation.yml").read_text(encoding="utf-8")
        for name in (
            "Generate independently solve review and publish accepted candidates",
            "Materialize accepted Free questions from durable private state",
            "Commit exactly the accepted public Free bank and archives",
        ):
            block = source.split("      - name: " + name + "\n", 1)[1]
            condition = next(line.strip() for line in block.splitlines() if line.strip().startswith("if:"))
            self.assertIn("steps.day.outputs.ready == 'true'", condition)
            self.assertIn("steps.day.outputs.waiting == 'false'", condition)
            self.assertNotIn("||", condition)
        for job in ("deploy", "verify"):
            block = source.split("\n  " + job + ":\n", 1)[1]
            condition = next(line.strip() for line in block.splitlines() if line.startswith("    if:"))
            self.assertIn("needs.generate.outputs.ready == 'true'", condition)
            self.assertIn("needs.generate.outputs.waiting == 'false'", condition)
            self.assertNotIn("||", condition)
        dollar = chr(36)
        self.assertIn("ready: " + dollar + "{{ steps.day.outputs.ready }}", source)
        self.assertIn("waiting: " + dollar + "{{ steps.day.outputs.waiting }}", source)


class StatusBudgetPrivacyTests(unittest.TestCase):
    def test_status_cli_omits_all_private_budget_fields_without_mutating_gateway_result(self):
        state = {
            "ok": True, "day": DAY, "complete": False,
            "accepted": {"free": 5, "premium": 7},
            "budget": {
                "campaign_limit_usd": 42.123456,
                "campaign_started_at": "2080-02-03T04:05:06Z",
                "campaign_ends_at": "2081-03-04T05:06:07Z",
                "campaign_used_or_reserved_usd": 6.54321,
                "daily_limit_usd": 2.345678,
                "monthly_limit_usd": 12.345678,
            },
        }
        original = copy.deepcopy(state)
        output = io.StringIO()
        with patch("sys.argv", ["daily_question_pipeline.py", "status", "--day", DAY]), \
             patch.object(pipeline, "Gateway") as gateway, \
             patch.object(pipeline, "PaidAI") as paid, \
             patch.dict(pipeline.os.environ, {"GITHUB_OUTPUT": ""}), redirect_stdout(output):
            gateway.return_value.call.return_value = state
            pipeline.main()
            gateway.return_value.call.assert_called_once_with("status", {"day": DAY})
            paid.assert_not_called()
        result = json.loads(output.getvalue())
        self.assertNotIn("budget", result)
        self.assertNotIn("2081-03-04", output.getvalue())
        self.assertNotIn("42.123456", output.getvalue())
        self.assertEqual(result["accepted"], original["accepted"])
        self.assertEqual(state, original)

    def test_require_complete_still_rejects_incomplete_status_with_private_budget_removed(self):
        for complete in (False, True):
            with self.subTest(complete=complete):
                output = io.StringIO()
                with patch("sys.argv", ["daily_question_pipeline.py", "status", "--day", DAY, "--require-complete"]), \
                     patch.object(pipeline, "Gateway") as gateway, \
                     patch.object(pipeline, "PaidAI") as paid, \
                     patch.dict(pipeline.os.environ, {"GITHUB_OUTPUT": ""}), redirect_stdout(output):
                    gateway.return_value.call.return_value = {
                        "ok": True, "complete": complete, "budget": {"private_marker": "PRIVATE_BUDGET"},
                    }
                    if complete:
                        pipeline.main()
                    else:
                        with self.assertRaisesRegex(SystemExit, "Daily quota remains incomplete"):
                            pipeline.main()
                    paid.assert_not_called()
                self.assertEqual(json.loads(output.getvalue()), {"ok": True, "complete": complete})
                self.assertNotIn("PRIVATE_BUDGET", output.getvalue())


if __name__ == "__main__":
    unittest.main()


class SplitRecoveryTests(unittest.TestCase):
    def test_historical_pending_does_not_select_a_paid_historical_generation_day(self):
        from contextlib import redirect_stdout
        class Gateway:
            def call(self, action, payload):
                if action == "resume_day":
                    return {"day": "2026-12-16"}
                day = payload["day"]
                count = 50 if day == "2026-12-16" else 0
                return {"day": day, "enabled": True, "waiting": False, "ready": True,
                        "starts_on":"2026-12-16", "reason":"ready", "complete": False,
                        "accepted":{"free":count,"premium":0},
                        "published":{"free":34 if count else 0,"premium":0}}
        with patch.object(pipeline, "Gateway", return_value=Gateway()), \
                patch.object(pipeline.sys, "argv", ["daily_question_pipeline.py","select-day","--day","2026-12-19","--split-recovery"]), \
                patch.object(pipeline.os, "environ", {}), redirect_stdout(io.StringIO()) as out:
            pipeline.main()
        result=json.loads(out.getvalue())
        self.assertEqual(result["day"],"2026-12-19")
        self.assertTrue(result["generate_today"])
        self.assertEqual(result["recovery_days"],["2026-12-16"])

    def test_bad_old_date_is_deferred_and_valid_day_can_materialize(self):
        from contextlib import redirect_stdout
        import daily_free_publication as pub
        class Gateway:
            def call(self, action,payload):
                assert action == "pending_free"
                return {"questions":[{"id":payload["day"]}]}
        def mock_materialize(root,day,eligible):
            if day=="2026-12-16":
                raise ValueError("isolated validation failure")
            return {"day":day,"ready":True,"accepted":len(eligible)}
        with patch.object(pipeline,"Gateway",return_value=Gateway()), \
                patch.object(pub,"partition_free",side_effect=lambda day,rows:(rows,{})), \
                patch.object(pub,"materialize",side_effect=mock_materialize), \
                patch.object(pipeline.sys,"argv",["daily_question_pipeline.py","materialize-days","--days","2026-12-16,2026-12-19"]), \
                patch.object(pipeline.os,"environ",{}), redirect_stdout(io.StringIO()) as out:
            pipeline.main()
        result=json.loads(out.getvalue())
        self.assertEqual(result["ready_days"],["2026-12-19"])
        self.assertEqual(result["days"][0]["reason"],"publication_validation_blocked")

    def test_verify_marks_only_eligible_ids_after_live_receipt(self):
        from contextlib import redirect_stdout
        import daily_free_publication as pub
        rows=[{"id":"eligible"},{"id":"held"}]
        calls=[]
        class Gateway:
            def call(self, action,payload):
                calls.append((action,payload))
                if action=="pending_free":
                    return {"questions":rows}
                self_outer.assertEqual(payload["question_ids"],["eligible"])
                return {"ok":True,"marked_published":1}
        self_outer=self
        with patch.object(pipeline,"Gateway",return_value=Gateway()), \
                patch.object(pub,"partition_free",return_value=([rows[0]],{"editorial_review":1})), \
                patch.object(pub,"verify_deployment",return_value={"commit":"a"*40,"verified_free_questions":1}), \
                patch.object(pipeline.sys,"argv",["daily_question_pipeline.py","verify-days","--days","2026-12-16"]), \
                patch.object(pipeline.os,"environ",{}), redirect_stdout(io.StringIO()) as out:
            pipeline.main()
        result=json.loads(out.getvalue())
        self.assertEqual(result["days"][0]["held"],1)
        self.assertEqual(result["days"][0]["marked_published"],1)
        self.assertEqual([x[0] for x in calls],["pending_free","mark_free_published"])
