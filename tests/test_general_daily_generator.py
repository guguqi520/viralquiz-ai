"""Behavioral checks for real generation, solved answers and safe publication."""
from __future__ import annotations
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import random
import tempfile
import unittest

import general_daily_generator as daily
from general_daily_publication import validate_general_publication

NOW = datetime(2026,12,10,12,tzinfo=timezone.utc)
ROOT = Path(__file__).resolve().parents[1]


def fixture(root: Path) -> None:
    old = ["Which number follows 4 when counting?", "数数时4后面是什么？",
           ["3|3","5|5","6|6","7|7"],1]
    (root/"questions.js").write_text("const data = "+json.dumps([
        {"id":"logic","q":[old]}])+";\n")
    (root/"ai-questions.json").write_text(json.dumps({"source":"openai","questions":[]}))
    (root/"daily-status.json").write_text(json.dumps({"date":"2026-12-09"}))
    (root/"daily-questions.json").write_text(json.dumps({"date":"2026-12-09"}))


class GeneralDailyGeneratorTests(unittest.TestCase):
    def test_known_answers_across_ten_different_mechanisms(self):
        cases = [
            ("balance",[4,7],11), ("grid",[3,3,1,1],8),
            ("remainders",[47,7,9,40,52],47), ("rotation",[0,2,4,1],7),
            ("toggles",[3,6,9],2), ("tokens",[2,5,10,4],4),
            ("queue",[2,3,1,2,3,4,5],5), ("sets",[18,9,8,4],9),
            ("pairs",[10,1,2,3,7,8,9],3), ("squares",[2,3],8),
        ]
        for kind,parameters,answer in cases:
            with self.subTest(kind=kind):
                spec={"kind":kind,"parameters":parameters}
                row,explanation,actual=daily.render(spec)
                self.assertEqual(actual,answer)
                self.assertEqual(daily.secondary_answer(spec),answer)
                expected="|".join(daily.DIRECTIONS[answer]) if kind=="rotation" else f"{answer}|{answer}"
                self.assertEqual(row[2][row[3]],expected)
                self.assertEqual(len(set(row[2])),4)
                self.assertTrue(all(explanation))

    def test_many_valid_specs_have_unique_keys_and_bounded_browser_text(self):
        rng=random.Random(901)
        for kind in daily.KINDS:
            for _ in range(15):
                row,explanation,answer=daily.render(daily.make_spec(kind,rng))
                self.assertEqual(len(row[2]),4)
                self.assertTrue(all(len(text)<=350 for text in row[:2]))
                self.assertTrue(all(not any(ch in text for ch in "<>&|\r\n") for text in row[:2]+explanation))

    def test_ambiguous_or_unknown_specs_are_rejected(self):
        for spec in [
            {"kind":"unknown","parameters":[1]},
            {"kind":"remainders","parameters":[12,2,4,1,20]},
            {"kind":"balance","parameters":[True,3]},
            {"kind":"queue","parameters":[1,2,1,1,3]},
        ]:
            with self.subTest(spec=spec),self.assertRaises(ValueError): daily.render(spec)

    def test_first_publication_is_new_and_same_day_rerun_preserves_every_byte(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory); fixture(root)
            result=daily.publish(root,now=NOW)
            self.assertTrue(result["changed"])
            self.assertEqual(result["api_spend_usd"],0)
            names=["ai-questions.json","daily-questions.json","daily-status.json",daily.HISTORY]
            before={name:(root/name).read_bytes() for name in names}
            rerun=daily.publish(root,now=NOW+timedelta(minutes=5))
            self.assertFalse(rerun["changed"])
            self.assertEqual(before,{name:(root/name).read_bytes() for name in names})
            status=json.loads((root/"daily-status.json").read_text())
            payload=json.loads((root/"daily-questions.json").read_text())
            validate_general_publication(root,status)
            self.assertEqual(status["date"],"2026-12-10")
            self.assertEqual(len({s["kind"] for s in payload["verification_specs"]}),5)
            self.assertEqual(json.loads((root/"ai-questions.json").read_text())["source"],"mixed-reviewed-general")

    def test_either_language_old_stem_cannot_be_relabelled_new(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory); fixture(root)
            original,_,_=daily.build_round(root,"2026-12-10")
            old=original[0]
            bank={"source":"openai","questions":[old]}
            (root/"ai-questions.json").write_text(json.dumps(bank))
            rows,_,_=daily.build_round(root,"2026-12-10")
            self.assertNotIn(old[0],[row[0] for row in rows])
            self.assertNotIn(old[1],[row[1] for row in rows])

    def test_thirty_days_are_new_and_keep_historical_dedup_after_bank_pruning(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory); fixture(root); seen=set(); signatures=set()
            for offset in range(30):
                daily.publish(root,now=NOW+timedelta(days=offset))
                payload=json.loads((root/"daily-questions.json").read_text())
                stems={daily.clean(row[lang]) for row in payload["general"] for lang in (0,1)}
                self.assertFalse(seen & stems); seen.update(stems)
                current={daily.digest(spec) for spec in payload["verification_specs"]}
                self.assertFalse(signatures & current); signatures.update(current)
                # Permanent history must still protect questions no longer in bank.
                (root/"ai-questions.json").write_text(json.dumps({"source":"mixed-reviewed-general","questions":payload["general"]}))
            self.assertEqual(len(daily.history(root)["publications"]),30)

    def test_answer_tampering_fails_even_if_attacker_recomputes_digest(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory); fixture(root); daily.publish(root,now=NOW)
            payload=json.loads((root/"daily-questions.json").read_text())
            status=json.loads((root/"daily-status.json").read_text())
            payload["general"][0][3]=(payload["general"][0][3]+1)%4
            status["content_sha256"]=daily.digest(payload)
            with self.assertRaisesRegex(ValueError,"differ from solved"):
                daily.verify_publication(payload,status)

    def test_fake_api_provenance_and_mixed_dates_fail(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory); fixture(root); daily.publish(root,now=NOW)
            payload=json.loads((root/"daily-questions.json").read_text())
            status=json.loads((root/"daily-status.json").read_text())
            status["generation"]["external_api_calls"]=1
            with self.assertRaisesRegex(ValueError,"provenance"): daily.verify_publication(payload,status)
            status["date"]="2026-12-11"
            with self.assertRaises(ValueError): validate_general_publication(root,status)

    def test_future_or_backdated_generation_does_not_write(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory); fixture(root)
            before=(root/"daily-status.json").read_bytes()
            for day in ("2026-12-09","2026-12-11"):
                with self.assertRaisesRegex(ValueError,"current scheduled day"):
                    daily.publish(root,day=day,now=NOW)
            self.assertEqual(before,(root/"daily-status.json").read_bytes())

    def test_workflow_deploys_committed_round_without_any_paid_api_secret(self):
        workflow=(ROOT/".github/workflows/general-daily-publish.yml").read_text()
        self.assertIn("workflow_dispatch:",workflow)
        self.assertNotIn("schedule:",workflow)
        self.assertIn("workflow_dispatch:",workflow)
        self.assertIn("uses: ./.github/workflows/pages.yml",workflow)
        self.assertIn("expected_commit:",workflow)
        self.assertIn("GENERAL_DAILY_PUBLICATION_PAUSED",workflow)
        self.assertNotIn("OPENAI_API_KEY",workflow)
        self.assertNotIn("--confirm-paid",workflow)
        legacy=json.loads((ROOT/"daily-ai-config.json").read_text())
        self.assertIs(legacy["enabled"],False)
        self.assertEqual(legacy["max_monthly_estimated_usd"],2)


if __name__ == "__main__": unittest.main()
