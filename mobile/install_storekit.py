"""Register StoreKit 2 in the generated Capacitor 9 SwiftUI preview.

Append to the existing Xcode-target source file, rather than editing the
generated project or signing settings. Fail closed if the template changes.
"""
from pathlib import Path
import argparse
import re

ROOT = Path(__file__).resolve().parent
PLUGIN = ROOT / "native/ios/ViralQuizStoreKitPlugin.swift"
MARKER = "// BEGIN VQ STOREKIT2 GENERATED BRIDGE"
END = "// END VQ STOREKIT2 GENERATED BRIDGE"
ANCHOR = re.compile(r"(?m)^([ \t]*)(?:return[ \t]+)?CAPBridgeViewController\(\)[ \t]*$")


def apply(ios: Path):
    target = ios.resolve() / "App/App/CapacitorView.swift"
    if not target.is_file() or target.is_symlink():
        raise ValueError("Expected Capacitor 9 SwiftUI bridge view")
    raw = target.read_text(encoding="utf-8")
    plugin = PLUGIN.read_text(encoding="utf-8").strip()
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
        target.write_text(updated.rstrip() + "\n\n" + MARKER + "\n" +
                          plugin + "\n" + END + "\n", encoding="utf-8")
    return {"storekit2_bridge_installed": True, "purchases_enabled": False,
            "entitlements_granted": False, "store_submission_ready": False}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--ios", type=Path, default=ROOT / "ios")
    print(apply(parser.parse_args().ios))
