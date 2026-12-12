"""Offline iOS packaging/routing checks; not simulator or login evidence."""
from pathlib import Path
import json
import plistlib
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "mobile"))
import prepare_ios
import install_ios_preview
from tests.test_mobile_storekit_plugin import TEMPLATE


class IOSPreviewTests(unittest.TestCase):
    def test_public_assets_and_strict_custom_scheme_routes(self):
        with tempfile.TemporaryDirectory() as tmp:
            destination = Path(tmp) / "www"
            status = prepare_ios.prepare(destination)
            self.assertEqual(status["status"], "IOS_SIMULATOR_PREVIEW_GATED")
            self.assertFalse(status["paid_access_enabled"])
            self.assertFalse(status["store_submission_ready"])
            self.assertFalse((destination / "native-billing.js").exists())
            for name in prepare_ios.prepare_app.EXCLUDE:
                self.assertFalse((destination / name).exists(), name)
            for name in ("native-runtime.js", "native-messages.js", "native-privacy.js", "native-plans.js"):
                content = (destination / name).read_text()
                self.assertNotIn("google-play-billing", content)
                self.assertNotIn("play.google.com", content)
                self.assertNotIn("Google Play", content)
                subprocess.run(["node", "--check", str(destination / name)], check=True, capture_output=True)
            for page in destination.glob("*.html"):
                self.assertNotIn('src="native-billing.js"', page.read_text())
                self.assertNotIn("play.google.com", page.read_text())
                if page.name != "password-reset.html":
                    self.assertIn('native-shell', page.read_text(), page.name)
                    self.assertIn('src="native-shell.js"', page.read_text(), page.name)
                    self.assertIn('src="native-shell-copy.js"', page.read_text(), page.name)
            for name in ("native-shell.js", "native-shell-copy.js", "native-app.css"):
                self.assertEqual((destination / name).read_bytes(), (ROOT / "mobile/native/web" / name).read_bytes(), name)
                if name.endswith('.js'):
                    subprocess.run(["node", "--check", str(destination / name)], check=True, capture_output=True)
            self.assertEqual((destination / 'ai-cover.png').read_bytes(), (ROOT / 'ai-cover.png').read_bytes())
            self.assertEqual((destination / 'covers.js').read_bytes(), (ROOT / 'covers.js').read_bytes())
            for name in ("training.js", "training-api.js", "training-content.js", "training-copy.js", "training.css", "questions.js"):
                self.assertEqual((destination / name).read_bytes(), (ROOT / name).read_bytes(), name)
            probe = r'''
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const dir=process.argv[1],box={URL,URLSearchParams,Intl,location:{href:'capacitor://localhost/index.html?lang=ja',origin:'capacitor://localhost'},
 localStorage:{getItem:()=>null,setItem(){}},sessionStorage:{getItem:()=>null},addEventListener(){},setInterval(){},fetch(){throw Error('No network in offline route tests')}};
box.window=box;vm.createContext(box);
for(const name of ['i18n.js','native-messages.js','native-privacy.js','native-runtime.js'])vm.runInContext(fs.readFileSync(dir+'/'+name,'utf8'),box);
assert.equal(box.VQLocale.withLocale('plans.html'),'capacitor://localhost/plans.html?lang=ja');
assert.equal(box.VQLocale.withLocale('https://external.invalid/info'),'https://external.invalid/info');
assert.equal(box.VQNative.routeLink('plans.html'),'capacitor://localhost/plans.html?lang=ja');
assert.equal(box.VQNative.routeLink('https://playviralquiz.com/plans.html'),'capacitor://localhost/plans.html?lang=ja');
for(const url of ['capacitor://evil.invalid/plans.html','capacitor://localhost:8443/plans.html','capacitor://user@localhost/plans.html',
 'https://playviralquiz.com:8443/plans.html','https://checkout.stripe.com/test','https://checkout.stripe.com./test','https://billing.stripe.com/test','javascript:alert(1)'])assert.equal(box.VQNative.routeLink(url),null);
assert.equal(box.VQNative.controller,null);
assert.equal(box.VQNative.session(),null);
for(const code of ['en','zh-CN','es','pt-BR','ja','de','fr']){
 assert.equal(Object.keys(box.VQNativeMessages[code]).length,Object.keys(box.VQNativeMessages.en).length);
 for(const value of Object.values(box.VQNativeMessages[code]))assert.ok(typeof value==='string'&&value.trim());
}
assert.equal(box.VQLocale.message('pages.privacy_026'),box.VQNativeMessages.ja.billingTitle);
assert.equal(box.VQLocale.message('pages.privacy_027'),box.VQNativeMessages.ja.billingTerms);
box.document={addEventListener(){}};
vm.runInContext(fs.readFileSync(dir+'/player-client.js','utf8'),box);
assert.equal(box.VQPlayer.continuation('premium-curriculum.html?track=logic&lang=ja'),'premium-curriculum.html?track=logic&lang=ja');
vm.runInContext(fs.readFileSync(dir+'/training-content.js','utf8'),box);
assert.equal(box.VQTrainingContent.units.length,18);
assert.equal(box.VQTrainingContent.lessons.length,19);
for(const unit of box.VQTrainingContent.units){
 const route=new URL(box.VQNative.routeLink('premium-curriculum.html?track='+unit.trackId+'&unit='+unit.id));
 assert.equal(route.protocol,'capacitor:');assert.equal(route.hostname,'localhost');
 assert.equal(route.pathname,'/premium-curriculum.html');
 assert.equal(route.searchParams.get('track'),unit.trackId);
 assert.equal(route.searchParams.get('unit'),unit.id);assert.equal(route.searchParams.get('lang'),'ja');
 const next=new URL(box.VQPlayer.continuation('premium-curriculum.html?unit='+unit.id+'&lang=ja'),'capacitor://localhost/');
 assert.equal(next.searchParams.get('track'),unit.trackId);assert.equal(next.searchParams.get('unit'),unit.id);
 assert.equal(next.searchParams.get('lang'),'ja');
}
for(const value of ['https://localhost/index.html','capacitor://other/index.html','capacitor://localhost:8443/index.html','capacitor://user@localhost/index.html'])assert.equal(box.VQPlayer.continuation(value),null);
'''
            result = subprocess.run(["node", "-e", probe, str(destination)], capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            with self.assertRaises(FileExistsError):
                prepare_ios.prepare(destination)

    def test_generated_swiftui_install_is_idempotent_and_purchase_disabled(self):
        with tempfile.TemporaryDirectory() as tmp:
            ios = Path(tmp)
            app = ios / "App/App"
            app.mkdir(parents=True)
            view = app / "CapacitorView.swift"
            view.write_text(TEMPLATE)
            (app / "Info.plist").write_bytes(plistlib.dumps({"CFBundleIdentifier": "com.playviralquiz.mobile"}))
            (app / "capacitor.config.json").write_text(json.dumps({"server": {"cleartext": False}}))
            result = install_ios_preview.apply(ios)
            self.assertFalse(result["purchases_enabled"])
            self.assertFalse(result["signing_configured"])
            before = view.read_text()
            install_ios_preview.apply(ios)
            self.assertEqual(view.read_text(), before)
            self.assertIn("#if DEBUG && targetEnvironment(simulator)", before)
            self.assertIn('"VQ_SIMULATOR_SMOKE"', before)
            self.assertNotIn(".purchase(", before)
            view.write_text(before.replace('"purchasesEnabled": false', '"purchasesEnabled": true'))
            with self.assertRaises(ValueError):
                install_ios_preview.apply(ios)

    def test_remote_server_and_navigation_allowlists_fail_before_mutation(self):
        for server in ({"url": "https://example.invalid"}, {"url": ""}, {"allowNavigation": ["*"]}):
            with self.subTest(server=server), tempfile.TemporaryDirectory() as tmp:
                ios = Path(tmp)
                app = ios / "App/App"
                app.mkdir(parents=True)
                view = app / "CapacitorView.swift"
                view.write_text(TEMPLATE)
                (app / "capacitor.config.json").write_text(json.dumps({"server": server}))
                with self.assertRaises(ValueError):
                    install_ios_preview.apply(ios)
                self.assertEqual(view.read_text(), TEMPLATE)


if __name__ == "__main__":
    unittest.main()
