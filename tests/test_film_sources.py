from pathlib import Path
from unittest import TestCase
import hashlib

import film_sources


class FilmSourceTests(TestCase):
    def setUp(self):
        root = Path(__file__).resolve().parents[1]
        self.catalog = film_sources.read_credits(root / "docs")
        self.masters = {p.stem.removeprefix("vq-film-"): hashlib.sha256(p.read_bytes()).hexdigest()
                        for p in root.glob("vq-film-*.mp4")}

    def test_actual_web_and_mobile_masters(self):
        film_sources.check(self.catalog, self.masters)

    def test_shared_source_with_another_twist_or_midnight(self):
        for target, donor in [("spot", "fish"), ("mirror", "route"), ("rotate", "last-train"),
                              ("sleight", "echo"), ("blue-envelope", "last-train"),
                              ("lantern-window", "silent-applause")]:
            with self.subTest(target=target, donor=donor):
                digest, sources = self.catalog[target]
                source = next(iter(self.catalog[donor][1]))
                catalog = dict(self.catalog, **{target: (digest, sources | {source})})
                with self.assertRaisesRegex(ValueError, "reused across films"):
                    film_sources.check(catalog, self.masters)

    def test_stale_master_and_missing_film(self):
        with self.assertRaisesRegex(ValueError, "digest for spot"):
            film_sources.check(self.catalog, dict(self.masters, spot="0" * 64))
        del self.masters["film"]
        with self.assertRaisesRegex(ValueError, "Unmatched"):
            film_sources.check(self.catalog, self.masters)

    def test_duplicate_file_under_another_name(self):
        self.masters["spot"] = self.masters["film"]
        self.catalog["spot"] = (self.masters["film"], self.catalog["spot"][1])
        with self.assertRaisesRegex(ValueError, "Identical films"):
            film_sources.check(self.catalog, self.masters)

    def test_source_number_survives_different_slug_and_query(self):
        links = ("https://www.pexels.com/video/old-title-3189777/ "
                 "https://pexels.com/video/new-title-3189777/?x=1 "
                 "https://www.pexels.com/video/3189777/")
        self.assertEqual(film_sources.VIDEO.findall(links), ["3189777"] * 3)
