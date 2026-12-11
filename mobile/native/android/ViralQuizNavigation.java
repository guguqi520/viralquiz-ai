package com.playviralquiz.mobile;

import android.webkit.WebView;
import android.webkit.WebResourceRequest;
import android.net.Uri;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.util.Locale;

/** Android's Back button first closes a game/dialog, then traverses page history. */
public final class ViralQuizNavigation {
    private ViralQuizNavigation() {}

    public static void install(BridgeActivity activity) {
        activity.getBridge().setWebViewClient(new NativeNavigationClient(activity.getBridge()));
        activity.getOnBackPressedDispatcher().addCallback(activity, new OnBackPressedCallback(true) {
            private boolean pending;

            @Override
            public void handleOnBackPressed() {
                if (pending) return;
                if (activity.getBridge() == null) {
                    activity.moveTaskToBack(true);
                    return;
                }
                WebView view = activity.getBridge().getWebView();
                pending = true;
                view.evaluateJavascript(
                    "(function(){var e=new CustomEvent('vq:native-back',{cancelable:true});" +
                    "window.dispatchEvent(e);return e.defaultPrevented;})()",
                    handled -> {
                        pending = false;
                        if ("true".equals(handled)) return;
                        if (view.canGoBack()) view.goBack();
                        else activity.moveTaskToBack(true);
                    }
                );
            }
        });
    }

    /** Keep remote pages away from the native bridge and block web payment escapes. */
    private static final class NativeNavigationClient extends BridgeWebViewClient {
        private final Bridge bridge;

        NativeNavigationClient(Bridge bridge) {
            super(bridge);
            this.bridge = bridge;
        }

        private boolean navigate(Uri url) {
            String scheme = url.getScheme() == null ? "" : url.getScheme().toLowerCase(Locale.ROOT);
            String host = url.getHost() == null ? "" : url.getHost().toLowerCase(Locale.ROOT);
            if (host.equals("stripe.com") || host.endsWith(".stripe.com")) return true;
            if (!scheme.equals("https") && !scheme.equals("mailto")) return true;
            // Capacitor's host matcher does not compare ports. Other localhost
            // services must never inherit this app's trusted WebView context.
            if (host.equals("localhost") &&
                ((url.getPort() != -1 && url.getPort() != 443) || url.getUserInfo() != null)) return true;
            // Capacitor's allowNavigation is empty: its native bridge stays local;
            // ordinary HTTPS and mailto links are opened in the system handler.
            return bridge.launchIntent(url);
        }

        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return navigate(request.getUrl());
        }

        @Override public boolean shouldOverrideUrlLoading(WebView view, String url) {
            return navigate(Uri.parse(url));
        }
    }
}
