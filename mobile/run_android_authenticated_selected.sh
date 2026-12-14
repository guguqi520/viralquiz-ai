#!/usr/bin/env bash
# The protected workflow chooses one existing-account lane; neither creates users.
set -euo pipefail
case "${VQ_QA_AD_PRIVACY:-false}" in
  true)
    exec python mobile/run_android_ads_acceptance.py --lane member \
      --artifact android-member-ad-build \
      --test-apk mobile/android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk \
      --sdk "$ANDROID_HOME" --output android-member-ad-evidence
    ;;
  false) exec bash mobile/run_android_authenticated.sh ;;
  *) exit 2 ;;
esac
