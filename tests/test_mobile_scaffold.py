"""Capacitor skeleton must package only verified public material."""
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
        self.assertEqual(config["appName"],"ViralQuiz AI")
        self.assertFalse(module.STORE_RELEASE_READY)

    def test_native_preview_uses_only_public_assets_and_is_reproducible(self):
        with tempfile.TemporaryDirectory(prefix="viralquiz-mobile-test-") as tmp:
            dest=Path(tmp)/"www"
            status=module.prepare(dest)
            self.assertEqual(status["status"],"LOCAL_NATIVE_SCAFFOLD_ONLY")
            self.assertFalse(status["store_submission_ready"])
            self.assertFalse(status["paid_access_enabled"])
            self.assertFalse(status["adult_content_included"])
            for name in ("index.html","questions.js","manifest.webmanifest",
                         "app-icon-192.png","app-icon-512.png","service-worker.js"):
                self.assertTrue((dest/name).is_file(),name)
            for name in module.EXCLUDE | {"adult-questions.json","adult.js","adult-bank.js"}:
                self.assertFalse((dest/name).exists(),name)
            with self.assertRaises(FileExistsError):
                module.prepare(dest)


if __name__=="__main__":
    unittest.main()
