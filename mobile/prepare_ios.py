"""Create a purchase-disabled iOS preview from the current shared public bundle.

Android preparation and its output are unchanged. Only this fresh destination
receives the iOS runtime/copy and custom-scheme routing adaptations.
Both platforms use the same illustrated app shell and navigation assets.
"""
from pathlib import Path
import json
from html import escape
import subprocess
import shutil

import prepare_app

ROOT = Path(__file__).resolve().parent
IOS = ROOT / "native/ios"
LOCALES = tuple(json.loads((ROOT.parent / "localization/ui-readiness.json").read_text())["supported"])


def prepare(destination: Path | None = None) -> dict:
    destination = (destination or ROOT / "www").resolve()
    status = prepare_app.prepare(destination)
    for name in ("community.html", "community.js", "community-copy.js", "community.css"):
        shutil.copyfile(ROOT.parent / name, destination / name)
    community_page = destination / "community.html"
    community_page.write_text(prepare_app.inject_native_page(community_page.read_text(), "community.html"))
    source = subprocess.check_output(["node", "-e", """
const native=require(process.argv[1]).catalog;
global.VQNativeMessages=native;
const extra=require(process.argv[3]);
process.stdout.write(JSON.stringify({native,pages:require(process.argv[2]),iosPreview:extra.catalogs.iosPreview}));
""", str(ROOT / "native/web/native-messages.js"), str(ROOT / "native/web/native-privacy.js"), str(ROOT.parent / "i18n-new-locales.js")], text=True)
    catalog = json.loads(source)
    overrides = json.loads((IOS / "preview-copy.json").read_text())
    overrides.update(catalog.pop("iosPreview"))
    if set(overrides) != set(LOCALES):
        raise ValueError("Incomplete iOS locale overrides")
    accounts = {}
    for locale in LOCALES:
        row = overrides[locale]
        if set(row) != {"intro", "unavailable", "billingTitle", "billingTerms", "manage", "privacy", "renewalBody"}:
            raise ValueError("Unexpected iOS copy fields")
        if any(not isinstance(value, str) or not value.strip() for value in row.values()):
            raise ValueError("Empty iOS copy")
        native = catalog["native"][locale]
        for key in ("intro", "unavailable", "billingTitle", "billingTerms", "manage"):
            native[key] = row[key]
        for key in ("loading", "restoring", "buy", "renewal", "passTerms"):
            native[key] = row["unavailable"]
        if "Google" in json.dumps(native, ensure_ascii=False):
            raise ValueError("Google purchase copy remains in iOS catalog")
        # iOS uses tab-scoped auth, not Android's encrypted session vault or
        # cross-page presentation cache. Preserve the earlier i18n-pages copy.
        for key in ("privacy_020", "privacy_020_text"):
            catalog["pages"][locale].pop(key, None)
        catalog["pages"][locale]["privacy_018"] = row["privacy"]
        catalog["pages"][locale]["privacy_018_text"] = row["privacy"]
        catalog["pages"][locale]["privacy_026"] = row["billingTitle"]
        catalog["pages"][locale]["privacy_027"] = row["billingTerms"]
        catalog["pages"][locale]["privacy_025"] = (
            '<a href="premium-billing-terms.html">' + escape(native["billingTitle"]) + '</a> · '
            '<a href="account-deletion.html">' + escape(native["deleteAccount"]) + '</a> · '
            '<a href="contact.html">' + escape(native["support"]) + '</a>')
        accounts[locale] = {"renewalBody": row["renewalBody"]}
    (destination / "native-messages.js").write_text(
        "(function(root){'use strict';const catalog=" + json.dumps(catalog["native"], ensure_ascii=False) +
        ";root.VQLocale?.register('native',catalog);root.VQNativeMessages=Object.freeze(catalog);})(window);\n")
    (destination / "native-privacy.js").write_text(
        "(function(root){'use strict';root.VQLocale?.register('pages'," + json.dumps(catalog["pages"], ensure_ascii=False) +
        ");root.VQLocale?.register('account'," + json.dumps(accounts, ensure_ascii=False) + ");})(window);\n")
    shutil.copyfile(IOS / "preview-runtime.js", destination / "native-runtime.js")
    shutil.copyfile(IOS / "preview-plans.js", destination / "native-plans.js")
    shutil.copyfile(IOS / "preview-home.css", destination / "ios-home.css")
    for name in ("discovery.js", "discovery-copy.js", "discovery.css"):
        shutil.copyfile(IOS / name, destination / ("ios-" + name))
    shutil.copyfile(IOS / "community-entry.js", destination / "ios-community-entry.js")
    (destination / "native-billing.js").unlink()
    for page in destination.glob("*.html"):
        text = page.read_text().replace('<script src="native-billing.js"></script>', "")
        if page.name == "index.html":
            stylesheet = '<link rel="stylesheet" href="native-app.css">'
            text = prepare_app.replace_once(
                text, stylesheet, stylesheet + '<link rel="stylesheet" href="ios-home.css">',
                "iOS homepage scroll policy")
        if page.name in {"index.html", "premium-curriculum.html"}:
            text = prepare_app.replace_once(
                text, '</head>', '<link rel="stylesheet" href="ios-discovery.css"></head>',
                page.name + " iOS learning presentation")
            shell = '<script defer src="native-shell.js"></script>'
            text = prepare_app.replace_once(
                text, shell, shell + '<script defer src="ios-discovery-copy.js"></script>'
                '<script defer src="ios-discovery.js"></script>',
                page.name + " iOS learning discovery")
        if page.name in {"index.html", "member-login.html", "contact.html", "free-library.html"}:
            text = prepare_app.replace_once(
                text, '</head>', '<link rel="stylesheet" href="community.css"></head>',
                page.name + " iOS community presentation")
            shell = '<script defer src="ios-discovery.js"></script>' if page.name == "index.html" else '<script defer src="native-shell.js"></script>'
            text = prepare_app.replace_once(
                text, shell, shell + '<script defer src="community-copy.js"></script>'
                '<script defer src="ios-community-entry.js"></script>',
                page.name + " iOS community links")
        text = text.replace("https://play.google.com/store/account/subscriptions?package=com.playviralquiz.mobile", "premium-billing-terms.html")
        text = text.replace('<p data-native="renewal"></p>', '').replace('<p data-native="passTerms"></p>', '')
        if page.name == "premium-billing-terms.html":
            text = text.replace('<p><a href="premium-billing-terms.html" data-native="manage"></a></p>', '')
        page.write_text(text)
    # Custom schemes have inconsistent URL.origin serialization across engines.
    # Compare exact scheme, host and port instead of accepting null origins.
    player = destination / "player-client.js"
    before = 'const url=new URL(value,location.origin+"/");\n   if(url.origin!==location.origin||url.username||url.password)return null;'
    after = 'const base=new URL(location.href),url=new URL(value,base);\n   if(url.protocol!==base.protocol||url.hostname!==base.hostname||url.port!==base.port||url.username||url.password)return null;'
    player.write_text(prepare_app.replace_once(player.read_text(), before, after, "iOS account continuation origin"))
    locale_file = destination / "i18n.js"
    before = 'if(!["http:","https:"].includes(target.protocol)||target.origin!==root.location.origin'
    after = 'const local=new URL(root.location.href);\n  if(target.protocol!==local.protocol||target.hostname!==local.hostname||target.port!==local.port'
    locale_file.write_text(prepare_app.replace_once(locale_file.read_text(), before, after, "iOS locale route origin"))
    status.update(status="IOS_SIMULATOR_PREVIEW_GATED", native_billing="apple_storekit2_catalog_only", paid_access_enabled=False,
                  platform="ios", expected_origin="capacitor://localhost", authenticated_acceptance=False)
    (destination / "native-build.json").write_text(json.dumps(status, sort_keys=True, indent=2) + "\n")
    return status


if __name__ == "__main__":
    print(prepare())
