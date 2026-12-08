"""Ensure the private ordinary Stripe TEST catalog is disabled, non-adult and exact."""
import json
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
CATALOG=json.loads((ROOT/"supabase/general-test-catalog.json").read_text())
PLANS=json.loads((ROOT/"general-plans.json").read_text())

class GeneralTestCatalogTests(unittest.TestCase):
    def test_private_catalog_locked_and_gst_not_enabled(self):
        self.assertEqual(CATALOG["mode"],"stripe_test")
        self.assertEqual(CATALOG["status"],"active_test_catalog_private_only")
        self.assertEqual(CATALOG["stripe_account_id"],"acct_1Ujciy6Y3OnFo1tH")
        for flag in ("checkout_enabled","entitlement_enabled","automatic_tax_enabled","gst_registered"):
            self.assertIs(CATALOG[flag],False)
        self.assertEqual(CATALOG["tax_behavior"],"unspecified")
        self.assertIs(PLANS["checkout_enabled"],False)
        self.assertIs(PLANS["production_billing_enabled"],False)

    def test_exact_three_general_prices_and_no_legacy_reuse(self):
        rows=CATALOG["plans"]
        self.assertEqual(len(rows),3)
        self.assertEqual(len({x["product_id"] for x in rows}),3)
        self.assertEqual(len({x["price_id"] for x in rows}),3)
        expected={p["id"]:p["amount_minor"] for p in PLANS["plans"]}
        self.assertEqual({p["plan_id"]:p["amount_minor"] for p in rows},expected)
        self.assertEqual({p["billing"] for p in rows},{"one_time","recurring"})
        self.assertEqual([p.get("interval") for p in rows],[None,"month","year"])
        for p in rows:
            self.assertTrue(p["product_id"].startswith("prod_"))
            self.assertTrue(p["price_id"].startswith("price_"))
            self.assertEqual(p["currency"],"aud")
            for flag in ("product_active","price_active"):
                self.assertIs(p[flag],True)
            self.assertIs(p["adult_access"],False)
        self.assertNotIn("price_1UjrzR6Y3OnFo1tHqECFKaAc",json.dumps(CATALOG))
        self.assertNotIn("prod_VlOn16RNZxNTe8",json.dumps(CATALOG))

    def test_catalog_not_in_public_site_bundle(self):
        import build_site
        self.assertFalse(build_site.public_file(ROOT/"supabase/general-test-catalog.json"))
        self.assertNotIn("general-test-catalog.json",build_site.PUBLIC_JSON)

if __name__=="__main__":
    unittest.main()
