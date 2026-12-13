"""Ship the isolated reset form on web and native without stale auth caches."""
from html.parser import HTMLParser
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from urllib.parse import urlsplit

import build_site

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ("password-reset.html", "password-reset.css", "password-reset.js", "i18n-password.js")
PAGE_SCRIPTS = ("i18n-new-locales.js", "i18n.js", "i18n-password.js", "password-reset.js")


class Elements(HTMLParser):
    def __init__(self, text):
        super().__init__()
        self.elements = []
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        self.elements.append((tag, dict(attrs)))


def load_builder(name):
    spec = importlib.util.spec_from_file_location(name, ROOT / "mobile" / (name + ".py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class PasswordResetDeliveryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temporary = tempfile.TemporaryDirectory(prefix="vq-reset-delivery-")
        cls.addClassCleanup(cls.temporary.cleanup)
        cls.directory = Path(cls.temporary.name)
        cls.web = cls.directory / "web"
        cls.manifest = build_site.build(ROOT, cls.web, "a" * 40)
        android = load_builder("prepare_app")
        # prepare_ios imports the real shared Android builder. Restore the
        # module binding afterwards so this test does not affect other suites.
        previous = sys.modules.get("prepare_app")
        sys.modules["prepare_app"] = android
        try:
            ios = load_builder("prepare_ios")
            cls.android, cls.ios = cls.directory / "android", cls.directory / "ios"
            android.prepare(cls.android)
            ios.prepare(cls.ios)
        finally:
            if previous is None:
                del sys.modules["prepare_app"]
            else:
                sys.modules["prepare_app"] = previous

    def node(self, script, *args):
        result = subprocess.run(["node", "-e", script, *map(str, args)], cwd=ROOT,
                                text=True, capture_output=True)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_public_build_and_live_verification_include_exact_reset_assets(self):
        for name in ASSETS:
            with self.subTest(asset=name):
                self.assertIn(name, self.manifest["files"])
                self.assertIn(name, build_site.VERIFY_FILES)
                self.assertEqual((self.web / name).read_bytes(), (ROOT / name).read_bytes())

    def test_public_build_rejects_a_reset_page_with_a_missing_client(self):
        with tempfile.TemporaryDirectory(prefix="vq-reset-missing-") as temporary:
            root = Path(temporary) / "source"
            root.mkdir()
            (root / "index.html").write_text('<script>const VERSION="3.6";</script>')
            (root / "password-reset.html").write_text('<script src="password-reset.js"></script>')
            with self.assertRaisesRegex(ValueError, "Missing or non-public asset: password-reset.js"):
                build_site.build(root, Path(temporary) / "public", "a" * 40)

    def test_web_and_native_forms_use_only_the_fresh_verification_client(self):
        for directory in (self.web, self.android, self.ios):
            with self.subTest(platform=directory.name):
                for name in ASSETS:
                    self.assertTrue((directory / name).is_file(), name)
                page = Elements((directory / "password-reset.html").read_text())
                scripts = [attrs for tag, attrs in page.elements if tag == "script"]
                # Native adds only the read-only language snapshot before the
                # same isolated reset client; no session or billing bootstrap.
                allowed_scripts = PAGE_SCRIPTS if directory == self.web else ("native-locale.js",) + PAGE_SCRIPTS
                self.assertEqual([urlsplit(attrs.get("src", "")).path for attrs in scripts], list(allowed_scripts))
                self.assertTrue(all(not urlsplit(attrs["src"]).scheme and not urlsplit(attrs["src"]).netloc for attrs in scripts))
                for name in ("password-reset.js", "i18n-password.js"):
                    self.assertEqual((directory / name).read_bytes(), (ROOT / name).read_bytes())
                for tag, attrs in page.elements:
                    ref = attrs.get("src") if tag == "script" else attrs.get("href") if tag == "link" else None
                    if ref:
                        url = urlsplit(ref)
                        if not url.scheme and not url.netloc:
                            self.assertTrue((directory / url.path).is_file(), ref)
                if directory != self.web:
                    self.assertTrue(any(tag == "link" and attrs.get("href") == "native-app.css" for tag, attrs in page.elements))
                    self.assertIn("viewport-fit=cover", (directory / "password-reset.html").read_text())

    def test_forgot_and_return_links_exist_in_each_actual_package(self):
        for directory in (self.web, self.android, self.ios):
            for source, target in (("member-login.html", "password-reset.html"), ("password-reset.html", "member-login.html")):
                with self.subTest(platform=directory.name, source=source):
                    page = Elements((directory / source).read_text())
                    links = [attrs for tag, attrs in page.elements if tag == "a" and urlsplit(attrs.get("href", "")).path == target]
                    self.assertTrue(links, source + " must link to " + target)
                    self.assertTrue((directory / target).is_file())
                    self.assertTrue(all(attrs.get("data-i18n") for attrs in links))

    def test_native_navigation_preserves_reset_destination_and_locale(self):
        script = r'''
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const directory=process.argv[1],scheme=process.argv[2],href=scheme+'//localhost/member-login.html?lang=ja';
let sessionReads=0,requests=0;
const box={URL,URLSearchParams,Intl,location:{href,origin:new URL(href).origin},
 navigator:{language:'en'},localStorage:{getItem:()=>null,setItem(){}},
 sessionStorage:{getItem(){sessionReads++;throw Error('Navigation must not read an account session');}},
 fetch(){requests++;throw Error('Navigation must not contact authentication');}};
box.window=box;vm.createContext(box);
vm.runInContext(fs.readFileSync(directory+'/i18n.js','utf8'),box);
vm.runInContext(fs.readFileSync(directory+'/native-runtime.js','utf8'),box);
for(const link of ['password-reset.html','https://playviralquiz.com/password-reset.html']){
 const target=new URL(box.VQNative.routeLink(link),href);
 assert.equal(target.protocol,scheme);assert.equal(target.hostname,'localhost');
 assert.equal(target.pathname,'/password-reset.html');assert.equal(target.searchParams.get('lang'),'ja');
}
const back=new URL(box.VQLocale.withLocale('member-login.html'),href);
assert.equal(back.protocol,scheme);assert.equal(back.hostname,'localhost');
assert.equal(back.pathname,'/member-login.html');assert.equal(back.searchParams.get('lang'),'ja');
assert.equal(box.VQNative.routeLink('https://checkout.stripe.com/test'),null);
assert.equal(sessionReads,0);assert.equal(requests,0);
'''
        self.node(script, self.android, "https:")
        self.node(script, self.ios, "capacitor:")

    def test_all_ten_locales_cover_the_form_and_forgot_link(self):
        keys = set()
        for page_name in ("password-reset.html", "member-login.html"):
            page = Elements((ROOT / page_name).read_text())
            for _, attrs in page.elements:
                for name, value in attrs.items():
                    if name in ("data-i18n", "data-i18n-title", "data-i18n-placeholder", "data-i18n-aria-label", "data-i18n-tooltip") and value.startswith("password."):
                        keys.add(value)
        self.assertTrue(keys, "The reset form must use its explicit locale catalog")
        self.node(r'''
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const box={URL,URLSearchParams,Intl,location:{href:'https://playviralquiz.com/password-reset.html',origin:'https://playviralquiz.com'},
 navigator:{language:'en'},localStorage:{getItem:()=>null,setItem(){}}};
box.window=box;vm.createContext(box);
for(const name of ['i18n-new-locales.js','i18n.js','i18n-password.js'])vm.runInContext(fs.readFileSync(name,'utf8'),box);
assert.deepEqual(Array.from(box.VQLocale.supported),['en','zh-CN','es','pt-BR','ja','de','fr','zh-TW','id','ko']);
for(const locale of box.VQLocale.supported){
 box.VQLocale.set(locale,{reload:false});box.VQLocale.clearMissing();
 for(const key of JSON.parse(process.argv[1]))assert.ok(box.VQLocale.message(key).trim(),locale+': '+key);
 assert.equal(box.VQLocale.getMissing().length,0,locale+' has missing reset copy');
}
''', json.dumps(sorted(keys)))

    def test_service_worker_never_caches_or_falls_back_for_auth_forms(self):
        self.node(r'''
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const handlers={},added=[],puts=[],network=[];
const cache={add:async path=>added.push(path),put:async path=>puts.push(path),match:async()=>null};
const box={URL,Set,Promise,caches:{open:async()=>cache,keys:async()=>[],delete:async()=>{}},
 self:{location:{origin:'https://playviralquiz.com'},addEventListener:(name,fn)=>{handlers[name]=fn;},skipWaiting:async()=>{},clients:{claim:async()=>{}}},
 fetch:async request=>{network.push(request.url);return {ok:true,type:'basic',clone(){return this;}};}};
vm.createContext(box);vm.runInContext(fs.readFileSync('service-worker.js','utf8'),box);
(async()=>{
 let install;handlers.install({waitUntil:promise=>{install=promise;}});await install;
 for(const path of ['/member-login.html','/password-reset.html','/password-reset.css','/password-reset.js','/i18n-password.js']){
  assert.ok(!added.includes(path),'Authentication assets cannot be precached');
  for(const query of ['', '?lang=zh-CN', '?code=123456']){
   handlers.fetch({request:{method:'GET',credentials:'same-origin',url:'https://playviralquiz.com'+path+query},
    respondWith(){throw Error('Authentication requests must bypass service-worker cache/fallback');}});
  }
 }
 assert.equal(network.length,0);assert.equal(puts.length,0);
 // A real allowed game request still uses the public cache path.
 let response;handlers.fetch({request:{method:'GET',credentials:'same-origin',url:'https://playviralquiz.com/'},respondWith:promise=>{response=promise;}});
 await response;assert.deepEqual(puts,['/']);assert.equal(network.length,1);
})().catch(error=>{console.error(error);process.exitCode=1;});
''')


if __name__ == "__main__":
    unittest.main()
