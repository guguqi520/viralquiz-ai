"""Offline checks for the StoreKit 2 catalogue-only Capacitor 9 bridge."""
import importlib.util
from pathlib import Path
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location(
    "vq_storekit_installer", ROOT / "mobile/install_storekit.py")
installer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(installer)

TEMPLATE = """import SwiftUI
import Capacitor
public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        CAPBridgeViewController()
    }
    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
"""


class StoreKitBridgeTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.ios = Path(self.tmp.name)
        self.view = self.ios / "App/App/CapacitorView.swift"
        self.view.parent.mkdir(parents=True)
        self.view.write_text(TEMPLATE)

    def test_real_generated_target_and_idempotence(self):
        result = installer.apply(self.ios)
        self.assertFalse(result["purchases_enabled"])
        self.assertFalse(result["entitlements_granted"])
        source = self.view.read_text()
        self.assertIn("VQStoreKitBridgeViewController()", source)
        self.assertIn("bridge?.registerPluginInstance(ViralQuizStoreKitPlugin())", source)
        self.assertEqual(source.count(installer.MARKER), 1)
        installer.apply(self.ios)
        self.assertEqual(self.view.read_text(), source)

    def test_return_form_and_unrecognized_template(self):
        self.view.write_text(TEMPLATE.replace("        CAPBridgeViewController()",
                                              "        return CAPBridgeViewController()"))
        installer.apply(self.ios)
        self.assertIn("return VQStoreKitBridgeViewController()", self.view.read_text())
        self.view.write_text(TEMPLATE.replace("CAPBridgeViewController()", "CustomController()"))
        before = self.view.read_text()
        with self.assertRaisesRegex(ValueError, "Unexpected Capacitor"):
            installer.apply(self.ios)
        self.assertEqual(self.view.read_text(), before)

    def test_catalogue_uses_native_product_types_and_store_price(self):
        source = installer.PLUGIN.read_text()
        for required in ("import StoreKit", "Product.products(for:", "product.displayPrice",
                         "product.type == expectedType", "general_premium_monthly_apple",
                         "general_premium_annual_apple", "general_pass_3d_apple",
                         "native_purchase_release_not_approved", '"purchasesEnabled": false',
                         '"adultAccess": false', '"entitlementGranted": false'):
            self.assertIn(required, source)
        for forbidden in (".purchase(", ".finish(", "Transaction.currentEntitlements",
                          "AppStore.sync(", "sk_live_", "checkout.stripe.com"):
            self.assertNotIn(forbidden, source)

    def test_tampered_generated_plugin_is_not_overwritten(self):
        installer.apply(self.ios)
        self.view.write_text(self.view.read_text().replace(
            '"purchasesEnabled": false', '"purchasesEnabled": true'))
        with self.assertRaisesRegex(ValueError, "source differs"):
            installer.apply(self.ios)


if __name__ == "__main__":
    unittest.main()
