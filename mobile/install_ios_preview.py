"""Configure the generated iOS simulator project without signing or accounts."""
from pathlib import Path
import argparse
import json
import plistlib

import install_storekit

ROOT = Path(__file__).resolve().parent
START = "// BEGIN VQ SIMULATOR PUBLIC SMOKE"
END = "// END VQ SIMULATOR PUBLIC SMOKE"
ORIGINAL = "        bridge?.registerPluginInstance(ViralQuizStoreKitPlugin())"
HOOK = ORIGINAL + "\n#if DEBUG && targetEnvironment(simulator)\n        VQSimulatorSmoke.start(self)\n#endif"


def apply(ios: Path) -> dict:
    ios = ios.resolve()
    config = ios / "App/App/capacitor.config.json"
    settings = json.loads(config.read_text())
    server = settings.setdefault("server", {})
    if "url" in server or server.get("allowNavigation", []) != []:
        raise ValueError("Remote live reload or navigation allowlists are not allowed in the preview")
    view = ios / "App/App/CapacitorView.swift"
    smoke = (ROOT / "native/ios/ViralQuizSimulatorSmoke.swift").read_text().strip()
    existing = view.read_text()
    if START in existing:
        before, _, tail = existing.partition(START)
        body, _, after = tail.partition(END)
        plugin = before.partition(install_storekit.MARKER)[2].partition(install_storekit.END)[0].strip()
        if (existing.count(START) != 1 or existing.count(END) != 1 or body.strip() != smoke or
            after.strip() or plugin.replace(HOOK, ORIGINAL).strip() != install_storekit.PLUGIN.read_text().strip()):
            raise ValueError("Existing simulator observer differs; use a fresh checkout")
    else:
        install_storekit.apply(ios)
        source = view.read_text()
        if source.count(ORIGINAL) != 1:
            raise ValueError("Unexpected native bridge registration")
        view.write_text(source.replace(ORIGINAL, HOOK) + "\n" + START + "\n" + smoke + "\n" + END + "\n")
    info = ios / "App/App/Info.plist"
    data = plistlib.loads(info.read_bytes())
    data["UIStatusBarStyle"] = "UIStatusBarStyleLightContent"
    data["UIUserInterfaceStyle"] = "Dark"
    data["CFBundleLocalizations"] = ["en", "zh-CN", "es", "pt-BR", "ja", "de", "fr"]
    data["UIFileSharingEnabled"] = False
    info.write_bytes(plistlib.dumps(data, sort_keys=False))
    server.update(iosScheme="capacitor", hostname="localhost")
    config.write_text(json.dumps(settings, indent=2) + "\n")
    return {"ios_preview_configured": True, "purchases_enabled": False,
            "signing_configured": False, "store_submission_ready": False}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--ios", type=Path, default=ROOT / "ios")
    print(apply(parser.parse_args().ios))
