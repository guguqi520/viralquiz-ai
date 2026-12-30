"""Capacitor skeleton must package only verified public material."""
from html.parser import HTMLParser
from urllib.parse import urlsplit
import subprocess
import sys
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[1]
MOBILE=ROOT/"mobile"
spec=importlib.util.spec_from_file_location("vq_mobile_builder",MOBILE/"prepare_app.py")
module=importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class MobileScaffoldTests(unittest.TestCase):
    def test_native_project_is_versioned_and_not_store_ready(self):
        package=json.loads((MOBILE/"package.json").read_text())
        config=json.loads((MOBILE/"capacitor.config.json").read_text())
        self.assertTrue(package["private"])
        self.assertEqual(package["dependencies"]["@capacitor/core"],"9.1.1")
        self.assertEqual(config["webDir"],"www")
        self.assertEqual(config["appName"],json.loads((ROOT/"app-names.json").read_text())["en"])
        self.assertFalse(module.STORE_RELEASE_READY)

    def test_native_billing_and_password_runtime_contracts(self):
        for script in ("native_billing_runtime_test.cjs", "native_membership_recovery_test.cjs", "native_plans_runtime_test.cjs", "native_login_runtime_test.cjs", "native_public_data_test.cjs", "native_session_runtime_test.cjs", "member_session_persistence_test.cjs", "native_member_state_test.cjs", "native_age_signals_test.cjs", "native_premium_age_recovery_test.cjs", "native_premium_mode_switch_test.cjs", "native_locale_test.cjs", "ios_community_runtime_test.cjs"):
            result=subprocess.run(["node",str(ROOT/"tests"/script)],capture_output=True,text=True)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)

    def test_quizzy_profile_and_free_case_are_packaged_on_both_platforms(self):
        sys.path.insert(0, str(MOBILE))
        import prepare_ios
        with tempfile.TemporaryDirectory(prefix="vq-quizzy-") as tmp:
            for name, builder in (("android", module.prepare), ("ios", prepare_ios.prepare)):
                with self.subTest(platform=name):
                    bundle = Path(tmp) / name
                    builder(bundle)
                    self.assertIn('href="about.html#quizzy"', (bundle / "index.html").read_text())
                    profile = (bundle / "about.html").read_text()
                    for marker in ('id="quizzy"', 'data-i18n="mascot.permissions"', 'href="mailto:',
                                   'file=detective&amp;tier=free', 'src="art-fox-detective.webp"'):
                        self.assertIn(marker, profile)
                    for page in ("index.html", "free-library.html", "daily-journey.html"):
                        markup = (bundle / page).read_text()
                        self.assertIn('src="season-calendar.js"', markup)
                        for web_marker in ('data-web-practice', 'data-guest-practice', 'href="field-guide.html"',
                                           'href="puzzle-guide.html"', 'href="#practice"', 'href="index.html#practice"'):
                            self.assertNotIn(web_marker, markup)
                    self.assertIn('href="member-login.html?next=daily-journey.html"', (bundle / "daily-journey.html").read_text())
                    for asset in ("guest-entry.js", "guest-practice.js", "guest-practice.css", "guest-metrics.js",
                                  "field-guide.css", "field-guide.js", "i18n-puzzle-guide.js"):
                        self.assertFalse((bundle / asset).exists(), asset)
                    for asset in ("art-fox-detective.webp", "art-fox-star.webp", "midnight-free.js",
                                  "season-calendar.js", "art-winter-village.webp", "art-midnight-sky.webp",
                                  "art-festive-gift.webp", "art-festive-clock.webp", "art-fox-gift.webp", "art-fox-party.webp"):
                        self.assertGreater((bundle / asset).stat().st_size, 0)
                    self.assertIn('VQLocale.register("mascot",', (bundle / "i18n-core.js").read_text())

    def test_extra_game_share_targets_for_both_native_bundles_and_web(self):
        sys.path.insert(0, str(MOBILE))
        import prepare_ios
        with tempfile.TemporaryDirectory(prefix="vq-public-sharing-") as tmp:
            cases = [("web", ROOT / "index.html", "https://preview.example", "https://preview.example")]
            for name, builder, origin in (("android", module.prepare, "https://localhost"),
                                          ("ios", prepare_ios.prepare, "capacitor://localhost")):
                destination = Path(tmp) / name
                builder(destination)
                for asset in ("community.html", "community.js", "community-copy.js", "community.css", "ios-community-entry.js"):
                    self.assertTrue((destination / asset).is_file(), name + ": " + asset)
                for page in ("index.html", "member-login.html", "contact.html", "free-library.html"):
                    rendered = (destination / page).read_text()
                    self.assertEqual(rendered.count('src="ios-community-entry.js"'), 1, name + ": " + page)
                    self.assertEqual(rendered.count('src="community-copy.js"'), 1, name + ": " + page)
                    self.assertEqual(rendered.count('href="community.css"'), 1, name + ": " + page)
                for page in ("password-reset.html", "premium-library.html", "premium-curriculum.html"):
                    self.assertNotIn('ios-community-entry.js', (destination / page).read_text(), name + ": " + page)
                self.assertEqual((destination / "ios-community-entry.js").read_bytes(),
                                 (MOBILE / "native/ios/community-entry.js").read_bytes())
                cases.append((name, destination / "index.html", origin, "https://playviralquiz.com"))
            for name, path, origin, expected in cases:
                check = subprocess.run(["node", str(ROOT / "tests/native_public_sharing_test.cjs"),
                                        str(path), origin, expected], capture_output=True, text=True)
                self.assertEqual(check.returncode, 0, name + ": " + check.stdout + check.stderr)
                social = subprocess.run(["node", str(ROOT / "tests/native_social_sharing_test.cjs"),
                                         str(path.with_name("social.js")), origin, expected], capture_output=True, text=True)
                self.assertEqual(social.returncode, 0, name + ": " + social.stdout + social.stderr)

    def test_native_preview_uses_only_public_assets_and_is_reproducible(self):
        with tempfile.TemporaryDirectory(prefix="viralquiz-mobile-test-") as tmp:
            dest=Path(tmp)/"www"
            status=module.prepare(dest)
            self.assertEqual(status["status"],"ANDROID_RELEASE_CANDIDATE_GATED")
            self.assertFalse(status["store_submission_ready"])
            self.assertEqual(status["phase"], "prepared_assets")
            self.assertNotIn("paid_access_enabled", status)
            self.assertFalse(status["server_activation_performed"])
            self.assertTrue(status["server_entitlement_required"])
            self.assertEqual(status["native_billing"], "google_play_compiled_capabilities_and_server_approval")
            self.assertFalse(status["adult_content_included"])
            age_probe=subprocess.run(["node",str(ROOT/"tests/native_age_entry_test.cjs"),str(dest)],capture_output=True,text=True)
            self.assertEqual(age_probe.returncode,0,age_probe.stdout+age_probe.stderr)
            for name in ("index.html","questions.js","manifest.webmanifest",
                         "app-icon-192.png","app-icon-512.png","service-worker.js",
                         "i18n.js","i18n-pages.js","i18n-age.js","localized-questions.js",
                         "premium-curriculum.html","training.js","training-api.js",
                         "training-content.js","training-copy.js","training.css","premium-learning-copy.js",
                         "native-runtime.js","native-messages.js","native-billing.js","native-login.js","native-session.js","native-locale.js",
                         "native-shell.js","native-shell-copy.js","native-member-state.js","native-plans.css"):
                self.assertTrue((dest/name).is_file(),name)
            for name in module.EXCLUDE | {"adult-questions.json","adult.js","adult-bank.js"}:
                self.assertFalse((dest/name).exists(),name)
            for name in ("training-content.js", "training-copy.js", "training.css"):
                self.assertEqual((dest/name).read_bytes(), (ROOT/name).read_bytes(),
                                 name+": native package must use the same capability-gated course client")
            account=(dest/"member-login.js").read_text()
            self.assertNotIn("general-live-customer-portal",account)
            self.assertNotIn("billing.stripe.com",account)
            self.assertIn("/auth/v1/verify",account)
            self.assertIn("/auth/v1/token?grant_type=password",(dest/"native-login.js").read_text())
            self.assertNotIn("general-live-plans.js",(dest/"plans.html").read_text())
            self.assertIn("readMembership",(dest/"premium-library.js").read_text())
            self.assertIn("native-privacy.js",(dest/"privacy.html").read_text())
            self.assertIn("VQNativeData.daily(dailyValidate)",(dest/"daily.js").read_text())
            self.assertIn("VQNativeData.fetch('ai-questions.json'",(dest/"ai.js").read_text())
            self.assertIn("VQNativeData.fetch(path",(dest/"free-library-player.js").read_text())
            self.assertIn("await digest(bytes)!==pointer.sha256",(dest/"free-library-player.js").read_text())
            self.assertIn("native-plans.js",(dest/"plans.html").read_text())
            self.assertNotIn("buy.stripe.com",(dest/"monetization.js").read_text())
            self.assertIn('function link(){let u=new URL("https://playviralquiz.com/");',(dest/"index.html").read_text())
            # The updated web allowlist must still narrow to supported native
            # destinations. Execute the packaged client rather than checking
            # a particular source-code spelling of its route list.
            route_probe=r'''
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const box={URL,URLSearchParams,location:{origin:"https://localhost",href:"https://localhost/index.html"},
 document:{addEventListener(){}},addEventListener(){},setInterval(){},
 sessionStorage:{getItem:()=>null},fetch(){throw Error("No network permitted in native route test");}};
box.window=box;vm.createContext(box);vm.runInContext(fs.readFileSync(process.argv[1],"utf8"),box);
const route=box.VQPlayer.continuation;
assert.equal(route("plans.html?paid=true"),"plans.html");
assert.equal(route("premium-library.html?mode=learn&lang=fr&role=admin"),"premium-library.html?mode=learn&lang=fr");
assert.equal(route("premium-library.html?mode=challenge&paid=true"),"premium-library.html?mode=challenge");
assert.equal(route("premium-curriculum.html?track=logic&lang=fr&paid=true"),"premium-curriculum.html?track=logic&lang=fr");
assert.equal(route("premium-curriculum.html?track=admin&role=owner"),"premium-curriculum.html");
assert.equal(route("premium-curriculum.html?unit=numbers-cycles&lang=zh-CN&paid=true"),"premium-curriculum.html?track=numbers&unit=numbers-cycles&lang=zh-CN");
assert.equal(route("premium-curriculum.html?track=logic&unit=numbers-cycles"),"premium-curriculum.html?track=logic");
vm.runInContext(fs.readFileSync(process.argv[3],"utf8"),box);
assert.equal(box.VQTrainingContent.units.length,18);
for(const unit of box.VQTrainingContent.units){
 assert.equal(route("premium-curriculum.html?unit="+unit.id+"&lang=fr&paid=true"),
  "premium-curriculum.html?track="+unit.trackId+"&unit="+unit.id+"&lang=fr");
 const otherTrack=unit.trackId==="logic"?"numbers":"logic";
 assert.equal(route("premium-curriculum.html?track="+otherTrack+"&unit="+unit.id),
  "premium-curriculum.html?track="+otherTrack);
}
for(const value of ["player-insights.html","https://evil.invalid/plans.html","https://user@localhost/plans.html"])
 assert.equal(route(value),null,"Unpackaged, external and credential-bearing routes must stay unavailable");
delete box.document;vm.runInContext(fs.readFileSync(process.argv[2],"utf8"),box);
assert.equal(box.VQNative.routeLink("premium-curriculum.html?track=logic&lang=fr"),"premium-curriculum.html?track=logic&lang=fr");
assert.equal(box.VQNative.routeLink("https://playviralquiz.com/premium-curriculum.html?track=numbers"),"premium-curriculum.html?track=numbers");
assert.equal(box.VQNative.routeLink("community.html?lang=ko"),"community.html?lang=ko");
assert.equal(box.VQNative.routeLink("https://playviralquiz.com/community.html?lang=zh-TW"),"community.html?lang=zh-TW");
for(const target of ["https://www.facebook.com/ViralQuizAI","https://www.instagram.com/playviralquiz/"])assert.equal(box.VQNative.routeLink(target),target);
assert.equal(box.VQNative.routeLink("https://checkout.stripe.com/test"),null,"Skill Paths cannot reopen website checkout in the native app");
'''
            probe=subprocess.run(["node","-e",route_probe,str(dest/"player-client.js"),str(dest/"native-runtime.js"),str(dest/"training-content.js")],
                                 capture_output=True,text=True)
            self.assertEqual(probe.returncode,0,probe.stdout+probe.stderr)
            # Every packaged local executable/style referenced by an HTML page
            # must exist, rather than silently shipping broken web-only imports.
            class Assets(HTMLParser):
                def handle_starttag(self,tag,attrs):
                    attrs=dict(attrs)
                    if tag=="a" and attrs.get("href"):
                        target=urlsplit(attrs["href"])
                        if not target.scheme and not target.netloc and target.path:
                            local=target.path.removeprefix("./").lstrip("/") or "index.html"
                            self_outer.assertTrue((dest/local).is_file(),
                                                  str(page.name)+": missing local link "+local)
                    ref=attrs.get("src") if tag=="script" else attrs.get("href") if tag=="link" and attrs.get("rel")=="stylesheet" else None
                    if ref:
                        url=urlsplit(ref)
                        if not url.scheme and not url.netloc:
                            self_outer.assertTrue((dest/url.path).is_file(),str(page.name)+": "+url.path)
            self_outer=self
            for page in dest.glob("*.html"):
                parser=Assets();parser.feed(page.read_text())
            self.assertEqual((dest/"native-locale.js").read_bytes(), (MOBILE/"native/web/native-locale.js").read_bytes())
            for name in ("member-login.js","native-login.js","native-runtime.js","native-billing.js","native-messages.js","native-plans.js","native-membership.js","native-privacy.js","native-public-data.js","native-shell.js","native-shell-copy.js","native-session.js","native-member-state.js","native-locale.js"):
                checked=subprocess.run(["node","--check",str(dest/name)],capture_output=True,text=True)
                self.assertEqual(checked.returncode,0,checked.stderr)
            with self.assertRaises(FileExistsError):
                module.prepare(dest)

    def test_compact_ui_is_packaging_only_and_does_not_enter_password_recovery(self):
        original = {name: (ROOT/name).read_bytes() for name in
                    ("index.html", "member-login.html", "premium-library.html")}
        class Page(HTMLParser):
            def __init__(self):
                super().__init__(); self.body = {}; self.scripts = []
            def handle_starttag(self, tag, attrs):
                attrs = dict(attrs)
                if tag == "body": self.body = attrs
                if tag == "script" and attrs.get("src"): self.scripts.append(urlsplit(attrs["src"]).path)
        with tempfile.TemporaryDirectory(prefix="viralquiz-native-shell-") as tmp:
            android, shared = Path(tmp)/"android", Path(tmp)/"shared"
            module.prepare(android)
            module.prepare(shared, native_shell=False)
            for name in module.PAGES:
                a, b = Page(), Page()
                a.feed((android/name).read_text()); b.feed((shared/name).read_text())
                for parsed in (a, b):
                    self.assertEqual(parsed.scripts[:2], ["native-locale.js", "i18n-new-locales.js"],
                                     name+": the system snapshot and supported locales must precede locale resolution")
                    self.assertEqual(parsed.scripts.count("native-locale.js"), 1, name)
                    self.assertEqual(parsed.scripts.count("i18n-new-locales.js"), 1, name)
                    self.assertLess(parsed.scripts.index("native-locale.js"), parsed.scripts.index("i18n.js"), name)
                if name == "password-reset.html":
                    self.assertNotIn("native-shell.js", a.scripts)
                    self.assertNotIn("native-session.js", a.scripts)
                    self.assertNotIn("native-member-state.js", a.scripts)
                    self.assertNotIn("native-shell", a.body.get("class", "").split())
                else:
                    self.assertEqual(a.scripts[2], "native-session.js", name+": only the read-only locale bootstrap may precede restoration")
                    self.assertEqual(a.scripts.count("native-session.js"), 1, name)
                    self.assertLess(a.scripts.index("native-session.js"), a.scripts.index("i18n.js"), name)
                    self.assertIn("native-shell", a.body.get("class", "").split(), name)
                    self.assertEqual(a.scripts.count("native-shell.js"), 1, name)
                    self.assertEqual(a.scripts.count("native-shell-copy.js"), 1, name)
                    self.assertEqual(a.scripts.count("native-member-state.js"), 1, name)
                    self.assertLess(a.scripts.index("native-session.js"), a.scripts.index("native-member-state.js"), name)
                    self.assertLess(a.scripts.index("native-runtime.js"), a.scripts.index("native-member-state.js"), name)
                    self.assertLess(a.scripts.index("native-member-state.js"), a.scripts.index("native-shell.js"), name)
                    if "native-login.js" in a.scripts:
                        self.assertLess(a.scripts.index("native-member-state.js"), a.scripts.index("native-login.js"), name)
                self.assertNotIn("native-shell.js", b.scripts, name)
                self.assertNotIn("native-member-state.js", b.scripts, name)
                self.assertNotIn("native-shell", b.body.get("class", "").split(), name)
            self.assertFalse((shared/"native-shell.js").exists())
            self.assertFalse((shared/"native-shell-copy.js").exists())
            self.assertFalse((shared/"native-member-state.js").exists())
        for name, contents in original.items():
            self.assertEqual((ROOT/name).read_bytes(), contents,
                             "Native preparation changed the public website: "+name)


if __name__=="__main__":
    unittest.main()
