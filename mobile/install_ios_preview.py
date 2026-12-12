"""Configure the generated iOS simulator project without signing or accounts."""
from pathlib import Path
import argparse
import json
import plistlib

import brand_assets
import install_storekit

ROOT = Path(__file__).resolve().parent
START = "// BEGIN VQ SIMULATOR PUBLIC SMOKE"
END = "// END VQ SIMULATOR PUBLIC SMOKE"
ORIGINAL = "        bridge?.registerPluginInstance(ViralQuizStoreKitPlugin())"
HOOK = ORIGINAL + "\n#if DEBUG && targetEnvironment(simulator)\n        VQSimulatorSmoke.start(self)\n#endif"


def apply(ios: Path) -> dict:
    ios = ios.resolve()
    icon = brand_assets.reviewed_icon()
    brand_assets.icon_destination(ios)
    config = ios / "App/App/capacitor.config.json"
    view = ios / "App/App/CapacitorView.swift"
    info = ios / "App/App/Info.plist"
    if any(not path.is_file() or path.is_symlink() or not path.resolve().is_relative_to(ios)
           for path in (config, view, info)):
        raise ValueError("Expected local generated iOS preview files")
    settings = json.loads(config.read_text())
    server = settings.setdefault("server", {})
    if "url" in server or server.get("allowNavigation", []) != []:
        raise ValueError("Remote live reload or navigation allowlists are not allowed in the preview")
    smoke = (ROOT / "native/ios/ViralQuizSimulatorSmoke.swift").read_text().strip()
    existing = view.read_text()
    install_storekit.plan_app_wrapper(ios, require_installed=START in existing)
    data = plistlib.loads(info.read_bytes())
    if START in existing:
        before, _, tail = existing.partition(START)
        body, _, after = tail.partition(END)
        plugin = before.partition(install_storekit.MARKER)[2].partition(install_storekit.END)[0].strip()
        if (existing.count(START) != 1 or existing.count(END) != 1 or body.strip() != smoke or
            existing.count(HOOK) != 1 or existing.count(install_storekit.MARKER) != 1 or
            existing.count(install_storekit.END) != 1 or
            before.partition(install_storekit.MARKER)[0].count("VQStoreKitBridgeViewController()") != 1 or
            after.strip() or plugin.replace(HOOK, ORIGINAL).strip() != install_storekit.PLUGIN.read_text().strip()):
            raise ValueError("Existing simulator observer differs; use a fresh checkout")
    else:
        # Check the effective prepared bridge before the common installer writes
        # either target. A colliding comment must not cause a late hook failure.
        effective_anchors = existing.count(ORIGINAL)
        if install_storekit.MARKER not in existing:
            effective_anchors += install_storekit.PLUGIN.read_text().count(ORIGINAL)
        if effective_anchors != 1:
            raise ValueError("Unexpected native bridge registration")
        install_storekit.apply(ios)
        source = view.read_text()
        if source.count(ORIGINAL) != 1:
            raise ValueError("Unexpected native bridge registration")
        view.write_text(source.replace(ORIGINAL, HOOK) + "\n" + START + "\n" + smoke + "\n" + END + "\n")
    data["UIStatusBarStyle"] = "UIStatusBarStyleLightContent"
    data["UIUserInterfaceStyle"] = "Dark"
    data["CFBundleLocalizations"] = ["en", "zh-CN", "es", "pt-BR", "ja", "de", "fr"]
    data["UIFileSharingEnabled"] = False
    info.write_bytes(plistlib.dumps(data, sort_keys=False))
    server.update(iosScheme="capacitor", hostname="localhost")
    config.write_text(json.dumps(settings, indent=2) + "\n")
    brand_assets.install_icon(ios)
    return {"ios_preview_configured": True, "purchases_enabled": False,
            "app_icon_sha256": icon["sha256"],
            "signing_configured": False, "store_submission_ready": False}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--ios", type=Path, default=ROOT / "ios")
    print(apply(parser.parse_args().ios))
