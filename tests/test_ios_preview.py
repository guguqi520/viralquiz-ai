"""Offline iOS packaging/routing checks; not simulator or login evidence."""
from pathlib import Path
import json
import plistlib
import re
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "mobile"))
import prepare_ios
import install_ios_preview
import run_ios_simulator_preview as preview
from tests.test_mobile_storekit_plugin import TEMPLATE, APP_TEMPLATE
from tests.test_ios_store_screenshots import progress as progress_fixture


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
                page_text = page.read_text()
                self.assertNotIn('src="native-billing.js"', page_text)
                self.assertNotIn("play.google.com", page_text)
                if page.name == "index.html":
                    self.assertEqual(page_text.count('href="ios-home.css"'), 1)
                    self.assertIn('<link rel="stylesheet" href="native-app.css"><link rel="stylesheet" href="ios-home.css">', page_text)
                    self.assertLess(page_text.index('href="game-theme.css'), page_text.index('href="ios-home.css"'))
                else:
                    self.assertNotIn('href="ios-home.css"', page_text)
                if page.name != "password-reset.html":
                    self.assertIn('native-shell', page.read_text(), page.name)
                    self.assertIn('src="native-shell.js"', page.read_text(), page.name)
                    self.assertIn('src="native-shell-copy.js"', page.read_text(), page.name)
            for name in ("native-shell.js", "native-shell-copy.js", "native-app.css"):
                self.assertEqual((destination / name).read_bytes(), (ROOT / "mobile/native/web" / name).read_bytes(), name)
                if name.endswith('.js'):
                    subprocess.run(["node", "--check", str(destination / name)], check=True, capture_output=True)
            self.assertEqual((destination / "ios-home.css").read_bytes(), (ROOT / "mobile/native/ios/preview-home.css").read_bytes())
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
            (app / "App.swift").write_text(APP_TEMPLATE)
            (app / "Info.plist").write_bytes(plistlib.dumps({"CFBundleIdentifier": "com.playviralquiz.mobile"}))
            (app / "capacitor.config.json").write_text(json.dumps({"server": {"cleartext": False}}))
            result = install_ios_preview.apply(ios)
            self.assertFalse(result["purchases_enabled"])
            self.assertFalse(result["signing_configured"])
            before = view.read_text()
            wrapper = (app / "App.swift").read_text()
            install_ios_preview.apply(ios)
            self.assertEqual(view.read_text(), before)
            self.assertEqual((app / "App.swift").read_text(), wrapper)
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
        for kind in ("info_symlink", "config_symlink", "view_symlink", "missing_hook", "anchor_comment"):
            with self.subTest(kind=kind), tempfile.TemporaryDirectory() as tmp:
                ios = Path(tmp) / "ios"
                app = ios / "App/App"
                app.mkdir(parents=True)
                view, info, config = app / "CapacitorView.swift", app / "Info.plist", app / "capacitor.config.json"
                view.write_text(TEMPLATE)
                (app / "App.swift").write_text(APP_TEMPLATE)
                info.write_bytes(plistlib.dumps({}))
                config.write_text(json.dumps({"server": {"cleartext": False}}))
                external = None
                if kind.endswith("_symlink"):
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
                    .replace(r'\(documentOrigin)', "null"))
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
        scripts = {}
        for home in (False, True):
            scripts[str(home).lower()] = (script.replace(r'\(page)', "index.html" if home else "plans.html")
                .replace(r'\(locale)', "en").replace(r'\(home ? "true" : "false")', str(home).lower())
                .replace(r'\(requireLocaleQuery ? "true" : "false")', "true")
                .replace(r'\(documentOrigin)', "2000"))
        program = r'''
const assert=require('node:assert/strict'),vm=require('node:vm');
const scripts=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
const closed={platform:'apple_storekit2',purchasesEnabled:false,clientEntitlementGranted:false};
function fixture(home=false){
 const box={URL,performance:{timeOrigin:2000},location:new URL('capacitor://localhost/'+(home?'index.html':'plans.html')+'?lang=en'),
  screen:{width:402,height:874},devicePixelRatio:3};box.window=box;
 const art={complete:true,naturalWidth:128,getBoundingClientRect:()=>({width:100,height:100})};
 const nodes={'#native-tabbar':{},'select[data-locale-selector]':{value:'en'},'.native-daily-top .hero-art img':art,
  '#hero-title':{textContent:'daily'},'.native-daily-note':{textContent:'note'},
  '.native-shell-header':{getBoundingClientRect:()=>({top:14})}};
 const tabs=['home','premium','account'].map((name,i)=>({href:'capacitor://localhost/'+['index.html','plans.html','member-login.html'][i]+'?lang=en',dataset:{nativeTab:name},getBoundingClientRect:()=>({bottom:771})}));
 const cards=Array.from({length:4},(_,i)=>{const x=(i%2)*190,y=Math.floor(i/2)*200;
  return{getBoundingClientRect:()=>({left:x,right:x+180,top:y,bottom:y+180}),
   querySelector:q=>({getBoundingClientRect:()=>q==='svg.cover'?{left:x,right:x+160,top:y,bottom:y+80,width:160,height:80}:{left:x,right:x+170,top:y+100,bottom:y+130}})};});
 box.document={readyState:'complete',documentElement:{lang:'en',dataset:{localeReady:'true'},scrollWidth:402,clientWidth:402},
  querySelector:q=>nodes[q]??null,querySelectorAll:q=>q==='#native-tabbar>a'?tabs:q==='.native-featured-games>.tile'?cards:[]};
 box.VQLocale={get:()=> 'en',message:key=>key==='nativeShell.daily'?'daily':'note'};
 box.VQNative={plugin:{readiness:()=>Promise.resolve(closed)},session:()=>null,routeLink:()=>null};
 vm.createContext(box);return{box,nodes,art,read:()=>vm.runInContext(scripts[String(home)],box)};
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
 f=fixture();f.box.performance.timeOrigin=1000;calls=0;f.box.VQNative.plugin.readiness=()=>{calls++;return Promise.resolve(closed)};
 result=f.read();assert.equal(result.report,null);assert.equal(calls,0);
 assert.ok(result.readiness_diagnostics.blocked_predicates.includes('document_identity_matches'));
 f.box.performance.timeOrigin=2000;f.box.location=new URL('capacitor://localhost/plans.html');result=f.read();
 assert.equal(result.report,null);assert.ok(result.readiness_diagnostics.blocked_predicates.includes('locale_query_matches'));
 assert.equal(calls,0);
 for(const readiness of [()=>undefined,()=>{throw Error('unit-secret-stack')},()=>Promise.resolve({...closed,purchasesEnabled:true})]){
  f=fixture();f.box.VQNative.plugin.readiness=readiness;f.read();await new Promise(r=>setImmediate(r));result=f.read();
  assert.equal(result.report.passed,false);assert.equal(result.report.native_purchase_gate_closed,false);
  assert.equal(result.readiness_diagnostics.native_bridge_state,'invalid');assert.ok(!JSON.stringify(result).includes('unit-secret'));
 }
 f=fixture(true);f.read();await new Promise(r=>setImmediate(r));result=f.read();assert.equal(result.report.passed,true);
 f.art.complete=false;result=f.read();assert.equal(result.report,null);assert.ok(result.readiness_diagnostics.blocked_predicates.includes('art_complete'));
 f.art.complete=true;f.nodes['#hero-title'].textContent='wrong';result=f.read();assert.equal(result.report,null);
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
        ready = re.search(r'let readyScript = """\n(.*?)\n        """', source, re.S).group(1)
        ready = ready.replace(r'\(previousTimeOrigin)', "1000").replace(r'\(locale)', "en").replace(r'\(reload ? "true" : "false")', "true")
        program = r'''
const assert=require('node:assert/strict'),vm=require('node:vm'),script=process.argv[1];
const box={URL,performance:{timeOrigin:1000},location:{href:'capacitor://localhost/?lang=en'},
 document:{readyState:'complete',documentElement:{dataset:{localeReady:'true'}},querySelector:()=>({value:'en'})},
 VQLocale:{get:()=> 'en'}};box.window=box;vm.createContext(box);
// The old document can already expose ?lang=en while navigation is pending.
assert.equal(vm.runInContext(script,box),false);
box.performance.timeOrigin=2000;assert.equal(vm.runInContext(script,box),true);
box.document.readyState='interactive';assert.equal(vm.runInContext(script,box),false);
box.document.readyState='complete';box.location.href='capacitor://localhost/';assert.equal(vm.runInContext(script,box),false);
box.location.href='capacitor://localhost/?lang=en';box.VQLocale.get=()=> 'zh-CN';assert.equal(vm.runInContext(script,box),false);
'''
        result = subprocess.run(["node", "-e", program, ready], text=True, capture_output=True)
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
