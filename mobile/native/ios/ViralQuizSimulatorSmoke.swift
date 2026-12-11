// Included only in the generated simulator preview, never in Android.
// This observer reads the public homepage and the real native closed gate.
#if DEBUG && targetEnvironment(simulator)
import Foundation
import UIKit

@MainActor
enum VQSimulatorSmoke {
    private enum CaptureLocale: String {
        case english = "en"
        case simplifiedChinese = "zh-CN"
    }

    static func start(_ controller: CAPBridgeViewController) {
        guard ProcessInfo.processInfo.environment["VQ_SIMULATOR_SMOKE"] == "1" else { return }
        let locale = ProcessInfo.processInfo.environment["VQ_SIMULATOR_LOCALE"]
        if let locale, CaptureLocale(rawValue: locale) == nil {
            write(["passed": false, "failure": "invalid_capture_locale"])
            return
        }
        poll(controller, remaining: 120, locale: locale)
    }

    private static func poll(_ controller: CAPBridgeViewController, remaining: Int, locale: String?) {
        guard remaining > 0 else {
            write(["passed": false, "failure": "public_runtime_not_ready"])
            return
        }
        // Only the two enum values can enter JavaScript. Normal previews keep
        // their existing locale; store candidates use the app's own selector API.
        let requestedLocale = locale.map { "\"\($0)\"" } ?? "null"
        let script = """
        (()=>{
          if(!window.VQNative||!window.VQLocale||document.documentElement.dataset.localeReady!=='true'||!document.querySelector('#hero-title'))return null;
          const requestedLocale=\(requestedLocale);
          if(requestedLocale&&(VQLocale.get()!==requestedLocale||new URL(location.href).searchParams.get('lang')!==requestedLocale)){
            VQLocale.set(requestedLocale);return null;
          }
          if(!window.__vqIOSPreviewBridge){
            window.__vqIOSPreviewBridge='pending';
            VQNative.plugin?.readiness?.().then(r=>{
              window.__vqIOSPreviewBridge=r.platform==='apple_storekit2'&&r.purchasesEnabled===false&&r.clientEntitlementGranted===false?'closed':'invalid';
            }).catch(()=>{window.__vqIOSPreviewBridge='invalid'});
          }
          if(window.__vqIOSPreviewBridge==='pending')return null;
          const clean=VQNative.session()===null;
          const layout=document.documentElement.scrollWidth<=document.documentElement.clientWidth;
          const gate=window.__vqIOSPreviewBridge==='closed';
          const local=location.protocol==='capacitor:'&&location.hostname==='localhost';
          const routes=VQNative.routeLink('plans.html')?.includes('plans.html?lang=')===true&&VQNative.routeLink('https://checkout.stripe.com/test')===null;
          const translated=document.documentElement.lang===VQLocale.get()&&document.querySelector('#hero-title').getAttribute('aria-label')===VQLocale.t('Think you can get all five?','五题全对？敢试吗？');
          // Geometry only: no scrolling, style changes, text or account data.
          const bounds=node=>{if(!node)return null;const r=node.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};
          const main=document.querySelector('main'),viewport=window.visualViewport;
          const webLayout={units:'css_pixels',scroll_y:window.scrollY,inner_height:window.innerHeight,
            document_client_height:document.documentElement.clientHeight,
            visual_viewport:viewport?{offset_top:viewport.offsetTop,page_top:viewport.pageTop,width:viewport.width,height:viewport.height,scale:viewport.scale}:null,
            main_padding_top:main?getComputedStyle(main).paddingTop:null,main_bounds:bounds(main),
            header_bounds:bounds(document.querySelector('.site-header')),brand_bounds:bounds(document.querySelector('.brand'))};
          return {passed:clean&&layout&&gate&&local&&routes&&(!requestedLocale||translated),session_absent:clean,no_horizontal_overflow:layout,
            native_purchase_gate_closed:gate,local_routes_valid:routes,locale:VQLocale.get(),
            requested_locale:requestedLocale,document_locale:document.documentElement.lang,home_localized:translated,
            page_path:location.pathname,screen_width:screen.width,screen_height:screen.height,device_pixel_ratio:devicePixelRatio,
            scheme:location.protocol,host:location.hostname,origin:String(location.origin),url_origin:new URL(location.href).origin,
            layout_diagnostics:{schema_version:1,web:webLayout}};
        })()
        """
        controller.webView?.evaluateJavaScript(script) { result, _ in
            if var report = result as? [String: Any] {
                let navigation = navigationBoundaryPassed()
                report["native_navigation_boundary_passed"] = navigation
                report["passed"] = report["passed"] as? Bool == true && navigation
                var diagnostics = report["layout_diagnostics"] as? [String: Any] ?? [:]
                diagnostics["native"] = nativeLayout(controller)
                report["layout_diagnostics"] = diagnostics
                write(report)
            } else {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
                    poll(controller, remaining: remaining - 1, locale: locale)
                }
            }
        }
    }

    private static func nativeLayout(_ controller: CAPBridgeViewController) -> [String: Any] {
        var result: [String: Any] = ["units": "points", "controller": NSNull(), "web_view": NSNull(), "window": NSNull()]
        if let view = controller.viewIfLoaded {
            result["controller"] = viewGeometry(view)
        }
        if let webView = controller.webView {
            var geometry = viewGeometry(webView)
            let scroll = webView.scrollView
            let mode: String
            switch scroll.contentInsetAdjustmentBehavior {
            case .automatic: mode = "automatic"
            case .scrollableAxes: mode = "scrollableAxes"
            case .never: mode = "never"
            case .always: mode = "always"
            @unknown default: mode = "unknown"
            }
            geometry["scroll_view"] = ["frame": rect(scroll.frame), "bounds": rect(scroll.bounds),
                "content_inset": insets(scroll.contentInset), "adjusted_content_inset": insets(scroll.adjustedContentInset),
                "content_offset": ["x": Double(scroll.contentOffset.x), "y": Double(scroll.contentOffset.y)],
                "adjustment_mode": mode]
            if let window = webView.window {
                geometry["frame_in_window"] = rect(webView.convert(webView.bounds, to: window))
            }
            result["web_view"] = geometry
        }
        if let window = controller.viewIfLoaded?.window ?? controller.webView?.window {
            result["window"] = viewGeometry(window)
        }
        return result
    }

    private static func viewGeometry(_ view: UIView) -> [String: Any] {
        ["frame": rect(view.frame), "bounds": rect(view.bounds), "safe_area_insets": insets(view.safeAreaInsets)]
    }

    private static func rect(_ value: CGRect) -> [String: Double] {
        ["x": Double(value.origin.x), "y": Double(value.origin.y), "width": Double(value.width), "height": Double(value.height)]
    }

    private static func insets(_ value: UIEdgeInsets) -> [String: Double] {
        ["top": Double(value.top), "left": Double(value.left), "bottom": Double(value.bottom), "right": Double(value.right)]
    }

    private static func navigationBoundaryPassed() -> Bool {
        let local = URL(string: "capacitor://localhost/plans.html")!
        guard ViralQuizStoreKitPlugin.navigationDecision(for: local, isTopLevel: true) == false else { return false }
        for value in ["capacitor://localhost.evil.invalid/", "capacitor://localhost:8443/",
                      "capacitor://user@localhost/", "capacitor://other.invalid/",
                      "https://checkout.stripe.com/test", "https://playviralquiz.com:8443/",
                      "https://checkout.stripe.com./test",
                      "javascript:alert(1)"] {
            guard ViralQuizStoreKitPlugin.navigationDecision(for: URL(string: value)!, isTopLevel: true) == true else { return false }
        }
        let external = URL(string: "https://support.apple.com/")!
        return ViralQuizStoreKitPlugin.navigationDecision(for: external, isTopLevel: true) == nil &&
               ViralQuizStoreKitPlugin.navigationDecision(for: external, isTopLevel: false) == true
    }

    private static func write(_ report: [String: Any]) {
        guard let directory = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first,
              let data = try? JSONSerialization.data(withJSONObject: report, options: [.sortedKeys]) else { return }
        try? data.write(to: directory.appendingPathComponent("ios-simulator-smoke.json"), options: [.atomic])
    }
}
#endif
