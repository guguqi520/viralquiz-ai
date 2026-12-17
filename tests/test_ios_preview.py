"""Offline iOS packaging/routing checks; not simulator or login evidence."""
from pathlib import Path
from urllib.parse import urlsplit
import json
import plistlib
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "mobile"))
from tests import ios_name_fixtures
import prepare_ios
import install_ios_preview
import run_ios_simulator_preview as preview
from tests.test_mobile_storekit_plugin import TEMPLATE, APP_TEMPLATE
from tests.test_ios_store_screenshots import progress as progress_fixture

DOCUMENT_KEY = "__vq_ios_smoke_document_unit_test"
DOCUMENT_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
DOCUMENT_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
DOCUMENT_C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc"


def document_probe(source, candidate=None, known=()):
    function = re.search(r'private static let documentIdentityFunction = """\n(.*?)\n    """', source, re.S).group(1)
    return f"({function})({json.dumps(DOCUMENT_KEY)},{json.dumps(candidate)},{json.dumps(list(known))})"


class IOSPreviewTests(unittest.TestCase):
    def test_actual_swift_app_store_lookup_rules_offline(self):
        compiler = shutil.which("swiftc")
        if compiler is None:
            self.skipTest("Swift compiler unavailable; actual provider-rule execution runs in existing macOS iOS CI")
        # Compile the production Foundation rules unchanged. Capacitor/UIKit-only
        # integration is compiled separately by the existing iOS simulator build.
        harness = r'''
import Foundation
var checks = 0
@MainActor func check(_ value: Bool, _ name: String) {
    checks += 1
    if !value { fatalError(name) }
}
@MainActor func rejects(_ name: String, _ body: () throws -> Void) {
    do { try body(); fatalError("Unexpected acceptance: " + name) }
    catch { checks += 1 }
}
let bundle = "invalid.example.update-fixture"
let trackID: UInt64 = 123456789
let base: [String: Any] = ["wrapperType":"software", "kind":"software", "bundleId":bundle,
    "trackId":trackID, "version":"1.10.0", "minimumOsVersion":"16.0",
    "trackViewUrl":"https://apps.apple.com/us/app/example/id123456789?uo=4"]
@MainActor func row(_ changes: [String: Any] = [:]) -> [String: Any] {
    var value = base
    for (key, replacement) in changes { value[key] = replacement }
    return value
}
@MainActor func response(_ rows: [[String: Any]], count: Int? = nil) -> Data {
    try! JSONSerialization.data(withJSONObject: ["resultCount":count ?? rows.count, "results":rows])
}
@MainActor func parse(_ rows: [[String: Any]], lookupID: UInt64? = nil) throws -> VQAppleUpdateLookup.Record? {
    try VQAppleUpdateLookup.record(data: response(rows), bundleID: bundle, country: "us", expectedTrackID: lookupID)
}
check(VQAppleUpdateLookup.country("USA") == "us", "Real storefront USA")
check(VQAppleUpdateLookup.country("AUS") == "au", "Real storefront AUS")
check(VQAppleUpdateLookup.country("TWN") == "tw", "Real storefront TWN")
check(VQAppleUpdateLookup.country("IDN") == "id", "Real storefront IDN")
check(VQAppleUpdateLookup.country("KOR") == "kr", "Real storefront KOR")
check(VQAppleUpdateLookup.country("ZAF") == "za", "Country is independent of UI locales")
for unknown in [nil, "", "US", "zh-CN", "ZZZ"] as [String?] {
    check(VQAppleUpdateLookup.country(unknown) == nil, "Unknown storefront must not guess a country")
}
let discovery = try VQAppleUpdateLookup.requestURL(country: "us", trackID: nil)
let query = Dictionary(uniqueKeysWithValues: URLComponents(url: discovery, resolvingAgainstBaseURL: false)!.queryItems!.map { ($0.name, $0.value!) })
check(discovery.host == "itunes.apple.com" && discovery.path == "/search", "Official discovery endpoint")
check(query == ["term":"ViralQuiz", "limit":"50", "entity":"software", "country":"us"], "Only documented fixed discovery parameters")
let lookup = try VQAppleUpdateLookup.requestURL(country: "us", trackID: trackID)
check(lookup.path == "/lookup" && lookup.query!.contains("id=123456789"), "Discovered ID uses official lookup")
rejects("invalid country") { _ = try VQAppleUpdateLookup.requestURL(country: "us&term=other", trackID: nil) }
rejects("zero ID") { _ = try VQAppleUpdateLookup.requestURL(country: "us", trackID: 0) }
let found = try parse([row(["bundleId":"invalid.example.other"]), base])!
check(found.trackID == trackID && found.latestVersion == "1.10.0", "Bind the only matching application")
check(found.storeURL.absoluteString == "https://apps.apple.com/us/app/id123456789", "Rebuild official URL without query parameters")
check(try parse([]) == nil, "No published record is unavailable")
check(try parse([row(["bundleId":"invalid.example.other"])]) == nil, "Unrelated search result is not an update")
rejects("wrong app in ID lookup") { _ = try parse([row(["bundleId":"invalid.example.other"])], lookupID: trackID) }
rejects("duplicate matching app") { _ = try parse([base, base]) }
rejects("wrong cached ID") { _ = try parse([base], lookupID: trackID + 1) }
rejects("mismatched count") { _ = try VQAppleUpdateLookup.record(data: response([base], count: 0), bundleID: bundle, country: "us") }
let invalidMetadata: [[String: Any]] = [["trackId":0], ["trackId":-1], ["trackId":true], ["trackId":"123456789"],
                              ["trackId":123.5], ["trackId":UInt64(9_007_199_254_740_992)], ["kind":"mac-software"],
                              ["wrapperType":"track"], ["version":"1.2-beta"], ["minimumOsVersion":"later"]]
for change in invalidMetadata {
    rejects("invalid application metadata \(change)") { _ = try parse([row(change)]) }
}
for value in ["http://apps.apple.com/us/app/id123456789", "https://apps.apple.com.evil.invalid/us/app/id123456789",
              "https://evil.invalid/us/app/id123456789", "https://user@apps.apple.com/us/app/id123456789",
              "https://apps.apple.com:443/us/app/id123456789", "https://apps.apple.com/us/app/id123456789#outside",
              "https://apps.apple.com/gb/app/id123456789", "https://apps.apple.com/us/app/id987654321",
              "https://apps.apple.com/us/developer/id123456789", "https://apps.apple.com/us/app/a%2Fb/id123456789",
              "https://apps.apple.com/us/app//id123456789", "itms-apps://apps.apple.com/us/app/id123456789"] {
    rejects("untrusted store URL " + value) { _ = try parse([row(["trackViewUrl":value])]) }
}
for (left,right,expected) in [("1.10","1.9",1), ("1.0","1.0.0",0), ("2.0.0","10.0",-1), ("1.0.1","1.0.0",1)] {
    check(try VQAppleUpdateLookup.compare(left,right) == expected, "Numeric version comparison")
}
for invalid in ["", "1..0", "01.0", "1.0-beta", "1.2.3.4.5", "1000000", "１.0", "1.0\n"] {
    rejects("malformed version " + invalid) { _ = try VQAppleUpdateLookup.version(invalid) }
}
check(VQAppleUpdateLookup.integer("10020") == 10020, "Native build is a safe integer")
check(VQAppleUpdateLookup.integer("9007199254740992") == nil, "Unsafe JS integer rejected")
check(VQAppleUpdateLookup.integer("1.0.0") == nil, "Unrepresentable build is not silently changed")
check(try VQAppleUpdateLookup.availability(found, currentVersion:"1.9", operatingSystemVersion:"17.0") == "available", "Real newer version")
check(try VQAppleUpdateLookup.availability(found, currentVersion:"1.10.0", operatingSystemVersion:"17.0") == "up_to_date", "Confirmed same version")
check(try VQAppleUpdateLookup.availability(found, currentVersion:"2.0", operatingSystemVersion:"17.0") == "up_to_date", "No downgrade from a newer installed build")
check(try VQAppleUpdateLookup.availability(found, currentVersion:"1.0", operatingSystemVersion:"15.0") == "unavailable", "Unsupported OS cannot be promised an update")
check(try VQAppleUpdateLookup.availability(nil, currentVersion:"1.0", operatingSystemVersion:"17.0") == "unavailable", "No record never means latest")
rejects("oversized response") { _ = try VQAppleUpdateLookup.record(data: Data(repeating:32,count:VQAppleUpdateLookup.maximumBytes+1), bundleID:bundle,country:"us") }
rejects("invalid JSON") { _ = try VQAppleUpdateLookup.record(data: Data("{}".utf8),bundleID:bundle,country:"us") }
print("PASS \(checks) production Swift Apple catalogue checks (offline)")
'''
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            main = directory / "main.swift"
            main.write_text(harness)
            binary = directory / "apple-update-rules"
            compiled = subprocess.run([compiler, "-swift-version", "6", str(ROOT / "mobile/native/ios/ViralQuizUpdatesPlugin.swift"), str(main), "-o", str(binary)],
                                      capture_output=True, text=True, timeout=60)
            self.assertEqual(compiled.returncode, 0, compiled.stdout + compiled.stderr)
            result = subprocess.run([str(binary)], capture_output=True, text=True, timeout=10)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.assertRegex(result.stdout, r"PASS \d+ production Swift Apple catalogue checks \(offline\)")

    def test_public_assets_and_strict_custom_scheme_routes(self):
        with tempfile.TemporaryDirectory() as tmp:
            destination = Path(tmp) / "www"
            status = prepare_ios.prepare(destination)
            self.assertEqual(status["status"], "IOS_SIMULATOR_PREVIEW_GATED")
            self.assertFalse(status["paid_access_enabled"])
            self.assertFalse(status["store_submission_ready"])
            self.assertEqual(status["native_updates"], "apple_public_catalogue_store_only")
            self.assertFalse(status["app_store_update_acceptance"])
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
                page_text = page.read_text()
                scripts = [urlsplit(src).path for src in re.findall(r'<script\b[^>]*\bsrc=["\']([^"\']+)["\']', page_text)]
                self.assertEqual(scripts[:2], ["native-locale.js", "i18n-new-locales.js"], page.name)
                self.assertEqual(scripts.count("native-locale.js"), 1, page.name)
                self.assertEqual(scripts.count("i18n-new-locales.js"), 1, page.name)
                self.assertLess(scripts.index("native-locale.js"), scripts.index("i18n.js"), page.name)
                self.assertNotIn('src="native-billing.js"', page_text)
                self.assertNotIn("play.google.com", page_text)
                if page.name == "index.html":
                    self.assertEqual(page_text.count('href="ios-home.css"'), 1)
                    self.assertIn('<link rel="stylesheet" href="native-app.css"><link rel="stylesheet" href="ios-home.css">', page_text)
                    self.assertLess(page_text.index('href="game-theme.css'), page_text.index('href="ios-home.css"'))
                else:
                    self.assertNotIn('href="ios-home.css"', page_text)
                if page.name in {"index.html", "premium-curriculum.html"}:
                    self.assertEqual(page_text.count('href="ios-discovery.css"'), 1)
                    self.assertEqual(page_text.count('src="ios-discovery-copy.js"'), 1)
                    self.assertEqual(page_text.count('src="ios-discovery.js"'), 1)
                    self.assertLess(page_text.index('href="native-app.css"'), page_text.index('href="ios-discovery.css"'))
                    self.assertIn('<script defer src="native-shell.js"></script>'
                                  '<script defer src="ios-discovery-copy.js"></script>'
                                  '<script defer src="ios-discovery.js"></script>', page_text)
                else:
                    self.assertNotIn('ios-discovery', page_text)
                if page.name != "password-reset.html":
                    self.assertIn('native-shell', page.read_text(), page.name)
                    self.assertIn('src="native-shell.js"', page.read_text(), page.name)
                    self.assertIn('src="native-shell-copy.js"', page.read_text(), page.name)
                    self.assertEqual(page_text.count('src="native-member-state.js"'), 1, page.name)
                    self.assertLess(page_text.index('src="native-runtime.js"'), page_text.index('src="native-member-state.js"'), page.name)
                    self.assertLess(page_text.index('src="native-member-state.js"'), page_text.index('src="native-shell.js"'), page.name)
                    if 'src="native-login.js"' in page_text:
                        self.assertLess(page_text.index('src="native-member-state.js"'), page_text.index('src="native-login.js"'), page.name)
                else:
                    self.assertNotIn('native-member-state.js', page_text)
            for name in ("native-shell.js", "native-shell-copy.js", "native-app.css", "native-session.js", "native-member-state.js", "native-locale.js"):
                self.assertEqual((destination / name).read_bytes(), (ROOT / "mobile/native/web" / name).read_bytes(), name)
                if name.endswith('.js'):
                    subprocess.run(["node", "--check", str(destination / name)], check=True, capture_output=True)
            self.assertEqual((destination / "ios-home.css").read_bytes(), (ROOT / "mobile/native/ios/preview-home.css").read_bytes())
            for name in ("discovery.js", "discovery-copy.js", "discovery.css"):
                self.assertEqual((destination / ("ios-" + name)).read_bytes(), (ROOT / "mobile/native/ios" / name).read_bytes())
                if name.endswith('.js'):
                    subprocess.run(["node", "--check", str(destination / ("ios-" + name))], check=True, capture_output=True)
            self.assertEqual((destination / 'ai-cover.png').read_bytes(), (ROOT / 'ai-cover.png').read_bytes())
            self.assertEqual((destination / 'covers.js').read_bytes(), (ROOT / 'covers.js').read_bytes())
            self.assertEqual((destination / 'i18n.js').read_bytes(), (ROOT / 'i18n.js').read_bytes(),
                             "iOS packaging must retain the shared preference and local-origin policy")
            # iOS is derived from the shared native bundle. Training code now
            # includes the reviewed conditional age hooks; content stays identical.
            for name, adapter in (("training.js", prepare_ios.prepare_app.adapt_age_signals.training_ui),
                                  ("training-api.js", prepare_ios.prepare_app.adapt_age_signals.training_api)):
                self.assertEqual((destination / name).read_text(), adapter((ROOT / name).read_text()), name)
            for name in ("training-content.js", "training-copy.js", "training.css", "questions.js"):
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
for(const code of ['en','zh-CN','es','pt-BR','ja','de','fr']){
 box.VQLocale.set(code,{reload:false});
 const method=new URL(box.VQNative.link('premium-curriculum.html?track=logic&unit=logic-ordering'));
 assert.equal(method.protocol,'capacitor:');assert.equal(method.hostname,'localhost');
 assert.equal(method.pathname,'/premium-curriculum.html');assert.equal(method.searchParams.get('track'),'logic');
 assert.equal(method.searchParams.get('unit'),'logic-ordering');assert.equal(method.searchParams.get('lang'),code);
 const paths=new URL(box.VQNative.link('premium-curriculum.html#paths'));
 assert.equal(paths.pathname,'/premium-curriculum.html');assert.equal(paths.hash,'#paths');assert.equal(paths.searchParams.get('lang'),code);
}
box.VQLocale.set('ja',{reload:false});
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

    def test_ios_privacy_uses_tab_session_copy_in_all_locales(self):
        with tempfile.TemporaryDirectory() as tmp:
            destination = Path(tmp) / "www"
            prepare_ios.prepare(destination)
            probe = r'''
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const dir=process.argv[1],html=fs.readFileSync(dir+'/privacy.html','utf8');
const selected=new Set(['i18n-new-locales.js','i18n.js','i18n-pages.js','native-messages.js','native-privacy.js']);
const scripts=[...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/g)]
 .map(match=>match[1].split('?')[0]).filter(name=>selected.has(name));
assert.deepEqual(scripts,['i18n-new-locales.js','i18n.js','i18n-pages.js','native-messages.js','native-privacy.js']);
const box={URL,URLSearchParams,Intl,location:{href:'capacitor://localhost/privacy.html?lang=en',origin:'capacitor://localhost'},
 localStorage:{getItem:()=>null,setItem(){}},addEventListener(){}};
box.window=box;vm.createContext(box);
const locales=['en','zh-CN','es','pt-BR','ja','de','fr',...require(dir+'/i18n-new-locales.js').ready],keys=['privacy_020','privacy_020_text'],expected={};
for(const name of scripts){
 if(name==='native-privacy.js')for(const locale of locales){
  box.VQLocale.set(locale,{reload:false});expected[locale]={};
  for(const key of keys)expected[locale][key]=box.VQLocale.message('pages.'+key);
 }
 vm.runInContext(fs.readFileSync(dir+'/'+name,'utf8'),box);
}
const actual={};
for(const locale of locales){
 box.VQLocale.set(locale,{reload:false});actual[locale]={};
 for(const key of keys){
  const text=box.VQLocale.message('pages.'+key);
  assert.ok(text.length>100,locale+' '+key+' must resolve to real copy');
  assert.equal(text,expected[locale][key],locale+' '+key+' must retain the tab-scoped session disclosure');
  actual[locale][key]=text;
 }
 assert.match(actual[locale].privacy_020,/<a href="https:\/\/supabase\.com\/privacy">/);
 assert.doesNotMatch(actual[locale].privacy_020_text,/<[^>]+>/);
}
assert.match(actual.en.privacy_020,/browser tab session storage/);
assert.doesNotMatch(actual.en.privacy_020,/Android|encrypted|five minutes|5 minutes/i);
process.stdout.write(JSON.stringify(actual));
'''
            result = subprocess.run(["node", "-e", probe, str(destination)], capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            actual = json.loads(result.stdout)
            self.assertEqual(set(actual), set(prepare_ios.LOCALES))
            self.assertIn("browser tab session storage", actual["en"]["privacy_020_text"])

    def test_generated_swiftui_install_is_idempotent_and_purchase_disabled(self):
        with tempfile.TemporaryDirectory() as tmp:
            ios = Path(tmp)
            app = ios / "App/App"
            app.mkdir(parents=True)
            ios_name_fixtures.project(ios)
            view = app / "CapacitorView.swift"
            view.write_text(TEMPLATE)
            (app / "App.swift").write_text(APP_TEMPLATE)
            (app / "Info.plist").write_bytes(plistlib.dumps({"CFBundleIdentifier": "com.playviralquiz.mobile"}))
            (app / "capacitor.config.json").write_text(json.dumps({"server": {"cleartext": False}}))
            result = install_ios_preview.apply(ios)
            info = plistlib.loads((app / "Info.plist").read_bytes())
            self.assertEqual(install_ios_preview.ios_app_names.verify(app, info), ios_name_fixtures.names())
            self.assertFalse(result["purchases_enabled"])
            self.assertFalse(result["signing_configured"])
            icon_set = app / "Assets.xcassets/AppIcon.appiconset"
            icon = icon_set / "AppIcon-1024.png"
            expected_icon = install_ios_preview.brand_assets.reviewed_icon()
            self.assertEqual(install_ios_preview.brand_assets.opaque_icon(icon), expected_icon)
            self.assertEqual(result["app_icon_sha256"], expected_icon["sha256"])
            self.assertEqual(json.loads((icon_set / "Contents.json").read_text())["images"], [
                {"filename": icon.name, "idiom": "universal", "platform": "ios", "size": "1024x1024"},
            ])
            before = view.read_text()
            self.assertEqual(before.count("bridge?.registerPluginInstance(ViralQuizUpdatesPlugin())"), 1)
            self.assertEqual(before.count("enum VQAppleUpdateLookup"), 1)
            wrapper = (app / "App.swift").read_text()
            install_ios_preview.apply(ios)
            self.assertEqual(view.read_text(), before)
            self.assertEqual((app / "App.swift").read_text(), wrapper)
            self.assertEqual(install_ios_preview.brand_assets.opaque_icon(icon), expected_icon)
            self.assertIn("#if DEBUG && targetEnvironment(simulator)", before)
            self.assertIn('"VQ_SIMULATOR_SMOKE"', before)
            self.assertNotIn(".purchase(", before)
            view.write_text(before.replace('"purchasesEnabled": false', '"purchasesEnabled": true'))
            with self.assertRaises(ValueError):
                install_ios_preview.apply(ios)

    def test_existing_preview_cannot_skip_wrapper_validation(self):
        with tempfile.TemporaryDirectory() as tmp:
            ios = Path(tmp)
            app = ios / "App/App"
            app.mkdir(parents=True)
            ios_name_fixtures.project(ios)
            (app / "CapacitorView.swift").write_text(TEMPLATE)
            (app / "App.swift").write_text(APP_TEMPLATE)
            (app / "Info.plist").write_bytes(plistlib.dumps({}))
            (app / "capacitor.config.json").write_text(json.dumps({"server": {"cleartext": False}}))
            install_ios_preview.apply(ios)
            before = (app / "CapacitorView.swift").read_bytes()
            (app / "App.swift").write_text(APP_TEMPLATE)
            with self.assertRaisesRegex(ValueError, "safe-area wrapper"):
                install_ios_preview.apply(ios)
            self.assertEqual((app / "CapacitorView.swift").read_bytes(), before)
            self.assertEqual((app / "App.swift").read_text(), APP_TEMPLATE)

    def test_preview_path_hook_and_anchor_failures_happen_before_any_write(self):
        for kind in ("info_symlink", "config_symlink", "view_symlink", "icon_directory", "icon_symlink", "icon_contents",
                     "missing_hook", "anchor_comment"):
            with self.subTest(kind=kind), tempfile.TemporaryDirectory() as tmp:
                ios = Path(tmp) / "ios"
                app = ios / "App/App"
                app.mkdir(parents=True)
                ios_name_fixtures.project(ios)
                view, info, config = app / "CapacitorView.swift", app / "Info.plist", app / "capacitor.config.json"
                view.write_text(TEMPLATE)
                (app / "App.swift").write_text(APP_TEMPLATE)
                info.write_bytes(plistlib.dumps({}))
                config.write_text(json.dumps({"server": {"cleartext": False}}))
                external = None
                if kind.startswith("icon_"):
                    icon_set = app / "Assets.xcassets/AppIcon.appiconset"
                    outside = Path(tmp) / "outside-assets"
                    outside.mkdir()
                    external = outside / "sentinel"
                    external.write_text("unchanged")
                    if kind == "icon_directory":
                        (app / "Assets.xcassets").symlink_to(outside, target_is_directory=True)
                    else:
                        icon_set.mkdir(parents=True)
                        name = "AppIcon-1024.png" if kind == "icon_symlink" else "Contents.json"
                        (icon_set / name).symlink_to(external)
                elif kind.endswith("_symlink"):
                    target = {"info_symlink": info, "config_symlink": config, "view_symlink": view}[kind]
                    external = Path(tmp) / "outside-target"
                    external.write_bytes(target.read_bytes())
                    target.unlink()
                    target.symlink_to(external)
                elif kind == "missing_hook":
                    install_ios_preview.apply(ios)
                    view.write_text(view.read_text().replace(install_ios_preview.HOOK, install_ios_preview.ORIGINAL))
                else:
                    view.write_text(TEMPLATE + "\n// " + install_ios_preview.ORIGINAL + "\n")
                paths = [view, info, config, app / "App.swift"] + ([external] if external else [])
                before = {path: path.read_bytes() for path in paths}
                with self.assertRaises(ValueError):
                    install_ios_preview.apply(ios)
                self.assertEqual({path: path.read_bytes() for path in paths}, before)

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

    def test_simulator_web_geometry_is_read_only_and_scripts_remain_valid_for_all_locales(self):
        source = (ROOT / "mobile/native/ios/ViralQuizSimulatorSmoke.swift").read_text()
        geometry = re.search(r'private static let webLayoutScript = """\n(.*?)\n    """', source, re.S).group(1)
        inspect = re.search(r'let script = """\n(.*?)\n        """', source, re.S).group(1)
        scripts = []
        for locale in ("en", "zh-CN", "ja", "es", "fr", "de", "pt-BR"):
            for home, query in ((True, False), (True, True), (False, False)):
                scripts.append(inspect.replace(r'\(page)', "index.html" if home else "plans.html")
                    .replace(r'\(locale)', locale).replace(r'\(home ? "true" : "false")', str(home).lower())
                    .replace(r'\(requireLocaleQuery ? "true" : "false")', str(query).lower())
                    .replace(r'\(allowSystemBaseline ? "true" : "false")', "false")
                    .replace(r'\(expectedID)', "null")
                    .replace("__VQ_DOCUMENT_PROBE__", document_probe(source, DOCUMENT_A)))
        program = r'''
const assert=require('node:assert/strict'),vm=require('node:vm'),input=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
for(const script of input.scripts)new vm.Script(script);
const bounds={x:18,y:62,width:366,height:48},node={getBoundingClientRect:()=>bounds};
const box={window:{scrollY:0,innerHeight:874,visualViewport:{offsetTop:0,pageTop:0,width:402,height:874,scale:1},
 scrollTo(){throw Error('diagnostics must not scroll')}},
 document:{documentElement:{clientHeight:874},querySelector:()=>node},
 getComputedStyle:()=>Object.freeze({paddingTop:'62px'})};
const result=vm.runInNewContext(input.geometry,box);
assert.equal(result.units,'css_pixels');assert.equal(result.main_padding_top,'62px');
assert.equal(result.header_bounds.y,62);assert.equal(result.visual_viewport.height,874);
assert.equal(result.scroll_y,0);assert.ok(!('text' in result));
'''
        result = subprocess.run(["node", "-e", program], input=json.dumps({"geometry": geometry, "scripts": scripts}), text=True, capture_output=True)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_runtime_inspection_identifies_blockers_and_keeps_native_gate_closed(self):
        source = (ROOT / "mobile/native/ios/ViralQuizSimulatorSmoke.swift").read_text()
        script = re.search(r'let script = """\n(.*?)\n        """', source, re.S).group(1)
        scripts = {"mark_a": document_probe(source, DOCUMENT_A), "mark_b": document_probe(source, DOCUMENT_B)}
        for home in (False, True):
            scripts[str(home).lower()] = (script.replace(r'\(page)', "index.html" if home else "plans.html")
                .replace(r'\(locale)', "en").replace(r'\(home ? "true" : "false")', str(home).lower())
                .replace(r'\(requireLocaleQuery ? "true" : "false")', "true")
                .replace(r'\(allowSystemBaseline ? "true" : "false")', "false")
                .replace(r'\(expectedID)', json.dumps(DOCUMENT_A))
                .replace("__VQ_DOCUMENT_PROBE__", document_probe(source, known=(DOCUMENT_A, DOCUMENT_B))))
        scripts["ordinary_no_query"] = scripts["true"].replace("queryRequired=true", "queryRequired=false")
        scripts["baseline"] = scripts["ordinary_no_query"].replace("systemBaseline=false&&", "systemBaseline=true&&")
        self.assertEqual(source.count("allowSystemBaseline: true"), 1)
        self.assertIn('allowSystemBaseline: true, progress: progress, phase: "capture_initial_home_inspect"', source)
        program = r'''
const assert=require('node:assert/strict'),vm=require('node:vm');
const scripts=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
const closed={platform:'apple_storekit2',purchasesEnabled:false,clientEntitlementGranted:false};
function fixture(home=false){
 const box={URL,performance:{timeOrigin:2000},location:new URL('capacitor://localhost/'+(home?'index.html':'plans.html')+'?lang=en'),
  screen:{width:402,height:874},innerHeight:874,devicePixelRatio:3};box.window=box;
 const art={namespaceURI:'http://www.w3.org/2000/svg',localName:'svg',key:'daily',shapeCount:8,rendered:true,
  viewBox:{baseVal:{x:0,y:0,width:320,height:160}},bounds:{left:280,right:380,top:120,bottom:220,width:100,height:100},
  style:{display:'block',visibility:'visible',opacity:'1',overflowX:'visible',overflowY:'visible'},
  getAttribute(name){return name==='data-cover-key'?this.key:null;},querySelectorAll(){return Array(this.shapeCount).fill({});},
  getBoundingClientRect(){return this.bounds;},getClientRects(){return this.rendered?[this.bounds]:[];}};
 box.getComputedStyle=node=>node.style;
 const nodes={'#native-tabbar':{},'select[data-locale-selector]':{value:'en'},'.native-daily-top .hero-art svg.cover[data-cover-key="daily"]':art,
  '#hero-title':{textContent:'daily'},'.native-daily-note':{textContent:'note'},
  '.native-shell-header':{getBoundingClientRect:()=>({top:14})}};
 const tabs=['home','premium','account'].map((name,i)=>({href:'capacitor://localhost/'+['index.html','plans.html','member-login.html'][i]+'?lang=en',dataset:{nativeTab:name},getBoundingClientRect:()=>({bottom:771})}));
 const cards=Array.from({length:6},(_,i)=>{const x=(i%2)*190,y=Math.floor(i/2)*200;
  return{getBoundingClientRect:()=>({left:x,right:x+180,top:y,bottom:y+180}),
   querySelector:q=>({getBoundingClientRect:()=>q==='svg.cover'?{left:x,right:x+160,top:y,bottom:y+80,width:160,height:80}:{left:x,right:x+170,top:y+100,bottom:y+130}})};});
 box.document={readyState:'complete',documentElement:{lang:'en',dataset:{localeReady:'true'},scrollWidth:402,clientWidth:402},
  querySelector:q=>nodes[q]??null,querySelectorAll:q=>q==='#native-tabbar>a'?tabs:q==='.native-featured-games>.tile'?cards:[]};
 box.VQLocale={get:()=> 'en',message:key=>key==='nativeShell.daily'?'daily':'note'};
 box.VQNative={plugin:{readiness:()=>Promise.resolve(closed)},session:()=>null,routeLink:()=>null};
 vm.createContext(box);vm.runInContext(scripts.mark_a,box);
 return{box,nodes,art,tabs,read:()=>vm.runInContext(scripts[String(home)],box),baseline:()=>vm.runInContext(scripts.baseline,box),ordinaryNoQuery:()=>vm.runInContext(scripts.ordinary_no_query,box)};
}
(async()=>{
 let f=fixture();f.box.VQNative.plugin=null;
 let result=f.read();assert.equal(result.report,null);assert.equal(result.readiness_diagnostics.native_bridge_state,'plugin_missing');
 assert.equal(result.readiness_diagnostics.native_readiness_present,false);assert.equal(f.box.__vqIOSPreviewBridge,'plugin_missing');
 f.box.VQNative.plugin={};result=f.read();assert.equal(result.readiness_diagnostics.native_bridge_state,'readiness_missing');
 let resolve,calls=0;f.box.VQNative.plugin={readiness:()=>{calls++;return new Promise(r=>resolve=r)}};
 result=f.read();assert.equal(result.readiness_diagnostics.native_bridge_state,'pending');assert.equal(result.report,null);
 f.read();assert.equal(calls,1);resolve(closed);await new Promise(r=>setImmediate(r));
 result=f.read();assert.equal(result.report.passed,true);assert.equal(result.report.native_purchase_gate_closed,true);
 assert.equal(result.readiness_diagnostics.inspection_ready,true);
 const observedID=result.report.document_id;f.box.performance.timeOrigin+=20;result=f.read();
 assert.equal(result.report.passed,true);assert.equal(result.report.document_id,observedID);
 assert.equal(result.readiness_diagnostics.document_identity_matches,true);
 assert.equal(result.report.document_time_origin,2020);
 f=fixture();const previousDocument=f.box.document;f.box.document={...previousDocument};
 calls=0;f.box.VQNative.plugin.readiness=()=>{calls++;return Promise.resolve(closed)};
 result=f.read();assert.equal(result.report,null);assert.equal(calls,0);
 assert.ok(result.readiness_diagnostics.blocked_predicates.includes('document_identity_matches'));
 vm.runInContext(scripts.mark_b,f.box);result=f.read();assert.equal(result.report,null);assert.equal(calls,0);
 assert.ok(result.readiness_diagnostics.blocked_predicates.includes('document_identity_matches'));
 f.box.document=previousDocument;f.box.location=new URL('capacitor://localhost/plans.html');result=f.read();
 assert.equal(result.report,null);assert.ok(result.readiness_diagnostics.blocked_predicates.includes('locale_query_matches'));
 assert.equal(calls,0);
 for(const readiness of [()=>undefined,()=>{throw Error('unit-secret-stack')},()=>Promise.resolve({...closed,purchasesEnabled:true})]){
  f=fixture();f.box.VQNative.plugin.readiness=readiness;f.read();await new Promise(r=>setImmediate(r));result=f.read();
  assert.equal(result.report.passed,false);assert.equal(result.report.native_purchase_gate_closed,false);
  assert.equal(result.readiness_diagnostics.native_bridge_state,'invalid');assert.ok(!JSON.stringify(result).includes('unit-secret'));
 }
 f=fixture(true);f.read();await new Promise(r=>setImmediate(r));result=f.read();assert.equal(result.report.passed,true);
 assert.equal(result.report.illustrated_home_passed,true);assert.equal(result.readiness_diagnostics.art_complete,true);
 assert.equal(result.readiness_diagnostics.art_has_width,true);assert.equal('complete' in f.art,false);assert.equal('naturalWidth' in f.art,false);
 // A read-only capture baseline may display English through Follow system.
 // Explicit locale inspection must still require its concrete selector and URL.
 function systemHome(){
  const f=fixture(true);f.box.__vqIOSPreviewBridge='closed';f.box.location=new URL('capacitor://localhost/');
  f.nodes['select[data-locale-selector]'].value='system';f.box.VQLocale.getPreference=()=>({mode:'system',locale:null});
  for(const tab of f.tabs){const target=new URL(tab.href);target.searchParams.set('lang','system');tab.href=target.href;}return f;
 }
 f=systemHome();result=f.baseline();assert.equal(result.report.passed,true);assert.equal(result.report.home_localized,true);
 assert.equal(result.report.expected_route_locale,'system');assert.equal(result.report.local_routes_valid,true);
 assert.equal(result.readiness_diagnostics.selector_locale_matches,true);
 result=f.ordinaryNoQuery();assert.equal(result.report,null);
 assert.ok(result.readiness_diagnostics.blocked_predicates.includes('selector_locale_matches'));
 result=f.read();assert.equal(result.report,null);
 assert.ok(result.readiness_diagnostics.blocked_predicates.includes('selector_locale_matches'));
 f.box.location=new URL('capacitor://localhost/?lang=en');result=f.read();assert.equal(result.report,null);
 assert.ok(result.readiness_diagnostics.blocked_predicates.includes('selector_locale_matches'));
 for(const incorrect of ['en','fr',null]){
  f=systemHome();const target=new URL(f.tabs[0].href);
  if(incorrect===null)target.searchParams.delete('lang');else target.searchParams.set('lang',incorrect);
  f.tabs[0].href=target.href;result=f.baseline();assert.equal(result.report.passed,false);
  assert.equal(result.report.local_routes_valid,false);assert.equal(result.report.expected_route_locale,'system');
 }
 f=fixture(true);f.box.__vqIOSPreviewBridge='closed';result=f.read();
 assert.equal(result.report.expected_route_locale,'en');assert.equal(result.report.passed,true);
 f.tabs[0].href='capacitor://localhost/index.html?lang=system';result=f.read();
 assert.equal(result.report.local_routes_valid,false);assert.equal(result.report.passed,false);
 for(const [change,blocker] of [
  [f=>f.box.VQLocale.getPreference=()=>({mode:'manual',locale:'en'}),'selector_locale_matches'],
  [f=>delete f.box.VQLocale.getPreference,'selector_locale_matches'],
  [f=>f.nodes['select[data-locale-selector]'].value='fr','selector_locale_matches'],
  [f=>f.box.VQLocale.get=()=> 'fr','locale_matches'],
  [f=>f.box.document.documentElement.lang='fr','document_locale_matches'],
  [f=>f.nodes['#hero-title'].textContent='wrong','hero_title_matches'],
  [f=>f.nodes['.native-daily-note'].textContent='wrong','daily_note_matches']
 ]){
  f=systemHome();change(f);result=f.baseline();assert.equal(result.report,null);
  assert.ok(result.readiness_diagnostics.blocked_predicates.includes(blocker),blocker);
 }
 const artSelector='.native-daily-top .hero-art svg.cover[data-cover-key="daily"]';
 for(const [label,change,blocker] of [
  ['missing SVG',f=>delete f.nodes[artSelector],'art_complete'],
  ['wrong SVG namespace',f=>f.art.namespaceURI='http://www.w3.org/1999/xhtml','art_complete'],
  ['wrong illustration key',f=>f.art.key='logic','art_complete'],
  ['wrong viewBox',f=>f.art.viewBox.baseVal.width=160,'art_complete'],
  ['empty illustration',f=>f.art.shapeCount=0,'art_complete'],
  ['no rendered rectangles',f=>f.art.rendered=false,'art_has_width'],
  ['display none',f=>f.art.style.display='none','art_has_width'],
  ['visibility hidden',f=>f.art.style.visibility='hidden','art_has_width'],
  ['transparent SVG',f=>f.art.style.opacity='0','art_has_width'],
  ['narrow artwork',f=>{f.art.bounds.width=87;f.art.bounds.right=f.art.bounds.left+87;},'art_has_width'],
  ['short artwork',f=>{f.art.bounds.height=87;f.art.bounds.bottom=f.art.bounds.top+87;},'art_has_width'],
  ['outside viewport',f=>{f.art.bounds.left=390;f.art.bounds.right=490;},'art_has_width'],
  ['transparent ancestor',f=>f.art.parentElement={style:{...f.art.style,opacity:'0'}},'art_has_width'],
  ['clipped ancestor',f=>f.art.parentElement={style:{...f.art.style,overflowX:'hidden'},
   getBoundingClientRect:()=>({...f.art.bounds,right:320})},'art_has_width']
 ]){
  f=fixture(true);f.box.__vqIOSPreviewBridge='closed';change(f);result=f.read();
  assert.equal(result.report,null,label);assert.ok(result.readiness_diagnostics.blocked_predicates.includes(blocker),label);
 }
 f=fixture(true);f.box.__vqIOSPreviewBridge='closed';f.nodes['#hero-title'].textContent='wrong';result=f.read();assert.equal(result.report,null);
 assert.ok(result.readiness_diagnostics.blocked_predicates.includes('hero_title_matches'));
 // A preloaded bridge result cannot make an authenticated page pass.
 f=fixture();f.box.__vqIOSPreviewBridge='closed';f.box.VQNative.session=()=>({token:'unit-secret'});
 result=f.read();assert.equal(result.report.passed,false);assert.equal(result.report.session_absent,false);
 assert.ok(!JSON.stringify(result).includes('unit-secret'));
 f.box.VQNative.navigationDiagnostics=()=>({schema_version:1,attempt:3,stage:'reset_returned',action:'native_back',
  mode_at_attempt:'extra',mode:'home',home_callable:true,microtask_completed:true,scroll_y:193,
  scroll_before_request:193,scroll_after_request:0,requested_scroll_y:0,token:'unit-secret',page_url:'unit-secret'});
 result=f.read();assert.equal(result.report.passed,false);assert.equal(result.navigation_diagnostics.scroll_y,193);
 assert.equal(result.navigation_diagnostics.scroll_after_request,0);assert.ok(!JSON.stringify(result).includes('unit-secret'));
 f.box.VQNative.navigationDiagnostics=()=>{throw Error('unit-secret')};result=f.read();
 assert.equal(result.navigation_diagnostics,null);assert.equal(result.report.passed,false);
})().catch(error=>{console.error(error);process.exitCode=1});
'''
        result = subprocess.run(["node", "-e", program], input=json.dumps(scripts), text=True, capture_output=True)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_locale_reload_requires_new_document_identity_not_only_changed_query(self):
        source = (ROOT / "mobile/native/ios/ViralQuizSimulatorSmoke.swift").read_text()
        capture_initial = source.split('let initialLocale =', 1)[1].split('// Verify the initial', 1)[0]
        initial_locales = json.loads(re.search(r'(\[[^\n]+\])\.contains\(value\)', capture_initial).group(1))
        self.assertEqual(set(initial_locales), {"en", "zh-CN", "zh-TW", "es", "pt-BR", "ja", "de", "fr", "id", "ko"})
        capture_enum = source.split('private enum CaptureLocale: String {', 1)[1].split('}', 1)[0]
        self.assertEqual(re.findall(r'case \w+ = "([^"]+)"', capture_enum), ["en", "zh-CN"])
        ready = re.search(r'let readyScript = """\n(.*?)\n        """', source, re.S).group(1)
        initial = re.search(r'let identityScript = """\n(.*?)\n        """', source, re.S).group(1)
        scripts = {"initial": initial.replace(r'\(locale)', "en").replace("__VQ_DOCUMENT_PROBE__", document_probe(source, DOCUMENT_A)),
                   "key": DOCUMENT_KEY, "a": DOCUMENT_A, "b": DOCUMENT_B, "c": DOCUMENT_C,
                   "initial_locales": initial_locales}
        for name, reload, candidate, known in (("reload_b", True, DOCUMENT_B, (DOCUMENT_A,)),
                                               ("reload_c", True, DOCUMENT_C, (DOCUMENT_A, DOCUMENT_B)),
                                               ("unchanged", False, None, (DOCUMENT_A, DOCUMENT_B, DOCUMENT_C))):
            scripts[name] = (ready.replace(r'\(beforeID)', DOCUMENT_A).replace(r'\(locale)', "en")
                .replace(r'\(reload ? "true" : "false")', str(reload).lower())
                .replace("__VQ_DOCUMENT_PROBE__", document_probe(source, candidate, known)))
        program = r'''
const assert=require('node:assert/strict'),vm=require('node:vm');
const scripts=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
function page(){return{readyState:'complete',documentElement:{dataset:{localeReady:'true'}},querySelector:()=>({value:'en'})};}
const box={URL,performance:{timeOrigin:1000},location:{href:'capacitor://localhost/?lang=en'},
 document:page(),
 VQLocale:{get:()=> 'en'}};box.window=box;vm.createContext(box);
const read=name=>vm.runInContext(scripts[name],box);
const before=read('initial'),original=box.document;
assert.equal(before.document_id,scripts.a);assert.equal(before.locale,'en');
assert.equal(before.selection,'en');assert.equal(before.selection_required,false);
// Fresh Follow system can resolve to English while the real selected option
// remains system. The actual Swift-embedded decision must request the control.
box.document.querySelector=()=>({value:'system'});box.location.href='capacitor://localhost/';
const system=read('initial');
assert.equal(system.locale,'en');assert.equal(system.selection,'system');assert.equal(system.selection_required,true);
assert.equal(read('unchanged'),null);assert.equal(read('reload_b'),null);
for(const locale of ['zh-TW','id','ko']){
 assert.ok(scripts.initial_locales.includes(locale),'Capture baseline must accept shipped system locale '+locale);
 box.document=page();box.document.querySelector=()=>({value:'system'});box.VQLocale.get=()=>locale;
 const initial=read('initial');assert.equal(initial.document_id,scripts.a);assert.equal(initial.locale,locale);
 assert.equal(initial.selection,'system');assert.equal(initial.selection_required,true);
 assert.equal(read('reload_b'),null); // Entry is allowed; concrete target selection is still required.
}
box.document=original;box.VQLocale.get=()=> 'en';
// Changing only the control and query cannot masquerade as the required reload.
box.document.querySelector=()=>({value:'en'});box.location.href='capacitor://localhost/?lang=en';
assert.equal(read('initial').selection_required,false);assert.equal(read('reload_b'),null);
box.VQLocale.get=()=> 'fr';assert.equal(read('initial').selection_required,true);box.VQLocale.get=()=> 'en';
// The same Document can already expose the new query/locale and a drifting clock.
assert.equal(read('reload_b'),null);
box.performance.timeOrigin+=20;assert.equal(read('reload_b'),null);
assert.equal(read('unchanged').document_id,scripts.a);
assert.equal(read('unchanged').time_origin,1020);
// A genuinely different Document is accepted even when its timestamp is equal.
box.document=page();box.performance.timeOrigin=1000;
let current=read('reload_b');assert.equal(current.document_id,scripts.b);
assert.equal(current.time_origin,before.time_origin);assert.equal(current.document_ready_state,'complete');
const second=box.document;
assert.equal(read('unchanged'),null); // An existing different ID cannot satisfy no-reload.
box.document=original;assert.equal(read('reload_c'),null); // Restoring the original Document is not a reload.
box.performance.timeOrigin=NaN;current=read('unchanged');
assert.equal(current.document_id,scripts.a);assert.equal(current.time_origin,null); // Clock is diagnostic only.
box.document=page();current=read('unchanged');
assert.equal(current.identity_invalid,true);assert.equal(Object.hasOwn(box.document,scripts.key),false);
// Readiness and the selected ID are returned atomically, not by a later clock read.
let clockReads=0;Object.defineProperty(box.performance,'timeOrigin',{get(){clockReads++;return 1000+clockReads;}});
box.document=page();current=read('reload_c');
assert.equal(current.document_id,scripts.c);assert.equal(clockReads,1);
for(const change of [
 ()=>box.document.readyState='interactive',
 ()=>box.document.documentElement.dataset.localeReady='false',
 ()=>box.document.querySelector=()=>({value:'zh-CN'}),
 ()=>box.location.href='capacitor://localhost/',
 ()=>box.VQLocale.get=()=> 'zh-CN'
]){
 box.document=page();box.location.href='capacitor://localhost/?lang=en';box.VQLocale.get=()=> 'en';change();
 assert.equal(read('reload_b'),null);assert.equal(Object.hasOwn(box.document,scripts.key),false);
}
// The second Document keeps its exact identity; proposing another UUID does not relabel it.
box.document=second;box.location.href='capacitor://localhost/?lang=en';box.VQLocale.get=()=> 'en';
assert.equal(read('reload_c').document_id,scripts.b);
'''
        result = subprocess.run(["node", "-e", program], input=json.dumps(scripts), text=True, capture_output=True)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_document_marker_rejects_copied_inherited_malformed_or_colliding_identity(self):
        source = (ROOT / "mobile/native/ios/ViralQuizSimulatorSmoke.swift").read_text()
        helper = re.search(r'private static let documentIdentityFunction = """\n(.*?)\n    """', source, re.S).group(1)
        program = r'''
const assert=require('node:assert/strict'),vm=require('node:vm');
const input=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
const box={document:{}};vm.createContext(box);
const read=(candidate,known=[])=>vm.runInContext('('+input.helper+')('+JSON.stringify(input.key)+','+JSON.stringify(candidate)+','+JSON.stringify(known)+')',box);
const original=box.document;
assert.equal(read(input.a),input.a);
const descriptor=Object.getOwnPropertyDescriptor(original,input.key);
assert.equal(descriptor.writable,false);assert.equal(descriptor.configurable,false);assert.equal(descriptor.enumerable,false);
assert.equal(Object.isFrozen(descriptor.value),true);assert.equal(descriptor.value.owner,original);
assert.equal(Object.keys(original).includes(input.key),false);
assert.equal(read(input.b,[input.a]),input.a);assert.equal(read(null,[input.a]),input.a);
box.document={};Object.defineProperty(box.document,input.key,descriptor);
assert.equal(read(input.b,[input.a]),null); // Copying a marker does not copy its Document.
box.document=Object.create(original);assert.equal(read(input.b,[input.a]),null);
assert.equal(Object.hasOwn(box.document,input.key),false);
for(const [id,known] of [['malformed',[input.a]],[input.a.toUpperCase(),[input.a]],[input.b,[input.a]]]){
 box.document={};
 Object.defineProperty(box.document,input.key,{value:Object.freeze({id,owner:box.document})});
 assert.equal(read(input.c,known),null);
}
for(const flag of ['writable','configurable','enumerable']){
 box.document={};Object.defineProperty(box.document,input.key,{value:Object.freeze({id:input.a,owner:box.document}),[flag]:true});
 assert.equal(read(input.c,[input.a]),null);
}
let invoked=0;
box.document={};Object.defineProperty(box.document,input.key,{get(){invoked++;throw Error('must not read');}});
assert.equal(read(input.c,[input.a]),null);assert.equal(invoked,0);
box.document={};const accessor={owner:box.document};
Object.defineProperty(accessor,'id',{get(){invoked++;throw Error('must not read');}});
Object.defineProperty(box.document,input.key,{value:Object.freeze(accessor)});
assert.equal(read(input.c,[input.a]),null);assert.equal(invoked,0);
box.document={};Object.defineProperty(box.document,input.key,{value:Object.freeze({id:input.a,owner:box.document,extra:true})});
assert.equal(read(input.c,[input.a]),null);
box.document=Object.preventExtensions({});assert.equal(read(input.c),null);
for(const candidate of [null,'wrong',input.a.toUpperCase()]){
 box.document={};assert.equal(read(candidate,[input.a]),null);assert.equal(Object.hasOwn(box.document,input.key),false);
}
box.document={};assert.equal(read(input.a,[input.a]),null);
assert.equal(Object.hasOwn(box.document,input.key),false); // A fresh Document cannot reuse an observed UUID.
box.document={};assert.equal(read(input.b),input.b);
assert.notEqual(box.document,original);assert.notEqual(read(input.c,[input.b]),input.a);
'''
        result = subprocess.run(["node", "-e", program], input=json.dumps({
            "helper": helper, "key": DOCUMENT_KEY, "a": DOCUMENT_A, "b": DOCUMENT_B, "c": DOCUMENT_C,
        }), text=True, capture_output=True)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_failed_or_capture_only_report_preserves_diagnostic_without_passing_ordinary_preview(self):
        cases = [{"passed": False, "failure": "safe_area_overlap_en"},
                 {"passed": True, "session_absent": True, "inspection_mode": "store_capture"}]
        for report in cases:
            with self.subTest(report=report), tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                app = root / "App.app"
                (app / "public").mkdir(parents=True)
                (app / "Info.plist").write_bytes(plistlib.dumps({"CFBundleIdentifier": "com.playviralquiz.mobile",
                    "CFBundleSupportedPlatforms": ["iPhoneSimulator"], "CFBundleShortVersionString": "1.0.0", "CFBundleVersion": "1"}))
                ios_name_fixtures.compiled(app)
                (app / "public/native-build.json").write_text(json.dumps({"source_commit": "a" * 40,
                    "status": "IOS_SIMULATOR_PREVIEW_GATED", "paid_access_enabled": False}))
                container = root / "container"
                (container / "Documents").mkdir(parents=True)
                evidence = root / "evidence"
                fixture = b"unit-test-only-original-simctl-output-not-a-real-screenshot"

                def command(*args, **kwargs):
                    if args[:2] == ("ditto", "-c"):
                        Path(args[-1]).write_bytes(b"unit-test-only-archive")
                    elif args[:3] == ("xcrun", "simctl", "list"):
                        return json.dumps({"devices": {"com.apple.CoreSimulator.SimRuntime.iOS-27-0": [
                            {"name": "iPhone 17", "udid": "unit-owned", "isAvailable": True, "state": "Booted"}]}})
                    elif args[:2] == ("xcrun", "--sdk"):
                        return "27.1"
                    elif args[:2] == ("xcodebuild", "-version"):
                        return "unit-test-only-toolchain"
                    elif args[2] == "get_app_container":
                        return str(container)
                    elif args[2] == "launch":
                        (container / "Documents/ios-simulator-smoke.json").write_text(json.dumps(report))
                    elif args[2] == "io":
                        self.assertEqual(args[3:6], ("unit-owned", "screenshot", "--type=png"))
                        Path(args[-1]).write_bytes(fixture)
                    return ""

                with patch.object(preview, "run", side_effect=command), patch.object(preview.subprocess, "run", return_value=subprocess.CompletedProcess([], 0)):
                    with self.assertRaises(RuntimeError):
                        preview.main(app, evidence)
                receipt = json.loads((evidence / "build-receipt.json").read_text())
                self.assertEqual(receipt["failure_stage"], "public_runtime_checks")
                self.assertFalse(receipt["public_launch_passed"])
                self.assertFalse(receipt["screenshot_captured"])
                self.assertFalse(receipt["store_submission_ready"])
                self.assertEqual((evidence / receipt["diagnostic_screenshot"]["file"]).read_bytes(), fixture)
                self.assertFalse((evidence / "iphone-home.png").exists())

    def test_missing_report_keeps_progress_and_completed_locale_without_masking_timeout(self):
        for diagnostic_fails in (False, True):
            with self.subTest(diagnostic_fails=diagnostic_fails), tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                app = root / "App.app"
                (app / "public").mkdir(parents=True)
                (app / "Info.plist").write_bytes(plistlib.dumps({"CFBundleIdentifier": "com.playviralquiz.mobile",
                    "CFBundleSupportedPlatforms": ["iPhoneSimulator"], "CFBundleShortVersionString": "1.0.0", "CFBundleVersion": "1"}))
                ios_name_fixtures.compiled(app)
                (app / "public/native-build.json").write_text(json.dumps({"source_commit": "a" * 40,
                    "status": "IOS_SIMULATOR_PREVIEW_GATED", "paid_access_enabled": False}))
                container = root / "container"
                (container / "Documents").mkdir(parents=True)
                evidence = root / "evidence"
                fixture = b"unit-test-only-original-simctl-output-not-a-real-screenshot"
                locale_snapshot = b"unit-test-only-completed-locale-snapshot"
                calls = []

                def command(*args, **kwargs):
                    calls.append(args)
                    if args[:2] == ("ditto", "-c"):
                        Path(args[-1]).write_bytes(b"unit-test-only-archive")
                    elif args[:3] == ("xcrun", "simctl", "list"):
                        return json.dumps({"devices": {"com.apple.CoreSimulator.SimRuntime.iOS-27-0": [
                            {"name": "iPhone 17", "udid": "unit-owned", "isAvailable": True, "state": "Booted"}]}})
                    elif args[:2] == ("xcrun", "--sdk"):
                        return "27.1"
                    elif args[:2] == ("xcodebuild", "-version"):
                        return "unit-test-only-toolchain"
                    elif args[2] == "get_app_container":
                        return str(container)
                    elif args[2] == "launch":
                        progress = progress_fixture()
                        progress.update(inspection_mode="ordinary_preview", requested_locale=None, phase="home_fr_inspect")
                        (container / "Documents/ios-simulator-smoke-progress.json").write_text(json.dumps(progress))
                        (container / "Documents/iphone-home-en.png").write_bytes(locale_snapshot)
                        (container / "Documents/iphone-home-unexpected.png").write_bytes(b"must not be copied")
                        return "com.playviralquiz.mobile: 4321"
                    elif args[2] == "io":
                        if diagnostic_fails:
                            raise OSError("unit-only diagnostic failure")
                        Path(args[-1]).write_bytes(fixture)
                    return ""

                with patch.object(preview, "run", side_effect=command), \
                     patch.object(preview.subprocess, "run", return_value=subprocess.CompletedProcess([], 0)) as native, \
                     patch.object(preview.time, "monotonic", side_effect=[0, 181]), patch.object(preview.time, "sleep"):
                    with self.assertRaisesRegex(RuntimeError, "Simulator app did not report public runtime readiness"):
                        preview.main(app, evidence)
                receipt = json.loads((evidence / "build-receipt.json").read_text())
                self.assertEqual(receipt["failure_type"], "RuntimeError")
                self.assertEqual(receipt["failure_stage"], "public_runtime_checks")
                self.assertTrue(receipt["app_launched"])
                self.assertFalse(receipt["public_launch_passed"])
                self.assertFalse(receipt["screenshot_captured"])
                self.assertFalse(receipt["store_submission_ready"])
                self.assertEqual(receipt["launch_output"], {"output_shape": "bundle_identifier_pid", "pid": 4321})
                self.assertEqual(receipt["report_wait_deadline_seconds"], 180)
                for key in ("launch_started_at_utc", "launch_completed_at_utc",
                            "report_wait_started_at_utc", "report_wait_completed_at_utc"):
                    self.assertTrue(receipt[key].endswith("Z"))
                progress = json.loads((evidence / receipt["observer_progress"]["file"]).read_text())
                self.assertFalse(progress["final_acceptance"])
                self.assertEqual(progress["phase"], "home_fr_inspect")
                self.assertEqual(len(progress["completed_home_checks"]), 1)
                self.assertEqual((evidence / "iphone-home-en.png").read_bytes(), locale_snapshot)
                self.assertEqual([row["locale"] for row in receipt["retained_locale_snapshots"]], ["en"])
                self.assertFalse(receipt["retained_locale_snapshots"][0]["standalone_acceptance"])
                self.assertFalse((evidence / "iphone-home-unexpected.png").exists())
                self.assertFalse((evidence / "public-smoke.json").exists())
                self.assertFalse((evidence / "iphone-home.png").exists())
                if diagnostic_fails:
                    self.assertEqual(receipt["diagnostic_screenshot_failure_type"], "OSError")
                    self.assertNotIn("diagnostic_screenshot", receipt)
                else:
                    self.assertEqual((evidence / receipt["diagnostic_screenshot"]["file"]).read_bytes(), fixture)
                    self.assertTrue(receipt["diagnostic_screenshot"]["original_simctl_bytes"])
                self.assertEqual(len([call for call in calls if call[:3] == ("xcrun", "simctl", "io")]), 1)
                self.assertEqual(native.call_args_list[-1].args[0], ["xcrun", "simctl", "shutdown", "unit-owned"])
                self.assertEqual(receipt["simulator_cleanup"], "completed")


if __name__ == "__main__":
    unittest.main()
