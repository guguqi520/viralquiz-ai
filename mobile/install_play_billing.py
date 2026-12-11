"""Patch generated Capacitor Android preview with real Play Billing 9.2.1
catalog, restore and release-gated purchase plugin. Never publishes or signs a store AAB.
"""
from pathlib import Path
import argparse
import shutil

ROOT=Path(__file__).resolve().parent
JAVA=ROOT/"native/android/ViralQuizBillingPlugin.java"
DEPENDENCY='implementation "com.android.billingclient:billing:9.2.1"'
REGISTRATION='registerPlugin(ViralQuizBillingPlugin.class);'

def apply(android:Path):
    android=android.resolve()
    app=android/"app"
    main_candidates=list((app/"src/main/java").rglob("MainActivity.java"))
    if len(main_candidates)!=1:
        raise ValueError("Expected a single generated MainActivity")
    main=main_candidates[0]
    gradle=app/"build.gradle"
    if not gradle.is_file() or not JAVA.is_file():
        raise ValueError("Missing generated Gradle project or native plugin")
    raw=main.read_text()
    build=gradle.read_text()
    if "package com.playviralquiz.mobile;" not in raw or "extends BridgeActivity" not in raw:
        raise ValueError("Unexpected Android application ID or template")
    if "dependencies {" not in build:
        raise ValueError("Cannot locate Gradle dependencies")
    if REGISTRATION not in raw:
        if "registerPlugin(" in raw:
            raise ValueError("Refusing to overwrite unrelated native registration")
        if "void onCreate(" in raw:
            # Capacitor 9 templates can contain an onCreate already.
            # Registration must precede super.onCreate for plugin discovery.
            call="super.onCreate(savedInstanceState);"
            if raw.count(call)!=1:
                raise ValueError("Unexpected existing onCreate body")
            raw=raw.replace(call,REGISTRATION+"\n    "+call,1)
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
    super.onCreate(savedInstanceState);
  }
""")
    if DEPENDENCY not in build:
        build=build.replace("dependencies {",
            "dependencies {\n    "+DEPENDENCY,1)
    main.write_text(raw)
    gradle.write_text(build)
    target=main.with_name("ViralQuizBillingPlugin.java")
    shutil.copyfile(JAVA,target)
    assert REGISTRATION in main.read_text()
    assert DEPENDENCY in gradle.read_text()
    return {"plugin_installed":True,
            "google_play_billing_version":"9.2.1",
            "purchases_enabled":False,
            "entitlements_granted":False,
            "store_submission_ready":False}
if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--android",type=Path,default=ROOT/"android")
    print(apply(parser.parse_args().android))
