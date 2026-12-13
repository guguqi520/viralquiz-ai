"""Exercise native eligibility, frequency and image parsing at the actual boundaries."""
from pathlib import Path
import importlib.util
import re
import shutil
import subprocess
import tempfile
import unittest
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
NATIVE = ROOT / "mobile/native/android"
spec = importlib.util.spec_from_file_location("ads_installer", ROOT / "mobile/install_ads_share.py")
installer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(installer)
ANDROID = "{http://schemas.android.com/apk/res/android}"
TOOLS = "{http://schemas.android.com/tools}"


class NativeAdsShareTests(unittest.TestCase):
    def test_install_idempotent_and_provider_exposes_only_achievement_cache(self):
        with tempfile.TemporaryDirectory() as tmp:
            android = Path(tmp)
            app = android / "app"
            java = app / "src/main/java/com/playviralquiz/mobile"
            java.mkdir(parents=True)
            main = java / "MainActivity.java"
            main.write_text('''package com.playviralquiz.mobile;
public class MainActivity extends BridgeActivity {
 public void onCreate(Bundle savedInstanceState) { super.onCreate(savedInstanceState); }
}
''')
            (app / "build.gradle").write_text("dependencies {}\n")
            manifest = app / "src/main/AndroidManifest.xml"
            manifest.write_text('''<manifest xmlns:android="http://schemas.android.com/apk/res/android">
<application><activity android:name=".MainActivity" /></application></manifest>''')
            first = installer.apply(android)
            contents = (main.read_bytes(), manifest.read_bytes(), (app / "build.gradle").read_bytes())
            second = installer.apply(android)
            self.assertEqual(first, second)
            self.assertEqual(contents, (main.read_bytes(), manifest.read_bytes(), (app / "build.gradle").read_bytes()))
            self.assertFalse(first["ads_sdk_in_disabled_build"])
            self.assertFalse(first["live_ads_enabled"])
            tree = ET.parse(manifest)
            provider = tree.getroot().find("application/provider")
            self.assertEqual(provider.get(ANDROID + "authorities"), "${applicationId}.vqshares")
            self.assertEqual(provider.get(ANDROID + "exported"), "false")
            self.assertEqual(provider.get(ANDROID + "grantUriPermissions"), "true")
            paths = ET.parse(app / "src/main/res/xml/vq_share_paths.xml").getroot()
            self.assertEqual([(x.tag, x.get("path")) for x in paths], [("cache-path", "vq-shares/")])
            permission = tree.getroot().find("uses-permission")
            self.assertEqual(permission.get(ANDROID + "name"), "com.google.android.gms.permission.AD_ID")
            self.assertEqual(permission.get(TOOLS + "node"), "remove")
            for name in ("ViralQuizAdsPlugin", "ViralQuizSharePlugin"):
                statement = f"registerPlugin({name}.class);"
                self.assertEqual(main.read_text().count(statement), 1)
                self.assertLess(main.read_text().index(statement), main.read_text().index("super.onCreate"))

    @unittest.skipUnless(shutil.which("java"), "Java 21 needed for shipped policy execution")
    def test_actual_java_entitlement_and_frequency_boundaries(self):
        policy = (NATIVE / "ViralQuizAdsPolicy.java").read_text()
        policy = policy[policy.index("final class ViralQuizAdsPolicy"):]
        harness = '''import java.time.Instant;
class AdsPolicyHarness {
 static int cases=0;
 static void check(boolean value,String label) { cases++; if(!value)throw new AssertionError(label); }
 public static void main(String[] args) {
  long now=Instant.parse("2026-12-13T12:00:00Z").toEpochMilli();
  String fresh=Instant.ofEpochMilli(now).toString();
  for(String mode:new String[]{"disabled","test","production","forged"})
   for(String environment:new String[]{"production","test","unknown"})
    for(boolean verified:new boolean[]{false,true})
     for(boolean adFree:new boolean[]{false,true})
      for(boolean member:new boolean[]{false,true}) {
       boolean expected=(mode.equals("test")||mode.equals("production")) && verified && !adFree && !member
        && (environment.equals("production")||(mode.equals("test")&&environment.equals("test")));
       check(ViralQuizAdsPolicy.eligible(mode,verified,adFree,member,"none",environment,fresh,now)==expected,"eligibility matrix");
      }
  for(String reason:new String[]{"permanent_monthly","permanent_annual","permanent_purchase","three_day","active_membership",""})
   check(!ViralQuizAdsPolicy.eligible("production",true,false,false,reason,"production",fresh,now),"reason contradictions never show");
  check(ViralQuizAdsPolicy.fresh(fresh,now+120000),"lease inclusive boundary");
  check(!ViralQuizAdsPolicy.fresh(fresh,now+120001),"expired state stays quiet");
  check(!ViralQuizAdsPolicy.fresh("broken",now),"malformed date");
  check(!ViralQuizAdsPolicy.fresh(null,now),"missing date");
  check(!ViralQuizAdsPolicy.fresh(fresh,now-30001),"future state");
  check("first_session".equals(ViralQuizAdsPolicy.pacingReason(true,9999999,9999999,9999999,0)),"first whole session");
  check("session_warmup".equals(ViralQuizAdsPolicy.pacingReason(false,299999,9999999,9999999,0)),"warmup");
  check("frequency_cap".equals(ViralQuizAdsPolicy.pacingReason(false,300000,299999,300000,0)),"five-minute frequency");
  check("daily_cap".equals(ViralQuizAdsPolicy.pacingReason(false,300000,300000,300000,3)),"three per day");
  check("frequency_cap".equals(ViralQuizAdsPolicy.pacingReason(false,300000,-1,300000,0)),"clock rollback stays quiet");
  check("frequency_cap".equals(ViralQuizAdsPolicy.pacingReason(false,900000,99999999,1,0)),"clock jumps cannot shorten real interval");
  check("frequency_cap".equals(ViralQuizAdsPolicy.pacingReason(false,900000,300000,-1,0)),"invalid monotonic interval stays quiet");
  check(ViralQuizAdsPolicy.pacingReason(false,300000,300000,Long.MAX_VALUE,2)==null,"persistent interval after restart");
  check(ViralQuizAdsPolicy.pacingReason(false,300000,300000,300000,2)==null,"eligible natural break");
  System.out.println("nativeAdsPolicyCases="+cases);
 }
}
''' + policy
        self.run_java(harness, "AdsPolicyHarness", "nativeAdsPolicyCases=116")

    @unittest.skipUnless(shutil.which("java"), "Java 21 needed for actual driver race execution")
    def test_actual_driver_cancels_late_ui_and_keeps_only_completed_cache(self):
        # Compile the shipped driver unchanged except its package/import lines.
        # The deterministic fake SDK delays each callback independently. It is
        # deliberately not a substitute for an Android SDK/Google AAR build.
        harness = (ROOT / "tests/fixtures/NativeAdsDriverHarness.java").read_text()
        for name in ("ViralQuizAdsDriver.java", "ViralQuizGmaAdsDriver.java"):
            source = (NATIVE / name).read_text()
            source = re.sub(r"^(?:package|import) .*;\n", "", source, flags=re.MULTILINE)
            source = source.replace("public final class ViralQuizGmaAdsDriver", "final class ViralQuizGmaAdsDriver")
            harness += "\n" + source
        self.run_java(harness, "NativeAdsDriverHarness", "nativeAdsRaceScenarios=17")

    @unittest.skipUnless(shutil.which("java"), "Java 21 needed for PNG parsing execution")
    def test_png_bounds_reject_payloads_before_bitmap_allocation(self):
        policy = (NATIVE / "ViralQuizShareImagePolicy.java").read_text()
        policy = policy[policy.index("final class ViralQuizShareImagePolicy"):]
        harness = '''import java.nio.ByteBuffer;
import java.util.Base64;
class ImagePolicyHarness {
 static int cases=0;
 static void check(boolean value,String label){cases++;if(!value)throw new AssertionError(label);}
 static String png(int w,int h){byte[] b=new byte[33];byte[] sig={(byte)137,80,78,71,13,10,26,10};System.arraycopy(sig,0,b,0,8);ByteBuffer.wrap(b).putInt(8,13).putInt(12,0x49484452).putInt(16,w).putInt(20,h);return Base64.getEncoder().encodeToString(b);}
 static void rejects(String input){boolean failed=false;try{ViralQuizShareImagePolicy.decode(input);}catch(IllegalArgumentException e){failed=true;}check(failed,"invalid image rejected");}
 public static void main(String[] args){
  ViralQuizShareImagePolicy.Image portrait=ViralQuizShareImagePolicy.decode(png(1080,1920));
  check(portrait.width==1080&&portrait.height==1920,"1080p accepted");
  check(ViralQuizShareImagePolicy.decode("data:image/png;base64,"+png(2160,3840)).bytes.length==33,"prefix and inclusive limit");
  for(int[] dim:new int[][]{{0,1},{1,0},{-1,1},{2161,1},{1,3841},{Integer.MAX_VALUE,Integer.MAX_VALUE}})rejects(png(dim[0],dim[1]));
  rejects(null);rejects("");rejects("data:image/jpeg;base64,"+png(10,10));rejects("!".repeat(100));
  rejects("A".repeat(6_000_000));
  byte[] invalid=Base64.getDecoder().decode(png(10,10));invalid[0]=0;rejects(Base64.getEncoder().encodeToString(invalid));
  invalid=Base64.getDecoder().decode(png(10,10));invalid[15]=0;rejects(Base64.getEncoder().encodeToString(invalid));
  System.out.println("nativeShareImageCases="+cases);
 }
}
''' + policy
        self.run_java(harness, "ImagePolicyHarness", "nativeShareImageCases=15")

    def run_java(self, source, name, expected):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / (name + ".java")
            path.write_text(source)
            result = subprocess.run([shutil.which("java"), str(path)], text=True, capture_output=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(result.stdout.strip(), expected)


if __name__ == "__main__":
    unittest.main()
