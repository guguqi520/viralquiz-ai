"""Install localised iOS names into the generated Capacitor project and verify its built product."""
from pathlib import Path
import json
import plistlib
import re

ROOT = Path(__file__).resolve().parents[1]
APPLE_TAGS = {"zh-CN": "zh-Hans", "zh-TW": "zh-Hant"}
KEYS = ("CFBundleDisplayName", "CFBundleName")


def catalog():
    names = json.loads((ROOT / "app-names.json").read_text(encoding="utf-8"))
    locales = json.loads((ROOT / "localization/ui-readiness.json").read_text())["supported"]
    if (set(names) != set(locales) or names.get("en") != json.loads((ROOT / "mobile/capacitor.config.json").read_text())["appName"] or
            any(not re.fullmatch(r"[a-z]{2}(-[A-Z]{2})?", code) or
                not isinstance(name, str) or not name.strip() or not name.isprintable() or
                re.search(r"\bAI\b", name, re.I) for code, name in names.items())):
        raise ValueError("Unexpected localized app names")
    return {APPLE_TAGS.get(code, code): names[code] for code in locales}


def strings(name):
    return "".join(f'"{key}" = {json.dumps(name, ensure_ascii=False)};\n' for key in KEYS)


def project_with_resources(source, locales):
    # The pinned Capacitor SPM template has one App group and one Resources phase.
    # One variant group in that phase keeps each translation in its own .lproj.
    group = "FA003A0B21CF4184ACC00000"
    build = "FA003A0B21CF4184ACC00001"
    refs, children, regions = [], [], []
    for index, locale in enumerate(locales, 2):
        ref = f"FA003A0B21CF4184ACC0{index:04X}"
        refs.append(f'\t\t{ref} /* {locale} */ = {{isa = PBXFileReference; lastKnownFileType = text.plist.strings; '
                    f'name = "{locale}"; path = "{locale}.lproj/InfoPlist.strings"; sourceTree = "<group>"; }};')
        children.append(f"\t\t\t\t{ref} /* {locale} */,")
        if locale != "en":
            regions.append(f'\t\t\t\t"{locale}",')
    edits = {
        "/* End PBXBuildFile section */":
            f"\t\t{build} /* InfoPlist.strings in Resources */ = {{isa = PBXBuildFile; fileRef = {group} /* InfoPlist.strings */; }};",
        "/* End PBXFileReference section */": "\n".join(refs),
        "/* End PBXVariantGroup section */":
            f"\t\t{group} /* InfoPlist.strings */ = {{\n\t\t\tisa = PBXVariantGroup;\n\t\t\tchildren = (\n"
            + "\n".join(children) + '\n\t\t\t);\n\t\t\tname = InfoPlist.strings;\n\t\t\tsourceTree = "<group>";\n\t\t};',
        "\t\t\t\t504EC3131FED79650016851F /* Info.plist */,": f"\t\t\t\t{group} /* InfoPlist.strings */,",
        "\t\t\t\t504EC30F1FED79650016851F /* Assets.xcassets in Resources */,":
            f"\t\t\t\t{build} /* InfoPlist.strings in Resources */,",
        "\t\t\t\tBase,": "\n".join(regions),
    }
    installed = "InfoPlist.strings" in source
    for anchor, addition in edits.items():
        expected = addition + "\n" + anchor
        if source.count(anchor) != 1 or (installed and source.count(expected) != 1):
            raise ValueError("Unexpected localized resource configuration in generated iOS project")
        if not installed:
            source = source.replace(anchor, expected)
    return source


def plan(ios, info):
    app = ios / "App/App"
    project = ios / "App/App.xcodeproj/project.pbxproj"
    if (project.is_symlink() or project.parent.is_symlink() or not project.is_file()
            or not project.resolve().is_relative_to(ios) or app.is_symlink()):
        raise ValueError("Expected a local generated iOS project")
    names = catalog()
    files = {project: project_with_resources(project.read_text(), names)}
    for locale, name in names.items():
        path = app / (locale + ".lproj") / "InfoPlist.strings"
        if (path.is_symlink() or path.parent.is_symlink() or not path.resolve().is_relative_to(app.resolve())
                or (path.parent.exists() and not path.parent.is_dir())
                or (path.exists() and (not path.is_file() or path.read_text() != strings(name)))):
            raise ValueError("Unexpected iOS localization destination")
        files[path] = strings(name)
    info.update(CFBundleDevelopmentRegion="en", CFBundleLocalizations=list(names),
                CFBundleDisplayName=names["en"], CFBundleName=names["en"])
    return files


def write(files):
    for path, text in files.items():
        path.parent.mkdir(exist_ok=True)
        path.write_text(text, encoding="utf-8")


def verify(app, info):
    names = catalog()
    if (set(info.get("CFBundleLocalizations", [])) != set(names) or
            info.get("CFBundleDevelopmentRegion") != "en" or any(info.get(key) != names["en"] for key in KEYS)):
        raise ValueError("Unexpected default app name or locale declarations")
    for locale, name in names.items():
        path = app / (locale + ".lproj") / "InfoPlist.strings"
        if path.is_symlink() or path.parent.is_symlink() or not path.is_file():
            raise ValueError(f"Missing localized app name for {locale}")
        raw = path.read_bytes()
        if raw.startswith((b"bplist", b"<?xml")):
            valid = plistlib.loads(raw) == dict.fromkeys(KEYS, name)
        else:
            encoding = "utf-16" if raw.startswith((b"\xff\xfe", b"\xfe\xff")) else "utf-8-sig"
            valid = raw.decode(encoding).strip() == strings(name).strip()
        if not valid:
            raise ValueError(f"Unexpected localized app name for {locale}")
    return names
