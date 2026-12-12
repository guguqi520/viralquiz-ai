"""Free lobby smoke tests: distinct sections, safe sharing and JavaScript syntax.

No paid endpoints, user identity, HTTP calls or external browser services.
"""
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
SOURCE = (ROOT / "index.html").read_text(encoding="utf-8")


class FreeHomepageEngagementTests(unittest.TestCase):
    def test_three_clear_play_categories_with_existing_actions(self):
        for heading in ("Brain & trivia", "Visual & speed",
                        "Personality & friends"):
            self.assertIn(heading, SOURCE)
        for action in ('["logic","trivia"].includes(g.id)',
                       'g.id==="visual"', 'g.id==="personality"',
                       'extraTiles()', 'visualTiles()', 'coupleStart()',
                       'videoOpen(0)', 'function challengeTile(g)'):
            self.assertIn(action, SOURCE)

    def test_free_value_and_bilingual_short_round(self):
        self.assertNotIn("Question bank: ", SOURCE)
        self.assertNotIn("题库共 ", SOURCE)
        self.assertNotIn("基础免费题库：", SOURCE)
        self.assertIn("function freeLibraryMeta(count,seconds)", SOURCE)
        self.assertIn('function nextFreeKind(id)', SOURCE)
        self.assertIn('function resultEncouragement()', SOURCE)
        self.assertIn('换个分类继续玩', SOURCE)
        self.assertIn('start(kind)', SOURCE)
        self.assertIn('downloadCard()', SOURCE)
        self.assertIn("不服？再来一局", SOURCE)

    def test_no_fake_daily_newness_or_live_checkout_upsell(self):
        self.assertIn("Start the daily challenge", SOURCE)
        self.assertIn("五题全对？敢试吗？", SOURCE)
        self.assertIn("满分？没那么容易。", SOURCE)
        self.assertIn("你怕哪一关？", SOURCE)
        self.assertNotIn("99% of players", SOURCE)
        self.assertNotIn("99%的人", SOURCE)
        self.assertIn('onclick="dailyFeaturedStart()"', SOURCE)
        self.assertNotIn("existing published Free bank", SOURCE)
        self.assertNotIn("自适应限时挑战", SOURCE)
        self.assertNotIn("并非今天AI新生成", SOURCE)
        self.assertNotIn("Estimated intensity", SOURCE)
        self.assertNotIn("预估挑战强度", SOURCE)
        self.assertNotIn("Play new questions →", SOURCE)
        self.assertIn("playviralquiz.com", SOURCE)
        self.assertNotIn("guguqi520.github.io/viralquiz-ai/", SOURCE)
        self.assertNotIn('checkout.sessions.create(', SOURCE)
        self.assertNotIn('sk_live_', SOURCE)

    def test_result_achievements_are_score_based_and_free(self):
        self.assertIn('function roundAchievement()', SOURCE)
        self.assertIn('if(score===5)', SOURCE)
        self.assertIn('if(bestStreak>=3)', SOURCE)
        self.assertIn('if(score>=3)', SOURCE)
        self.assertIn('result-achievement', SOURCE)
        self.assertIn('${roundAchievement()}', SOURCE)
        self.assertIn('Curious Explorer', SOURCE)
        self.assertIn('满分达人', SOURCE)
        self.assertNotIn('unlockAchievement(', SOURCE)

    def test_free_category_quest_has_local_progress_only(self):
        self.assertIn('free-quest.js?v=3.6', SOURCE)
        self.assertIn('FREE 3-CATEGORY QUEST', SOURCE)
        self.assertIn('vq2quest', SOURCE)
        self.assertIn('freeQuestMark(freeQuest,game.id)', SOURCE)
        self.assertIn('freeQuestNext(freeQuest,id)', SOURCE)
        self.assertIn('freeQuest.length/3*100', SOURCE)

    def test_daily_picks_do_not_reveal_user_location(self):
        daily = (ROOT / "daily.js").read_text(encoding="utf-8")
        markup = daily.split("function dailyHomeMarkup(){", 1)[1].split(
            "function dailyRenderHome(){", 1)[0]
        for forbidden in ("Perth time", "珀斯时间", "Perth date", "珀斯日期",
                          "Western Australia", "用户所在地", "Your location"):
            self.assertNotIn(forbidden, markup)
        self.assertIn("DAILY CHALLENGE", SOURCE)
        self.assertIn("每日挑战", SOURCE)
        self.assertNotIn("The selection rotates each day", markup)
        self.assertNotIn("每天轮换", markup)
        self.assertNotIn("published AI bank", markup)
        self.assertNotIn("Last new AI publication", markup)
        self.assertIn("Try five more", markup)
        self.assertIn("再挑战五题", markup)
        self.assertIn('daily.js?v=3.13', SOURCE)
        player_home = SOURCE.split("function home(){", 1)[1].split("function start(id,s)", 1)[0]
        for forbidden in ("adaptive timed", "自适应", "答得快就换题型",
                          "not newly generated", "并非今天", "基础免费题库："):
            self.assertNotIn(forbidden, player_home)

    def test_bilingual_mobile_typography_keeps_labels_readable(self):
        self.assertIn('text-wrap:balance', SOURCE)
        self.assertIn('@media(max-width:440px)', SOURCE)
        self.assertIn('.grid{grid-template-columns:1fr', SOURCE)
        self.assertIn('.answers button{line-height:1.5;overflow-wrap:anywhere', SOURCE)
        self.assertNotIn('white-space:nowrap}.answers', SOURCE)
        for phrase in ('五题全对？敢试吗？', '满分？没那么容易。', '你怕哪一关？'):
            self.assertIn(phrase, SOURCE)

    def test_result_navigation_preserves_score_and_keyboard_focus(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("Node is not installed on this runner")
        check = subprocess.run([node, "tests/public_game_navigation_test.cjs"],
                               cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(check.returncode, 0, check.stderr)

    def test_inline_javascript_parses(self):
        scripts = re.findall(r"<script(?:\s[^>]*)?>(.*?)</script>",
                             SOURCE, flags=re.S | re.I)
        self.assertTrue(scripts, "Missing inline gameplay script")
        node = shutil.which("node")
        if not node:
            self.skipTest("Node is not installed on this runner")
        with tempfile.TemporaryDirectory() as temp:
            for i, script in enumerate(scripts):
                path = Path(temp) / f"inline-{i}.js"
                path.write_text(script, encoding="utf-8")
                check = subprocess.run([node, "--check", str(path)],
                                       capture_output=True, text=True)
                self.assertEqual(check.returncode, 0, check.stderr)


if __name__ == "__main__":
    unittest.main()
