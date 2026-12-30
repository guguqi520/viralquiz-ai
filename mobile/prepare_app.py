"""Build the Android web bundle from the reviewed public game assets.

Native-specific pages replace web payment entry points. This preparation step
never signs, submits, charges, or grants access. Store submission remains gated
until actual Play catalog, signing, receipts, lifecycle and device checks pass.
"""
from pathlib import Path
import json
import re
import subprocess
import tempfile
import sys
import shutil

ROOT = Path(__file__).resolve().parents[1]
MOBILE = Path(__file__).resolve().parent
NATIVE = MOBILE / "native/web"
sys.path.insert(0, str(ROOT))
import build_site
from mobile import adapt_age_signals, adapt_age_free, adapt_age_minigames, adapt_android_sound

# Public website administration, test consoles and website checkout paths are
# deliberately absent from the Android package. No private bank enters it.
EXCLUDE = {
    "general-test-console.html", "general-test-console.js",
    "general-three-day-test-checkout.js", "general-subscription-test-checkout.js",
    "general-sandbox-sample.js", "premium-test.html", "premium-test.js",
    "general-live-plans.js", "general-plan-lifecycle.js", "general-plans.json",
    "live-first-money-pilot.html", "live-first-money-pilot.js",
    "monetization-config.json", "web-advertising.js", "web-ads-privacy.js", "premium-editor.html", "premium-editor.js", "feedback-inbox.js",
    "player-insights.html", "player-insights.js", "player-insights.css",
    "admin.html", "admin.js", "admin.css",
    "premium-preview.html", "sponsor.html",
    "share-adult.html", "ads.txt", "CNAME", "robots.txt", "sitemap.xml",
    "pwa-install.js",
    # The web guides and anonymous rounds have no native destinations.
    "guest-entry.js", "guest-metrics.js", "guest-practice.js", "guest-practice.css",
    "field-guide.js", "field-guide.css", "i18n-puzzle-guide.js",
    # Public hosting for the approved social Reel; not an in-app asset.
    "social-p01-percentage-swap-20261212.mp4",
}
# The reviewed public community page is now shared by Android and iOS.
COMMUNITY_ASSETS = {"community.html", "community.js", "community-copy.js", "community.css"}
COMMUNITY_ENTRY_PAGES = {"index.html", "member-login.html", "contact.html", "free-library.html"}
PAGES = {
    "index.html", "free-library.html", "premium-library.html", "member-login.html",
    "plans.html", "premium-curriculum.html", "privacy.html", "about.html", "contact.html", "offline.html",
    "premium-billing-terms.html", "account-deletion.html", "password-reset.html", "daily-journey.html", "community.html",
}
REPLACEMENTS = {
    "plans.html": "native-plans.html",
    "premium-billing-terms.html": "native-billing-terms.html",
    "monetization.js": "native-monetization.js",
}
STORE_RELEASE_READY = False


def replace_once(source: str, before: str, after: str, label: str) -> str:
    if source.count(before) != 1:
        raise RuntimeError("Native adaptation anchor changed: " + label)
    return source.replace(before, after, 1)


def adapt_account(source: str) -> str:
    # Keep the original authenticated session, OTP, preferences and membership
    # reads. Strip web-only purchase copy and the complete Stripe portal action.
    source, count = re.subn(r"const purchasePlans=\{[^\n]+\};", "const purchasePlans={};", source)
    if count != 1:
        raise RuntimeError("Native account purchase catalog anchor changed")
    source, count = re.subn(r"function purchaseContext\(\)\{.*?\n\}\nfunction language\(\)",
                            "function purchaseContext(){}\nfunction language()", source, flags=re.S)
    if count != 1:
        raise RuntimeError("Native account purchase context anchor changed")
    source, count = re.subn(r'\$\("manage-subscription"\)\.onclick=async\(\)=>\{.*?\n\};\n(?=\$\("logout"\))',
                            '$("manage-subscription").onclick=()=>window.VQNative?.manage();\n', source, flags=re.S)
    if count != 1:
        raise RuntimeError("Native account billing management anchor changed")
    source = source.replace('...(path==="/functions/v1/general-live-customer-portal"&&typeof VQLocale!=="undefined"?{"Accept-Language":VQLocale.get()}:{})', '')
    if "general-live-customer-portal" in source or "billing.stripe.com" in source:
        raise RuntimeError("Website billing action entered native account")
    return adapt_age_signals.account(source)


def inject_native_shell(source: str, filename: str) -> str:
    """Add the shared app layout only while packaging native pages."""
    page = "home" if filename == "index.html" else "account" if filename == "member-login.html" else "premium" if filename in {"plans.html", "premium-library.html", "premium-curriculum.html"} else "content"
    def body_tag(match):
        attrs = match.group(1)
        if re.search(r'\bclass=["\']', attrs):
            attrs = re.sub(r'\bclass=(["\'])(.*?)\1', lambda value: 'class='+value.group(1)+value.group(2)+' native-shell'+value.group(1), attrs, count=1)
        else:
            attrs += ' class="native-shell"'
        return '<body'+attrs+' data-native-page="'+page+'">'
    source, count = re.subn(r'<body\b([^>]*)>', body_tag, source, count=1)
    if count != 1:
        raise RuntimeError("Native shell body anchor changed: " + filename)
    source = replace_once(source, '</head>', '<script src="native-shell-copy.js"></script>'
                          '<script src="native-update-copy.js"></script>'
                          '<link rel="stylesheet" href="native-updates.css">'
                          '<link rel="stylesheet" href="native-ad-offer.css">'
                          '<script src="native-ad-copy.js"></script>'
                          '<script src="native-ad-policy.js"></script></head>', filename+' shell copy')
    source = replace_once(source, '<script defer src="native-runtime.js"></script>',
                          '<script defer src="native-runtime.js"></script>'
                          '<script defer src="native-member-state.js"></script>'
                          '<script defer src="native-ad-offer.js"></script>'
                          '<script defer src="native-ad-experience.js"></script>', filename+' member state')
    return replace_once(source, '</body>', '<script defer src="native-shell.js"></script>'
                        '<script defer src="native-updates.js"></script></body>', filename+' shell runtime')


def strip_web_practice(source: str, filename: str) -> str:
    """Drop website-only practice from the shared templates before native injection."""
    if filename not in {"index.html", "free-library.html", "daily-journey.html"}:
        return source
    source = re.sub(r'<script\b[^>]*\bsrc="guest-(?:entry|practice|metrics)\.js(?:\?[^"]*)?"[^>]*>\s*</script>', '', source)
    source = re.sub(r'<link\b[^>]*\bhref="guest-practice\.css(?:\?[^"]*)?"[^>]*>', '', source)
    if filename == "index.html":
        # These are nested template literals, not static DOM elements. Only
        # discard the four guest/guide fragments already gated off on devices.
        condition = re.escape("${!window.Capacitor&&!window.VQNativeSession&&!window.VQNative?`")
        source = re.sub(condition + r"""(?:<a data-practice-jump|<section id="practice"|<a class="puzzle-guide-link")[^`]*`:''\}""", '', source)
    else:
        # Remove each marked element on its own, leaving the sign-in panel intact.
        source = re.sub(r'<(nav|section|a)\b[^>]*\bdata-web-practice\b[^>]*>(?:(?!<\1\b).)*?</\1>', '', source, flags=re.S)
    if 'data-web-practice' in source or 'data-guest-practice' in source or 'href="field-guide.html"' in source:
        raise RuntimeError("Unpackaged website practice entry in " + filename)
    return source


def inject_native_page(source: str, filename: str, native_shell: bool = True) -> str:
    source = strip_web_practice(source, filename)
    if filename == "privacy.html":
        # Website consent/configuration is independent of native AdMob. Keep
        # the approved native disclosure and its own translation/date keys.
        source = re.sub(r'<script\b[^>]*\bsrc=["\']web-ads-privacy\.js(?:\?[^"\']*)?["\'][^>]*>\s*</script>', '', source, flags=re.I)
        if re.search(r'<section\b[^>]*\bid=["\']web-advertising["\']', source):
            source, removed = re.subn(r'<section\b(?=[^>]*\bid=["\']web-advertising["\'])(?=[^>]*\bdata-web-only\b)[^>]*>(?:(?!<section\b).)*?</section>', '', source, flags=re.S | re.I)
            if removed != 1:
                raise RuntimeError("Website advertising privacy section changed")
        source = re.sub(r'<p\s+data-i18n=["\']webAdsPrivacy\.updated["\']>[^<]*</p>',
                        '<p data-i18n="pages.privacy_003">Last updated: 13 December 2026.</p>', source)
    locale_resource = '<script src="native-locale.js"></script><script src="i18n-new-locales.js"></script>'
    source = source.replace('<script src="i18n-new-locales.js"></script>', "")
    source, locale_count = re.subn(r'<script\b', locale_resource + '<script', source, count=1)
    if locale_count != 1:
        raise RuntimeError("Native locale bootstrap anchor changed: " + filename)
    if filename == "password-reset.html":
        # Password changes require a fresh, page-local email verification.
        # Never import native session restoration, player analytics or billing
        # helpers here. Android Back already follows native WebView history.
        source = source.replace('width=device-width,initial-scale=1', 'width=device-width,initial-scale=1,viewport-fit=cover')
        return replace_once(source, '</head>', '<link rel="stylesheet" href="native-app.css"></head>', filename+' head')
    if "native-runtime.js" in source:
        source = replace_once(source, '</head>', '<link rel="stylesheet" href="native-age.css"></head>', filename+' age style')
        source = source.replace(locale_resource, "")
        source, count = re.subn(r'<script\b', locale_resource + '<script src="native-session.js"></script><script src="native-reminders.js"></script><script src="native-age-copy.js"></script><script src="native-age-signals.js"></script><script', source, count=1)
        if count != 1:
            raise RuntimeError("Native session bootstrap anchor changed: " + filename)
        return inject_native_shell(source, filename) if native_shell else source
    source = re.sub(r'<script\b[^>]*\bsrc=["\']pwa-install\.js[^"\']*["\'][^>]*>\s*</script>', '', source, flags=re.I)
    # Match the native runtime's existing sponsor-to-support route in the
    # packaged links too, so no local HTML points at an omitted page.
    source = source.replace('href="sponsor.html"', 'href="contact.html"').replace("href='sponsor.html'", "href='contact.html'")
    source = source.replace('if("serviceWorker" in navigator)', 'if(false)')
    # Sources are bundled and versioned with the APK; browser service-worker
    # cache replacement must not swap app code underneath the native bridge.
    source = source.replace('width=device-width,initial-scale=1', 'width=device-width,initial-scale=1,viewport-fit=cover')
    additions = '<link rel="stylesheet" href="native-app.css"><link rel="stylesheet" href="native-age.css"><script src="native-messages.js"></script><script src="native-privacy.js"></script><script src="native-billing.js"></script><script src="native-membership.js"></script><script src="native-public-data.js"></script>'
    source = replace_once(source, '</head>', additions+'</head>', filename+' head')
    # Start encrypted Android restoration before even synchronous account
    # consumers. Each auth entry point awaits its ready barrier. The adapter
    # is inert on iOS/browser previews; password recovery never loads it.
    source = source.replace(locale_resource, "")
    source, count = re.subn(r'<script\b', locale_resource + '<script src="native-session.js"></script><script src="native-reminders.js"></script><script src="native-age-copy.js"></script><script src="native-age-signals.js"></script><script', source, count=1)
    if count != 1:
        raise RuntimeError("Native session bootstrap anchor changed: " + filename)
    # Runtime is deferred so the original account handlers are established
    # first, then the normal password method and native account tools attach.
    tail = '<script defer src="native-runtime.js"></script>'
    if filename == "member-login.html":
        tail += '<script defer src="native-login.js"></script>'
    source = replace_once(source, '</body>', tail+'</body>', filename+' body')
    return inject_native_shell(source, filename) if native_shell else source


def inject_community_entry(source: str, filename: str) -> str:
    source = replace_once(source, '</head>', '<link rel="stylesheet" href="community.css"></head>',
                          filename + " native community presentation")
    shell = '<script defer src="native-shell.js"></script>'
    return replace_once(source, shell, shell + '<script defer src="community-copy.js"></script>'
                        '<script defer src="ios-community-entry.js"></script>',
                        filename + " native community links")


def check_midnight_locales(destination: Path) -> None:
    """Check the actual offline chapters shared by Android and iOS."""
    locales = {"en", "zh", "zh-TW", "es", "pt-BR", "de", "fr", "ja", "ko", "id"}
    source = (destination / "midnight-free.js").read_text(encoding="utf-8")
    data = json.loads(source.partition("window.VQMidnightFree=")[2].strip().removesuffix(";"))
    if set(data) != {"detective", "horror", "ghost", "escape", "twist"}:
        raise RuntimeError("Midnight Files category mismatch")
    for category, cases in data.items():
        if len(cases) != 20:
            raise RuntimeError(f"Unexpected free chapter count in {category}")
        for index, case in enumerate(cases, 1):
            questions, answers = case["q"], case["a"]
            if set(questions) != locales or set(answers) != locales | {"k"}:
                raise RuntimeError(f"Incomplete translations in {category} {index}")
            for lang, (prompt, choices, hints) in questions.items():
                if (len(choices) != 4 or len(set(choices)) != 4
                        or len(hints) != (2 if category == "twist" else 0)
                        or not all(s.strip() for s in (prompt, *choices, *hints, answers[lang]))):
                    raise RuntimeError(f"Invalid story content in {category} {index} ({lang})")


def prepare(destination: Path | None = None, *, native_shell: bool = True) -> dict:
    if STORE_RELEASE_READY:
        raise RuntimeError("Native store distribution requires reviewed platform billing")
    destination = (destination or MOBILE/"www").resolve()
    if destination.exists():
        raise FileExistsError("Refusing to overwrite a prior native package without explicit cleanup")
    sha = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    with tempfile.TemporaryDirectory(prefix="vq-native-public-") as tmp:
        stage = Path(tmp)/"public"
        build_site.build(ROOT, stage, sha)
        destination.mkdir(parents=True)
        for item in stage.iterdir():
            if item.name in EXCLUDE or item.name == "deployment.json" or (item.suffix == '.html' and item.name not in PAGES):
                continue
            target = destination/item.name
            if item.is_dir(): shutil.copytree(item, target)
            elif item.is_file(): shutil.copy2(item, target)
    for filename, replacement in REPLACEMENTS.items():
        shutil.copy2(NATIVE/replacement, destination/filename)
    for filename in ("native-app.css", "native-plans.css", "native-messages.js", "native-privacy.js", "native-billing.js", "native-runtime.js", "native-plans.js", "native-login.js", "native-membership.js", "native-public-data.js", "native-session.js", "native-reminders.js", "native-locale.js", "native-age.css", "native-age-copy.js", "native-age-signals.js"):
        shutil.copy2(NATIVE/filename, destination/filename)
    if native_shell:
        for filename in ("native-shell-copy.js", "native-member-state.js", "native-shell.js", "native-update-copy.js", "native-updates.js", "native-updates.css", "native-ad-copy.js", "native-ad-policy.js", "native-ad-offer.js", "native-ad-offer.css", "native-ad-experience.js"):
            shutil.copy2(NATIVE/filename, destination/filename)
        # Keep the historic asset filename for iOS compatibility; both native
        # shells now use the same tested, optional community presentation.
        shutil.copy2(MOBILE / "native/ios/community-entry.js", destination / "ios-community-entry.js")
    # Only reviewed public JSON has a live source; no remote JS is loaded.
    ai = destination/"ai.js"
    ai.write_text(replace_once(ai.read_text(), "await fetch('ai-questions.json',", "await VQNativeData.fetch('ai-questions.json',", "native approved AI data"), encoding='utf-8')
    daily = destination/"daily.js"
    before = """const [status,payload]=await Promise.all([dailyGetJson('daily-status.json'),dailyGetJson('daily-questions.json')]);
      const valid=dailyValidate(status,payload);"""
    daily.write_text(replace_once(daily.read_text(), before,
        "const valid=await VQNativeData.daily(dailyValidate);", "native matched daily data"), encoding='utf-8')
    free = destination/"free-library-player.js"
    free.write_text(replace_once(free.read_text(), 'await fetch(path,{cache:"no-cache",redirect:"error"})',
        'await VQNativeData.fetch(path,{cache:"no-cache",redirect:"error"})', "native approved catalog data"), encoding='utf-8')
    account = destination/"member-login.js"
    account.write_text(adapt_account(account.read_text()), encoding='utf-8')
    player = destination/"player-client.js"
    player.write_text(adapt_age_signals.player(replace_once(player.read_text(),
        '["index.html","free-library.html","premium-library.html","premium-curriculum.html","player-insights.html","admin.html","account-deletion.html","daily-journey.html"]',
        '["index.html","free-library.html","premium-library.html","premium-curriculum.html","plans.html","account-deletion.html","daily-journey.html"]',
        'native login continuation')), encoding='utf-8')
    premium = destination/"premium-library.js"
    premium.write_text(adapt_age_signals.premium(replace_once(premium.read_text(),
        'const data=await request("list");',
        'const data=await (window.VQNative?.readMembership?window.VQNative.readMembership(()=>request("list")):request("list"));',
        'native authoritative membership recovery')), encoding='utf-8')
    for name, adapter in (("training-api.js", adapt_age_signals.training_api), ("training.js", adapt_age_signals.training_ui)):
        client=destination/name
        client.write_text(adapter(client.read_text()), encoding='utf-8')
    # Shared result URLs must point to a public game, never https://localhost.
    main = destination/"index.html"
    main_source = replace_once(main.read_text(),
        'function link(){let u=new URL(location.href);',
        'function link(){let u=new URL("https://playviralquiz.com/");',
        'native public result link')
    main_source = replace_once(main_source,
        'async function shareExtra(){const u=new URL(location.href);',
        'async function shareExtra(){const u=new URL("https://playviralquiz.com/");',
        'native public extra-game share link')
    main.write_text(main_source, encoding='utf-8')
    social = destination/"social.js"
    social.write_text(replace_once(social.read_text(),
        'function sUrl(card){let u=new URL(location.href);',
        'function sUrl(card){let u=new URL("https://playviralquiz.com/");',
        'native public social-question share link'), encoding='utf-8')
    for page in destination.glob('*.html'):
        source = page.read_text()
        source = inject_native_page(source, page.name, native_shell)
        if native_shell and page.name in COMMUNITY_ENTRY_PAGES:
            source = inject_community_entry(source, page.name)
        page.write_text(source, encoding='utf-8')
    # Native apps do not register this worker. Preserve the manifest entry as
    # an inert compatibility asset so existing installability checks remain valid.
    (destination/'service-worker.js').write_text('/* Native bundle: no service worker is registered. */\n', encoding='utf-8')
    # A foreground age restriction must pause real answers and clocks too,
    # rather than merely suppressing the shared analytics client.
    adapt_age_free.apply(destination)
    adapt_age_minigames.apply(destination)
    adapt_android_sound.apply(destination)
    for unsafe in EXCLUDE:
        if (destination/unsafe).exists():
            raise RuntimeError("Native bundle accidentally includes a website-only asset: "+unsafe)
    for required in ("index.html", "manifest.webmanifest", "questions.js", "service-worker.js", "i18n.js", "i18n-new-locales.js", "i18n-core.js", "i18n-pages.js", "localized-questions.js", "localized-content-new-locales.js", "native-runtime.js", "native-locale.js", "native-plans.js", "password-reset.html", "password-reset.css", "password-reset.js", "i18n-password.js"):
        if not (destination/required).is_file():
            raise RuntimeError("Native bundle missing core "+required)
    for required in COMMUNITY_ASSETS | ({"ios-community-entry.js"} if native_shell else set()):
        if not (destination / required).is_file():
            raise RuntimeError("Native bundle missing community resource " + required)
    for required in ("quizzy-challenges.js", "quizzy-copy.js", "quizzy-challenges.css"):
        if not (destination / required).is_file() or required not in (destination / "index.html").read_text():
            raise RuntimeError("Missing Quizzy challenge asset " + required)
    for required in ("midnight.js", "midnight-free.js", "midnight-adventures.js", "midnight.css"):
        if not (destination/required).is_file() or required not in (destination/"index.html").read_text():
            raise RuntimeError("Missing Midnight Files resource "+required)
    check_midnight_locales(destination)
    for module in ("arcade","motion","spot","path","swap","case"):
        for extension in ("js","css"):
            resource=f"twist-{module}.{extension}"
            if not (destination/resource).is_file() or resource not in main_source:
                raise RuntimeError("Missing interactive game resource "+resource)
    for required in ("voucher-copy.js", "voucher-entry.js", "voucher.css"):
        if not (destination/required).is_file():
            raise RuntimeError("Native bundle missing redeem-code resource "+required)
    status = {"status": "ANDROID_RELEASE_CANDIDATE_GATED", "phase": "prepared_assets",
              "store_submission_ready": False, "adult_content_included": False,
              "server_entitlement_required": True, "server_activation_performed": False,
              "native_billing": "google_play_compiled_capabilities_and_server_approval", "source_commit": sha}
    (destination/'native-build.json').write_text(json.dumps(status, sort_keys=True, indent=2)+'\n', encoding='utf-8')
    return status


if __name__ == "__main__":
    print(prepare())
