package com.playviralquiz.mobile;

import android.app.LocaleManager;
import android.content.Context;
import android.content.res.Configuration;
import android.content.res.Resources;
import android.os.Build;
import android.os.LocaleList;
import android.webkit.JavascriptInterface;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;

/** Read-only system languages; no permissions, identifiers or preference writes. */
@CapacitorPlugin(name = "ViralQuizLocale")
public final class ViralQuizLocalePlugin extends Plugin {
    private static final int MAX_LANGUAGES = 32;
    private static final int MAX_TAG_LENGTH = 64;

    @Override public void load() {
        // Capacitor 9 loads registered plugins before its first WebView.loadUrl.
        // A synchronous bridge prevents navigator's reduced list choosing the first screen.
        getBridge().getWebView().addJavascriptInterface(new LanguageSnapshot(getContext()), "VQNativeLocaleHost");
    }

    public static final class LanguageSnapshot {
        private final Context context;
        LanguageSnapshot(Context context) { this.context = context.getApplicationContext(); }

        @JavascriptInterface public String getLanguages() {
            JSONArray result = new JSONArray();
            try {
                LocaleList locales;
                if (Build.VERSION.SDK_INT >= 33) {
                    LocaleManager manager = context.getSystemService(LocaleManager.class);
                    locales = manager == null ? Resources.getSystem().getConfiguration().getLocales() : manager.getSystemLocales();
                } else {
                    locales = Resources.getSystem().getConfiguration().getLocales();
                }
                Set<String> seen = new HashSet<>();
                for (int i = 0; i < Math.min(locales.size(), MAX_LANGUAGES); i++) {
                    String value = locales.get(i).toLanguageTag();
                    if (value.length() <= MAX_TAG_LENGTH && value.matches("^[A-Za-z]{2,8}(?:[-_][A-Za-z0-9]{1,8})*$") &&
                            seen.add(value.toLowerCase(Locale.ROOT))) result.put(value);
                }
            } catch (RuntimeException ignored) {
                // An unavailable snapshot lets the web core use navigator language.
            }
            return result.toString();
        }
    }

    private void refreshSnapshot() {
        getBridge().getWebView().post(() -> getBridge().getWebView().evaluateJavascript(
            "window.dispatchEvent(new Event('vq:native-locale-snapshot'));", null));
    }
    @Override protected void handleOnResume() { refreshSnapshot(); }
    @Override public void handleOnConfigurationChanged(Configuration configuration) { refreshSnapshot(); }
}
