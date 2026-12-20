"""Canonical brand metadata gate. app-names.json is the only editable name table.

Run python brand_names.py --sync to derive runtime/manifest/store title fields,
then python brand_names.py --check before release. Store descriptions remain
independent translated editorial copy. --play-snapshot verifies actual Console
titles read back by an authorized operator; source drafts are NOT live evidence.
"""
import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PLAY = {"en":"en-US","zh-CN":"zh-CN","zh-TW":"zh-TW","es":"es-ES",
        "pt-BR":"pt-BR","de":"de-DE","fr":"fr-FR","ja":"ja-JP","ko":"ko-KR","id":"id"}
APPLE = {"en":"en-US","zh-CN":"zh-Hans","zh-TW":"zh-Hant","es":"es-ES",
         "pt-BR":"pt-BR","de":"de-DE","fr":"fr-FR","ja":"ja","ko":"ko","id":"id"}
EMBED = re.compile(r"const appNames=Object\.freeze\((\{[^\n]+\})\);")

def read(root, path):
    return json.loads((root / path).read_text(encoding="utf-8"))

def encoded(data):
    return json.dumps(data, ensure_ascii=False, indent=2) + "\n"

def catalog(root=ROOT):
    names = read(root, "app-names.json")
    locales = read(root, "localization/ui-readiness.json")["supported"]
    if set(names) != set(PLAY) or set(names) != set(locales):
        raise ValueError("Brand catalog must cover exactly the ten supported languages")
    for locale, title in names.items():
        if (not isinstance(title, str) or title != title.strip() or not title.isprintable()
                or not 1 <= len(title.encode("utf-16-le")) // 2 <= 30
                or not re.match(r"^ViralQuiz\s*[:：]\s*\S", title)
                or re.search(r"\bAI\b", title)):
            raise ValueError(f"Invalid localized Play title for {locale}: {title!r}")
    if len(set(names.values())) != len(names):
        raise ValueError("Each language needs a distinct localized title")
    return names

def expected_mirrors(root, names):
    """Return expected derived contents without rewriting editorial descriptions."""
    script = (root / "i18n.js").read_text(encoding="utf-8")
    if len(EMBED.findall(script)) != 1:
        raise ValueError("Missing or ambiguous embedded brand mapping")
    yield "i18n.js", EMBED.sub(lambda _: "const appNames=Object.freeze(" +
        json.dumps(names, ensure_ascii=False) + ");", script)
    manifest = read(root, "manifest.webmanifest")
    manifest.update(name=names["en"], short_name=names["en"],
                    name_localized=names, short_name_localized=names)
    yield "manifest.webmanifest", encoded(manifest)
    config = read(root, "mobile/capacitor.config.json")
    config["appName"] = names["en"]
    yield "mobile/capacitor.config.json", encoded(config)
    for file, tags, field in (("listings.json", PLAY, "title"),
                              ("ios-app-store-draft.json", APPLE, "name")):
        path = "mobile/store-listing/" + file
        draft = read(root, path)
        titles = {tag:names[locale] for locale,tag in tags.items()}
        if not set(draft["listings"]).issubset(titles) or (
                tags is PLAY and set(draft["listings"]) != set(titles)):
            raise ValueError(f"Unexpected or incomplete localized listings: {file}")
        draft["localized_name_candidates"] = titles
        for tag, item in draft["listings"].items():
            item[field] = titles[tag]
            if tags is PLAY:
                for key, limit in (("short_description", 80), ("full_description", 4000)):
                    body = item.get(key)
                    if not isinstance(body, str) or not body.strip() or len(body.encode("utf-16-le"))//2 > limit:
                        raise ValueError(f"Invalid {key} for {tag}")
                if "admin@playviralquiz.com" not in item["full_description"]:
                    raise ValueError(f"Missing current support contact for {tag}")
        yield path, encoded(draft)

def check(root=ROOT, *, sync=False, play_snapshot=None):
    names = catalog(root)
    wanted = {tag:names[locale] for locale,tag in PLAY.items()}
    snapshot = read(root, "localization/play-title-snapshot.json")
    if snapshot.get("application_id") != "com.playviralquiz.mobile" or snapshot.get("titles") != wanted:
        raise ValueError("Play Console title readback differs from the canonical catalog; reconcile the actual store before release")
    expected = list(expected_mirrors(root, names))
    bad = [p for p, data in expected if (root / p).read_text(encoding="utf-8") != data]
    if bad and not sync:
        raise ValueError("Brand mirror drift; run python brand_names.py --sync: " + ", ".join(bad))
    if sync:
        for path, data in expected:
            if path in bad:
                (root / path).write_text(data, encoding="utf-8")
    if play_snapshot is not None:
        actual = json.loads(Path(play_snapshot).read_text(encoding="utf-8"))
        if actual != wanted:
            raise ValueError("Actual Play Console titles differ from the canonical ten-language catalog")
    return names

if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    group = cli.add_mutually_exclusive_group(required=True)
    group.add_argument("--sync", action="store_true")
    group.add_argument("--check", action="store_true")
    cli.add_argument("--play-snapshot", type=Path)
    args = cli.parse_args()
    check(sync=args.sync, play_snapshot=args.play_snapshot)
    print("Brand gate passed: 10 locales, runtime, manifest, Android config, store drafts and recorded Play readback" +
          (" and actual Play titles" if args.play_snapshot else " (live Play not checked)"))
