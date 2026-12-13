package com.playviralquiz.mobile;

import android.net.Uri;
import com.getcapacitor.Bridge;

/** These capabilities are available only to the app's packaged HTTPS document. */
final class ViralQuizNativeOrigin {
    private ViralQuizNativeOrigin() {}

    static boolean trusted(Bridge bridge) {
        try {
            if (bridge == null || bridge.getWebView() == null) return false;
            Uri url = Uri.parse(bridge.getWebView().getUrl());
            return "https".equals(url.getScheme()) && "localhost".equals(url.getHost())
                && (url.getPort() == -1 || url.getPort() == 443) && url.getUserInfo() == null;
        } catch (Exception ignored) { return false; }
    }
}
