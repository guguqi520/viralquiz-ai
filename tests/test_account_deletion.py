"""The public deletion request must be discoverable, translated and shipped."""
from pathlib import Path
from html.parser import HTMLParser
import subprocess
import tempfile
import unittest
from urllib.parse import urlsplit
import build_site

ROOT=Path(__file__).resolve().parents[1]


class Elements(HTMLParser):
    def __init__(self):
        super().__init__()
        self.elements=[]
    def handle_starttag(self,tag,attrs):
        self.elements.append((tag,dict(attrs)))


class PublicAccountDeletionTests(unittest.TestCase):
    def test_public_page_has_explicit_authenticated_request_and_email_fallback(self):
        page=Elements()
        page.feed((ROOT/"account-deletion.html").read_text())
        links=[a for tag,a in page.elements if tag=="a"]
        self.assertTrue(any(a.get("href")=="mailto:admin@playviralquiz.com" for a in links))
        self.assertTrue(any("data-account-deletion-mail" in a and urlsplit(a["href"]).scheme=="mailto" for a in links))
        forms=[a for tag,a in page.elements if tag=="form"]
        self.assertEqual([a.get("id") for a in forms],["deletion-form"])
        confirmation=[a for tag,a in page.elements if tag=="input"]
        self.assertEqual(len(confirmation),1)
        self.assertEqual(confirmation[0].get("type"),"checkbox")
        self.assertIn("required",confirmation[0])
        self.assertNotIn("checked",confirmation[0])
        self.assertFalse(any(tag=="iframe" for tag,_ in page.elements))
        script_paths=[urlsplit(a.get("src","")).path for tag,a in page.elements if tag=="script"]
        self.assertEqual(script_paths,["i18n-new-locales.js","i18n.js","i18n-account.js","player-client.js","account-deletion.js"])

    def test_account_privacy_contact_expose_localized_request_link(self):
        for filename in ("member-login.html","privacy.html","contact.html"):
            with self.subTest(page=filename):
                doc=Elements()
                doc.feed((ROOT/filename).read_text())
                links=[a for tag,a in doc.elements if tag=="a" and a.get("href")=="account-deletion.html"]
                self.assertTrue(links)
                catalogs={"account.link":"i18n-account.js",
                          "questionFeedback.deleteLink":"question-feedback-copy.js"}
                scripts={urlsplit(a.get("src","")).path for tag,a in doc.elements if tag=="script"}
                for link in links:
                    self.assertIn(link.get("data-i18n"),catalogs)
                    self.assertIn(catalogs[link["data-i18n"]],scripts)

    def test_all_locales_cover_request_and_optional_mail_fallback(self):
        result=subprocess.run(["node",str(ROOT/"tests/account_deletion_locale_test.cjs")],cwd=ROOT,text=True,capture_output=True)
        self.assertEqual(result.returncode,0,result.stdout+result.stderr)

    def test_public_manifest_contains_page_and_catalog(self):
        with tempfile.TemporaryDirectory() as tmp:
            manifest=build_site.build(ROOT,Path(tmp)/"public","a"*40)
            for filename in ("account-deletion.html","i18n-account.js","account-deletion.js"):
                self.assertIn(filename,manifest["files"])
                self.assertIn(filename,build_site.VERIFY_FILES)
                self.assertEqual((Path(tmp)/"public"/filename).read_bytes(),(ROOT/filename).read_bytes())


if __name__=="__main__":
    unittest.main()
