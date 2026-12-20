"""Independent offline fixtures for generated Xcode projects and compiled localized resources."""
from pathlib import Path
import json
import plistlib


def project(ios):
    path = ios / "App/App.xcodeproj/project.pbxproj"
    path.parent.mkdir()
    path.write_text("""/* End PBXBuildFile section */
/* End PBXFileReference section */
/* End PBXVariantGroup section */
\t\t\t\t504EC3131FED79650016851F /* Info.plist */,
\t\t\t\t504EC30F1FED79650016851F /* Assets.xcassets in Resources */,
\t\t\t\tBase,
""")
    return path


def names():
    source = json.loads((Path(__file__).resolve().parents[1] / "app-names.json").read_text())
    source["zh-Hans"] = source.pop("zh-CN")
    source["zh-Hant"] = source.pop("zh-TW")
    return source


def compiled(app):
    catalog = names()
    path = app / "Info.plist"
    info = plistlib.loads(path.read_bytes())
    info.update(CFBundleDisplayName=catalog["en"], CFBundleName=catalog["en"],
                CFBundleLocalizations=list(catalog), CFBundleDevelopmentRegion="en")
    path.write_bytes(plistlib.dumps(info))
    for tag, name in catalog.items():
        target = app / (tag + ".lproj") / "InfoPlist.strings"
        target.parent.mkdir()
        target.write_bytes(plistlib.dumps({"CFBundleDisplayName": name, "CFBundleName": name},
                                         fmt=plistlib.FMT_BINARY))
    return info
