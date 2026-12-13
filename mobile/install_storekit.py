"""Register StoreKit 2 in the generated Capacitor 9 SwiftUI preview.

Append to the existing Xcode-target source file, rather than editing the
generated project or signing settings. Fail closed if the template changes.
"""
from pathlib import Path
import argparse
import re

ROOT = Path(__file__).resolve().parent
PLUGIN = ROOT / "native/ios/ViralQuizStoreKitPlugin.swift"
REMINDERS = ROOT / "native/ios/ViralQuizRemindersPlugin.swift"
LOCALE = ROOT / "native/ios/ViralQuizLocaleSnapshot.swift"
UPDATES = ROOT / "native/ios/ViralQuizUpdatesPlugin.swift"
MARKER = "// BEGIN VQ STOREKIT2 GENERATED BRIDGE"
END = "// END VQ STOREKIT2 GENERATED BRIDGE"
ANCHOR = re.compile(r"(?m)^([ \t]*)(?:return[ \t]+)?CAPBridgeViewController\(\)[ \t]*$")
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
# Native container owns vertical safe areas; the shared web layout is unchanged.
# The background alone fills the newly exposed system areas with the shell's
# existing #0c1020 colour, avoiding the hosting view's default background.
SAFE_APP_TEMPLATE = APP_TEMPLATE.replace("                .ignoresSafeArea()", """                .ignoresSafeArea(.container, edges: .horizontal)
                .ignoresSafeArea(.keyboard)
                .background(Color(red: 12.0 / 255.0, green: 16.0 / 255.0, blue: 32.0 / 255.0).ignoresSafeArea())""")


def plugin_source() -> str:
    return "\n\n".join(source.read_text(encoding="utf-8").strip() for source in (PLUGIN, REMINDERS, LOCALE, UPDATES))


def plan_app_wrapper(ios: Path, require_installed: bool = False) -> tuple[Path, str]:
    """Validate the pinned template without changing either generated target."""
    ios = ios.resolve()
    target = ios / "App/App/App.swift"
    if not target.is_file() or target.is_symlink() or not target.resolve().is_relative_to(ios):
        raise ValueError("Expected a local Capacitor 9 SwiftUI app wrapper")
    current = target.read_text(encoding="utf-8")
    allowed = (SAFE_APP_TEMPLATE.strip(),) if require_installed else (APP_TEMPLATE.strip(), SAFE_APP_TEMPLATE.strip())
    if current.strip() not in allowed:
        raise ValueError("Unexpected Capacitor app safe-area wrapper; regenerate the iOS project")
    return target, current if current.strip() == SAFE_APP_TEMPLATE.strip() else SAFE_APP_TEMPLATE


def apply(ios: Path):
    # Both source files are validated before either is mutated.
    wrapper, wrapper_source = plan_app_wrapper(ios)
    target = ios.resolve() / "App/App/CapacitorView.swift"
    if not target.is_file() or target.is_symlink() or not target.resolve().is_relative_to(ios.resolve()):
        raise ValueError("Expected Capacitor 9 SwiftUI bridge view")
    raw = target.read_text(encoding="utf-8")
    updated_source = raw
    plugin = plugin_source()
    if MARKER in raw:
        if raw.count(MARKER) != 1 or raw.count(END) != 1:
            raise ValueError("Ambiguous generated StoreKit bridge")
        before, _, tail = raw.partition(MARKER)
        old, _, after = tail.partition(END)
        if old.strip() != plugin or after.strip():
            raise ValueError("Existing StoreKit source differs; regenerate preview")
        if before.count("VQStoreKitBridgeViewController()") != 1:
            raise ValueError("Missing SwiftUI StoreKit bridge registration")
    else:
        if ("struct CapacitorView" not in raw or
            "UIViewControllerRepresentable" not in raw or
            "makeUIViewController" not in raw or
            "VQStoreKitBridgeViewController" in raw or END in raw or
            len(ANCHOR.findall(raw)) != 1):
            raise ValueError("Unexpected Capacitor 9 bridge template")
        updated = ANCHOR.sub(
            lambda m: m.group(0).replace("CAPBridgeViewController()", "VQStoreKitBridgeViewController()"),
            raw, count=1)
        updated_source = updated.rstrip() + "\n\n" + MARKER + "\n" + plugin + "\n" + END + "\n"
    if updated_source != raw:
        target.write_text(updated_source, encoding="utf-8")
    if wrapper.read_text(encoding="utf-8") != wrapper_source:
        wrapper.write_text(wrapper_source, encoding="utf-8")
    return {"storekit2_bridge_installed": True, "purchases_enabled": False,
            "local_reminders_installed": True,
            "system_locale_snapshot_installed": True,
            "app_store_update_provider_installed": True,
            "entitlements_granted": False, "store_submission_ready": False,
            "native_safe_area_policy": "container_vertical_keyboard_ignored"}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--ios", type=Path, default=ROOT / "ios")
    print(apply(parser.parse_args().ios))
