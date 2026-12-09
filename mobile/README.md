# ViralQuiz AI mobile development scaffold

This project reuses the reviewed public game bundle in a Capacitor 9 development environment for iOS and Android.

**Current state:** native scaffold, not a built or approved App Store / Google Play application. No native in-app purchases, production entitlements, platform-specific release signing, final screenshots, or device testing are complete.

Requirements: Node.js 24+, npm, Python 3.12, Xcode for iOS, Android Studio for Android.

To prepare a local test build, run `python3 prepare_app.py` once inside this folder, then `npm install`, `npx cap add ios` and/or `npx cap add android`, followed by `npx cap sync`. Generate the native projects locally rather than committing generated binaries.

For each subsequent preview, remove only the generated `mobile/www` directory and rerun the preparation script. This script deliberately refuses to overwrite an existing directory.

Do not submit this shell to a store. App-specific functionality and verified Apple StoreKit / Google Play Billing must be added before selling in-app digital features. Current browser payment previews are not a substitute for native billing, and the ordinary Premium content release is still disabled. Nothing in this scaffold authorizes commercial release or access to any private or 18+ material.
