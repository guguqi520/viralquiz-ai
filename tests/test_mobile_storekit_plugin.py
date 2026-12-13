"""Offline checks for the StoreKit 2 catalogue-only Capacitor 9 bridge."""
import importlib.util
from pathlib import Path
import re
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

# Exact App/App/App.swift from @capacitor/cli 9.1.1 assets/ios-spm-template.tar.gz.
# Exported for preview-installer fixtures that use the same generated target.
APP_TEMPLATE = """import SwiftUI
import Capacitor

@main
struct CapacitorApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        WindowGroup {
            CapacitorView()
                .ignoresSafeArea()
                .onOpenURL { url in
                    SceneDelegateProxy.shared.handle(openURL: url)
                }
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                    SceneDelegateProxy.shared.handle(userActivity: activity)
                }
        }
    }
}
"""


class StoreKitBridgeTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.ios = Path(self.tmp.name).resolve()
        self.view = self.ios / "App/App/CapacitorView.swift"
        self.view.parent.mkdir(parents=True)
        self.view.write_text(TEMPLATE)
        self.app = self.view.with_name("App.swift")
        self.app.write_text(APP_TEMPLATE)

    def assert_safe_wrapper(self, source):
        compact = re.sub(r"\s+", "", source)
        self.assertIn("CapacitorView().ignoresSafeArea(.container,edges:.horizontal)", compact)
        self.assertIn(".ignoresSafeArea(.keyboard)", compact)
        self.assertNotIn("CapacitorView().ignoresSafeArea()", compact)
        self.assertEqual(source.count("CapacitorView()"), 1)
        # Only the native background may cover every safe area. Compare the RGB
        # channel values, not a specific choice of indentation or decimal form.
        number = r"([0-9.]+(?:\s*/\s*[0-9.]+)?)"
        color = re.search(
            r"Color\s*\(\s*(?:\.sRGB\s*,\s*)?red\s*:\s*" + number +
            r"\s*,\s*green\s*:\s*" + number + r"\s*,\s*blue\s*:\s*" + number +
            r"(?:\s*,\s*opacity\s*:\s*1(?:\.0)?)?\s*\)\s*\.ignoresSafeArea\(\s*\)", source)
        self.assertIsNotNone(color, "The explicit native background must cover the full area")
        for expression, expected in zip(color.groups(), (12 / 255, 16 / 255, 32 / 255)):
            values = [float(value) for value in expression.split("/")]
            actual = values[0] if len(values) == 1 else values[0] / values[1]
            self.assertAlmostEqual(actual, expected, places=7)
        self.assertEqual(len(re.findall(r"\.ignoresSafeArea\(\s*\)", source)), 1)
        for handler in (
                ".onOpenURL{urlinSceneDelegateProxy.shared.handle(openURL:url)}",
                ".onContinueUserActivity(NSUserActivityTypeBrowsingWeb){activityin"
                "SceneDelegateProxy.shared.handle(userActivity:activity)}"):
            self.assertEqual(compact.count(handler), 1)

    def test_real_generated_target_and_idempotence(self):
        result = installer.apply(self.ios)
        self.assertFalse(result["purchases_enabled"])
        self.assertFalse(result["entitlements_granted"])
        self.assertTrue(result["system_locale_snapshot_installed"])
        self.assertTrue(result["app_store_update_provider_installed"])
        source = self.view.read_text()
        self.assertIn("VQStoreKitBridgeViewController()", source)
        self.assertIn("bridge?.registerPluginInstance(ViralQuizStoreKitPlugin())", source)
        self.assertIn(installer.LOCALE.read_text().strip(), source)
        self.assertIn(installer.UPDATES.read_text().strip(), source)
        self.assertEqual(source.count("bridge?.registerPluginInstance(ViralQuizUpdatesPlugin())"), 1)
        self.assertEqual(source.count("enum VQLocaleSnapshot"), 1)
        self.assertLess(source.index("VQLocaleSnapshot.install(on: configuration.userContentController)"),
                        source.index("return super.webView(with: frame, configuration: configuration)"))
        self.assertEqual(source.count(installer.MARKER), 1)
        wrapper = self.app.read_text()
        self.assert_safe_wrapper(wrapper)
        installer.apply(self.ios)
        self.assertEqual(self.view.read_text(), source)
        self.assertEqual(self.app.read_text(), wrapper)

    def test_wrapper_plan_is_read_only_and_requires_installed_form_when_requested(self):
        target, updated = installer.plan_app_wrapper(self.ios)
        self.assertEqual(target, self.app)
        self.assertEqual(self.app.read_text(), APP_TEMPLATE)
        self.assertEqual(self.view.read_text(), TEMPLATE)
        self.assert_safe_wrapper(updated)
        with self.assertRaises(ValueError):
            installer.plan_app_wrapper(self.ios, require_installed=True)
        self.assertEqual(self.app.read_text(), APP_TEMPLATE)
        installer.apply(self.ios)
        target, updated = installer.plan_app_wrapper(self.ios, require_installed=True)
        self.assertEqual(target, self.app)
        self.assertEqual(updated, self.app.read_text())

    def test_invalid_app_template_stops_before_bridge_write(self):
        variants = {
            "missing": None,
            "wrong_view": APP_TEMPLATE.replace("CapacitorView()", "OtherAppView()"),
            "changed_safe_area": APP_TEMPLATE.replace(".ignoresSafeArea()", ".ignoresSafeArea(.all)"),
            "duplicate_template": APP_TEMPLATE + APP_TEMPLATE,
        }
        for name, value in variants.items():
            with self.subTest(name=name):
                self.view.write_text(TEMPLATE)
                if value is None:
                    self.app.unlink(missing_ok=True)
                else:
                    self.app.write_text(value)
                with self.assertRaises(ValueError):
                    installer.apply(self.ios)
                self.assertEqual(self.view.read_text(), TEMPLATE)
                if value is None:
                    self.assertFalse(self.app.exists())
                else:
                    self.assertEqual(self.app.read_text(), value)

    def test_symlinked_app_target_stops_before_bridge_write(self):
        unrelated = self.ios / "unrelated-app.swift"
        unrelated.write_text(APP_TEMPLATE)
        self.app.unlink()
        self.app.symlink_to(unrelated)
        with self.assertRaises(ValueError):
            installer.apply(self.ios)
        self.assertTrue(self.app.is_symlink())
        self.assertEqual(unrelated.read_text(), APP_TEMPLATE)
        self.assertEqual(self.view.read_text(), TEMPLATE)

    def test_symlinked_bridge_target_leaves_app_wrapper_unchanged(self):
        unrelated = self.ios / "unrelated-bridge.swift"
        unrelated.write_text(TEMPLATE)
        self.view.unlink()
        self.view.symlink_to(unrelated)
        with self.assertRaises(ValueError):
            installer.apply(self.ios)
        self.assertTrue(self.view.is_symlink())
        self.assertEqual(unrelated.read_text(), TEMPLATE)
        self.assertEqual(self.app.read_text(), APP_TEMPLATE)

    def test_tampered_installed_wrapper_is_not_overwritten(self):
        installer.apply(self.ios)
        before = self.app.read_text().replace(".horizontal", ".all", 1)
        self.app.write_text(before)
        # A valid, still-pristine bridge must not be installed before the
        # already-patched app wrapper has passed its integrity check.
        self.view.write_text(TEMPLATE)
        with self.assertRaises(ValueError):
            installer.apply(self.ios)
        self.assertEqual(self.app.read_text(), before)
        self.assertEqual(self.view.read_text(), TEMPLATE)

    def test_return_form_and_unrecognized_template(self):
        self.view.write_text(TEMPLATE.replace("        CAPBridgeViewController()",
                                              "        return CAPBridgeViewController()"))
        installer.apply(self.ios)
        self.assertIn("return VQStoreKitBridgeViewController()", self.view.read_text())
        self.view.write_text(TEMPLATE.replace("CAPBridgeViewController()", "CustomController()"))
        before = self.view.read_text()
        wrapper_before = self.app.read_text()
        with self.assertRaisesRegex(ValueError, "Unexpected Capacitor"):
            installer.apply(self.ios)
        self.assertEqual(self.view.read_text(), before)
        self.assertEqual(self.app.read_text(), wrapper_before)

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
        bridge_before = self.view.read_text()
        self.app.write_text(APP_TEMPLATE)
        with self.assertRaisesRegex(ValueError, "source differs"):
            installer.apply(self.ios)
        self.assertEqual(self.view.read_text(), bridge_before)
        self.assertEqual(self.app.read_text(), APP_TEMPLATE)


if __name__ == "__main__":
    unittest.main()
