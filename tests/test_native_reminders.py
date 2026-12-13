"""Native reminder calendar execution and generated-project boundary checks.

No notification is posted and no permission/device account is accessed here.
Actual Android/iOS SDK compile and device delivery remain native CI/QA gates.
"""
from pathlib import Path
import importlib.util
import shutil
import subprocess
import tempfile
import unittest
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]


def load(name, file):
    spec = importlib.util.spec_from_file_location(name, ROOT / file)
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


class LocalReminderTests(unittest.TestCase):
    @unittest.skipUnless(shutil.which('java'), 'JDK required')
    def test_shipped_calendar_code_on_jvm(self):
        source = (ROOT / 'mobile/native/android/ViralQuizReminderClock.java').read_text().replace('package com.playviralquiz.mobile;', '')
        harness = r'''
class ReminderClockHarness {
 static int count = 0;
 static void check(boolean value, String name) { if (!value) throw new AssertionError(name); count++; }
 static long epoch(String value) { return java.time.Instant.parse(value).toEpochMilli(); }
 static void plan(String now, String zone, String time, String completed, String handled, String date, String at) {
   var p=ViralQuizReminderClock.next(epoch(now),zone,time,completed,handled);
   check(p.day.equals(date), "date "+now); check(p.at==epoch(at), "epoch "+now);
 }
 public static void main(String[] args) {
   plan("2026-12-13T10:00:00Z","Australia/Perth","20:00","","","2026-12-13","2026-12-13T12:00:00Z");
   plan("2026-12-13T12:00:00Z","Australia/Perth","20:00","","","2026-12-14","2026-12-14T12:00:00Z");
   plan("2026-12-13T10:00:00Z","Australia/Perth","20:00","2026-12-13","","2026-12-14","2026-12-14T12:00:00Z");
   plan("2026-12-13T10:00:00Z","Australia/Perth","21:00","","2026-12-13","2026-12-14","2026-12-14T13:00:00Z");
   // DST spring gap shifts 02:30 to 03:30, then the next day returns to 02:30.
   plan("2026-03-08T05:00:00Z","America/New_York","02:30","","","2026-03-08","2026-03-08T07:30:00Z");
   plan("2026-03-08T08:00:00Z","America/New_York","02:30","","","2026-03-09","2026-03-09T06:30:00Z");
   // DST overlap chooses its first occurrence and never repeats it an hour later.
   plan("2026-11-01T04:00:00Z","America/New_York","01:30","","","2026-11-01","2026-11-01T05:30:00Z");
   plan("2026-11-01T06:00:00Z","America/New_York","01:30","","","2026-11-02","2026-11-02T06:30:00Z");
   plan("2026-04-04T12:00:00Z","Australia/Lord_Howe","02:15","","","2026-04-05","2026-04-04T15:45:00Z");
   plan("2011-12-29T23:00:00Z","Pacific/Apia","08:00","","","2011-12-31","2011-12-30T18:00:00Z");
   check(ViralQuizReminderClock.mayDeliver(epoch("2026-12-13T12:00:00Z"),"Australia/Perth","2026-12-13","",""),"due day allowed");
   check(!ViralQuizReminderClock.mayDeliver(epoch("2026-12-13T12:00:00Z"),"Australia/Perth","2026-12-13","2026-12-13",""),"completion cancels");
   check(!ViralQuizReminderClock.mayDeliver(epoch("2026-12-13T12:00:00Z"),"Australia/Perth","2026-12-13","","2026-12-13"),"duplicate denied");
   check(!ViralQuizReminderClock.mayDeliver(epoch("2026-12-14T12:00:00Z"),"Australia/Perth","2026-12-13","",""),"late old day denied");
   for (String zone:new String[]{"+08:00","Wrong/Zone",""}) {
     try { ViralQuizReminderClock.zone(zone); throw new AssertionError("bad zone accepted"); } catch(IllegalArgumentException expected) {count++;}
   }
   for (String time:new String[]{"24:00","9:00","20:60"}) {
     try { ViralQuizReminderClock.time(time); throw new AssertionError("bad time accepted"); } catch(IllegalArgumentException expected) {count++;}
   }
   try { ViralQuizReminderClock.day("2026-02-30"); throw new AssertionError("bad date accepted"); } catch(java.time.DateTimeException expected) {count++;}
   System.out.println("calendarAssertions="+count);
 }
}
'''
        with tempfile.TemporaryDirectory() as tmp:
            code = Path(tmp) / 'ReminderClockHarness.java'
            code.write_text(source + '\n' + harness)
            compile_result = subprocess.run([shutil.which('java'), '-m', 'jdk.compiler/com.sun.tools.javac.Main', str(code)], text=True, capture_output=True, timeout=30)
            self.assertEqual(compile_result.returncode, 0, compile_result.stdout + compile_result.stderr)
            result = subprocess.run([shutil.which('java'), '-cp', tmp, 'ReminderClockHarness'], text=True, capture_output=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(result.stdout.strip(), 'calendarAssertions=31')

    def test_android_installer_preserves_opt_in_boundary_and_receivers(self):
        fixture = load('reminder_release_fixture', 'tests/test_android_release_config.py')
        billing = load('reminder_billing_installer', 'mobile/install_play_billing.py')
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp); app, java = fixture.make_project(root)
            billing.apply(root); fixture.release.apply(root)
            before = {str(p): p.read_bytes() for p in root.rglob('*') if p.is_file()}
            billing.apply(root); fixture.release.apply(root)
            self.assertEqual(before, {str(p): p.read_bytes() for p in root.rglob('*') if p.is_file()})
            manifest = ET.parse(app / 'src/main/AndroidManifest.xml').getroot(); a = fixture.release.ANDROID
            permissions = {node.get(a+'name') for node in manifest.findall('uses-permission')}
            self.assertIn('android.permission.POST_NOTIFICATIONS', permissions)
            self.assertIn('android.permission.RECEIVE_BOOT_COMPLETED', permissions)
            self.assertNotIn('android.permission.SCHEDULE_EXACT_ALARM', permissions)
            self.assertNotIn('android.permission.USE_EXACT_ALARM', permissions)
            receiver = manifest.find('application/receiver')
            self.assertEqual(receiver.get(a+'exported'), 'false')
            self.assertEqual({node.get(a+'name') for node in receiver.findall('intent-filter/action')}, {
                'android.intent.action.BOOT_COMPLETED','android.intent.action.TIME_SET',
                'android.intent.action.TIMEZONE_CHANGED','android.intent.action.MY_PACKAGE_REPLACED'})
            main = (java/'MainActivity.java').read_text()
            self.assertEqual(main.count('registerPlugin(ViralQuizRemindersPlugin.class);'),1)
            for source in billing.REMINDER_SOURCES:
                self.assertEqual((java/source.name).read_bytes(),source.read_bytes())

    def test_ios_generated_target_contains_notification_plugin_and_is_idempotent(self):
        fixture = load('reminder_ios_fixture', 'tests/test_mobile_storekit_plugin.py')
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp); folder = root/'App/App'; folder.mkdir(parents=True)
            view = folder/'CapacitorView.swift'; view.write_text(fixture.TEMPLATE)
            (folder/'App.swift').write_text(fixture.APP_TEMPLATE)
            result = fixture.installer.apply(root); before=view.read_bytes(); fixture.installer.apply(root)
            self.assertEqual(before,view.read_bytes()); self.assertTrue(result['local_reminders_installed'])
            self.assertEqual(view.read_text().count('bridge?.registerPluginInstance(ViralQuizRemindersPlugin())'),1)
            self.assertIn('UNCalendarNotificationTrigger',view.read_text())

    def test_permission_request_exists_only_in_explicit_enable_path(self):
        android=(ROOT/'mobile/native/android/ViralQuizRemindersPlugin.java').read_text()
        ios=(ROOT/'mobile/native/ios/ViralQuizRemindersPlugin.swift').read_text()
        self.assertEqual(android.count('requestPermissionForAlias('),1)
        self.assertIn('requestPermissionForAlias(',android.split('void enable(')[1].split('@PermissionCallback')[0])
        self.assertEqual(ios.count('requestAuthorization('),1)
        self.assertIn('requestAuthorization(',ios.split('func enable(')[1].split('@objc public func sync')[0])
        self.assertIn('repeats: false',ios)
        self.assertIn('0..<30',ios)

    def test_native_page_injection_and_auth_reset_boundary(self):
        import sys
        sys.path.insert(0,str(ROOT/'mobile'))
        try: prepare = load('reminder_prepare_app','mobile/prepare_app.py')
        finally: sys.path.pop(0)
        html='<html><head><script src="app.js"></script></head><body></body></html>'
        for page in ['daily-journey.html','member-login.html','index.html']:
            generated=prepare.inject_native_page(html,page,native_shell=False)
            self.assertEqual(generated.count('src="native-reminders.js"'),1)
            self.assertLess(generated.index('native-reminders.js'),generated.index('app.js'))
        self.assertNotIn('native-reminders.js',prepare.inject_native_page(html,'password-reset.html',native_shell=False))


if __name__=='__main__': unittest.main()
