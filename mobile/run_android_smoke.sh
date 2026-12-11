#!/usr/bin/env bash
# Run from the repository root while the emulator is alive. Preserve Gradle's
# failure status, but always collect the real device evidence before shutdown.
set -uo pipefail

vq_test_result=0
# AGP otherwise uninstalls the app and removes its screenshots before adb can
# pull them. The ephemeral CI emulator is terminated after evidence collection.
mobile/android/gradlew --no-daemon -p mobile/android :app:connectedDebugAndroidTest \
  -Pandroid.testInstrumentationRunnerArguments.class=com.playviralquiz.mobile.ViralQuizSmokeTest \
  -Pandroid.injected.androidTest.leaveApksInstalledAfterRun=true \
  || vq_test_result=$?

mkdir -p android-emulator-screenshots
vq_evidence_result=0
adb pull /sdcard/Android/data/com.playviralquiz.mobile/files/. android-emulator-screenshots/ \
  || vq_evidence_result=$?
adb exec-out screencap -p > android-emulator-screenshots/final-device-state.png || true

if [ "$vq_test_result" -ne 0 ]; then
  exit "$vq_test_result"
fi
exit "$vq_evidence_result"
