import unittest
from pathlib import Path
from tools.check_ad_seller_files import HOST, SELLERS, check

TEXT = {"Content-Type": "text/plain; charset=utf-8"}


def local(scheme, path):
    if scheme == "http":
        return 301, {"Location": "https://" + HOST + path}, b""
    return 200, TEXT, (Path(__file__).resolve().parents[1] / path[1:]).read_bytes()


class SellerFiles(unittest.TestCase):
    def test_current_files_and_clean_upgrade(self):
        for path in (*SELLERS, "/robots.txt"):
            self.assertEqual(check("https", path, local), "200")
            self.assertEqual(check("http", path, local), "301 -> 200")

    def test_no_untrusted_redirect_or_cache_buster(self):
        for target in ("https://example.org/ads.txt", "https://" + HOST + "/ads.txt?v=1"):
            def redirect(scheme, path):
                self.assertEqual(scheme, "http")
                return 302, {"Location": target}, b""
            with self.assertRaisesRegex(ValueError, "redirect"):
                check("http", "/ads.txt", redirect)

    def test_wrong_seller_errors_html_and_bot_blocks(self):
        for response in ((200, TEXT, b"google.com, pub-5562307363801558, DIRECT, f08c47fec0942fa0"), (200, TEXT, b"html"),
                         (404, TEXT, b""), (200, {"Content-Type": "text/html"}, b"")):
            with self.assertRaises(ValueError):
                check("https", "/ads.txt", lambda *_: response)
        with self.assertRaisesRegex(ValueError, "blocked"):
            check("https", "/robots.txt", lambda *_: (200, TEXT, b"User-agent: *\nDisallow: /app-ads.txt"))
