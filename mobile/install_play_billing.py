"""Install pinned Play Billing, Age Signals and flexible App Updates bridges.
Never publishes, signs a store AAB, or verifies a live provider age signal.
"""
from pathlib import Path
import argparse
import re
import shutil

ROOT=Path(__file__).resolve().parent
JAVA=ROOT/"native/android/ViralQuizBillingPlugin.java"
SESSION_JAVA=ROOT/"native/android/ViralQuizSessionPlugin.java"
SESSION_STORE=ROOT/"native/android/ViralQuizSessionStore.java"
AGE_PLUGIN=ROOT/"native/android/ViralQuizAgeSignalsPlugin.java"
AGE_FLOW=ROOT/"native/android/ViralQuizAgeSignalsFlow.java"
LOCALE_JAVA=ROOT/"native/android/ViralQuizLocalePlugin.java"
UPDATE_SOURCES=tuple(ROOT/"native/android"/name for name in (
    "ViralQuizUpdatesPlugin.java", "ViralQuizUpdatesEngine.java"))
REMINDER_SOURCES=tuple(ROOT/"native/android"/name for name in (
    "ViralQuizRemindersPlugin.java", "ViralQuizReminderEngine.java",
    "ViralQuizReminderClock.java", "ViralQuizReminderReceiver.java"))
DEPENDENCY='implementation "com.android.billingclient:billing:9.2.1"'
AGE_DEPENDENCY='implementation "com.google.android.play:age-signals:0.0.6"'
UPDATE_DEPENDENCY='implementation "com.google.android.play:app-update:2.1.0"'
REGISTRATION='registerPlugin(ViralQuizBillingPlugin.class);'
SESSION_REGISTRATION='registerPlugin(ViralQuizSessionPlugin.class);'
AGE_REGISTRATION='registerPlugin(ViralQuizAgeSignalsPlugin.class);'
REMINDER_REGISTRATION='registerPlugin(ViralQuizRemindersPlugin.class);'
LOCALE_REGISTRATION='registerPlugin(ViralQuizLocalePlugin.class);'
UPDATE_REGISTRATION='registerPlugin(ViralQuizUpdatesPlugin.class);'
ADS_REGISTRATION='registerPlugin(ViralQuizAdsPlugin.class);'
SHARE_REGISTRATION='registerPlugin(ViralQuizSharePlugin.class);'
REGISTRATIONS=(REGISTRATION, SESSION_REGISTRATION, AGE_REGISTRATION, REMINDER_REGISTRATION, LOCALE_REGISTRATION, UPDATE_REGISTRATION, ADS_REGISTRATION, SHARE_REGISTRATION)
ADS_SHARE_SOURCES=tuple(ROOT/"native/android"/name for name in (
    "ViralQuizNativeOrigin.java", "ViralQuizAdsPolicy.java", "ViralQuizAdsDriver.java",
    "ViralQuizAdsPlugin.java", "ViralQuizGmaAdsDriver.java", "ViralQuizShareImagePolicy.java",
    "ViralQuizShareProvider.java", "ViralQuizSharePlugin.java"))
SOURCES=(JAVA, SESSION_JAVA, SESSION_STORE, AGE_PLUGIN, AGE_FLOW, LOCALE_JAVA)+REMINDER_SOURCES+UPDATE_SOURCES+ADS_SHARE_SOURCES

def apply(android:Path):
    android=android.resolve()
    app=android/"app"
    main_candidates=list((app/"src/main/java").rglob("MainActivity.java"))
    if len(main_candidates)!=1:
        raise ValueError("Expected a single generated MainActivity")
    main=main_candidates[0]
    gradle=app/"build.gradle"
    if not gradle.is_file() or not all(path.is_file() for path in SOURCES):
        raise ValueError("Missing generated Gradle project or native plugin")
    raw=main.read_text()
    build=gradle.read_text()
    if "package com.playviralquiz.mobile;" not in raw or "extends BridgeActivity" not in raw:
        raise ValueError("Unexpected Android application ID or template")
    if "dependencies {" not in build:
        raise ValueError("Cannot locate Gradle dependencies")
    missing=[registration for registration in REGISTRATIONS if registration not in raw]
    if missing:
        existing=re.findall(r'registerPlugin\([^)]*\);', raw)
        if any(registration not in REGISTRATIONS for registration in existing):
            raise ValueError("Refusing to overwrite unrelated native registration")
        if "void onCreate(" in raw:
            # Capacitor 9 templates can contain an onCreate already.
            # Registration must precede super.onCreate for plugin discovery.
            call="super.onCreate(savedInstanceState);"
            if raw.count(call)!=1:
                raise ValueError("Unexpected existing onCreate body")
            if any(raw.index(registration)>raw.index(call) for registration in existing):
                raise ValueError("Native registration must precede bridge initialization")
            raw=raw.replace(call,"\n    ".join(missing)+"\n    "+call,1)
        else:
            if "import android.os.Bundle;" not in raw:
                raw=raw.replace("import com.getcapacitor.BridgeActivity;",
                    "import com.getcapacitor.BridgeActivity;\nimport android.os.Bundle;")
            anchor="public class MainActivity extends BridgeActivity {"
            if raw.count(anchor)!=1:
                raise ValueError("Unexpected MainActivity declaration")
            raw=raw.replace(anchor,anchor+"""
  @Override
  public void onCreate(Bundle savedInstanceState) {
    registerPlugin(ViralQuizBillingPlugin.class);
    registerPlugin(ViralQuizSessionPlugin.class);
    registerPlugin(ViralQuizAgeSignalsPlugin.class);
    registerPlugin(ViralQuizRemindersPlugin.class);
    registerPlugin(ViralQuizLocalePlugin.class);
    registerPlugin(ViralQuizUpdatesPlugin.class);
    registerPlugin(ViralQuizAdsPlugin.class);
    registerPlugin(ViralQuizSharePlugin.class);
    super.onCreate(savedInstanceState);
  }
""")
    for dependency in (DEPENDENCY, AGE_DEPENDENCY, UPDATE_DEPENDENCY):
        if dependency not in build:
            build=build.replace("dependencies {",
                "dependencies {\n    "+dependency,1)
    main.write_text(raw)
    gradle.write_text(build)
    for source in SOURCES:
        shutil.copyfile(source,main.with_name(source.name))
    assert all(registration in main.read_text() for registration in REGISTRATIONS)
    assert DEPENDENCY in gradle.read_text()
    assert AGE_DEPENDENCY in gradle.read_text()
    assert UPDATE_DEPENDENCY in gradle.read_text()
    return {"plugin_installed":True,
            "encrypted_session_storage_installed":True,
            "google_play_billing_version":"9.2.1",
            "google_play_age_signals_version":"0.0.6",
            "age_signals_installed":True,
            "local_reminders_installed":True,
            "system_locale_snapshot_installed":True,
            "google_play_app_update_version":"2.1.0",
            "flexible_updates_installed":True,
            "live_age_signals_verified":False,
            "purchases_enabled":False,
            "entitlements_granted":False,
            "store_submission_ready":False}
if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--android",type=Path,default=ROOT/"android")
    print(apply(parser.parse_args().android))
