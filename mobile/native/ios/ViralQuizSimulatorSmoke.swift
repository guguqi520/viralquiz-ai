// Included only in the generated simulator preview, never in Android.
// Activates real WKWebView controls without accounts, purchases or fake sessions.
#if DEBUG && targetEnvironment(simulator)
import Foundation
import UIKit

@MainActor
enum VQSimulatorSmoke {
    static func start(_ controller: CAPBridgeViewController) {
        guard ProcessInfo.processInfo.environment["VQ_SIMULATOR_SMOKE"] == "1" else { return }
        Task { @MainActor in
            do {
                var homes: [[String: Any]] = []
                for locale in ["en", "zh-CN", "ja", "es", "fr", "de", "pt-BR"] {
                    _ = try await wait(controller, "window.VQNative&&window.VQLocale&&document.querySelector('select[data-locale-selector]')", "locale_selector")
                    _ = try await evaluate(controller, "(()=>{const s=document.querySelector('select[data-locale-selector]');if(VQLocale.get()!=='\(locale)'){s.value='\(locale)';setTimeout(()=>s.dispatchEvent(new Event('change',{bubbles:true})),0);}return true})()")
                    let report = try await inspect(controller, page: "index.html", locale: locale, home: true)
                    homes.append(report)
                    try await screenshot(controller, name: "iphone-home-\(locale).png")
                }
                _ = try await evaluate(controller, "(()=>{const s=document.querySelector('select[data-locale-selector]');s.value='en';setTimeout(()=>s.dispatchEvent(new Event('change',{bubbles:true})),0);return true})()")
                _ = try await inspect(controller, page: "index.html", locale: "en", home: true)
                _ = try await evaluate(controller, "document.querySelector('.native-more-games>summary').click();true")
                _ = try await wait(controller, "document.querySelector('.native-more-games')?.open", "more_open")
                _ = try await evaluate(controller, "document.querySelector('.native-more-games>details>summary').click();true")
                _ = try await wait(controller, "document.querySelector('.native-more-games')?.open&&document.querySelector('.native-more-games>details')?.open", "nested_more_open")
                _ = try await evaluate(controller, "window.dispatchEvent(new CustomEvent('vq:native-back',{cancelable:true}));true")
                _ = try await wait(controller, "document.querySelector('.native-more-games')?.open&&!document.querySelector('.native-more-games>details')?.open", "nested_back")
                _ = try await evaluate(controller, "window.dispatchEvent(new CustomEvent('vq:native-back',{cancelable:true}));true")
                _ = try await wait(controller, "!document.querySelector('.native-more-games')?.open", "more_back")
                _ = try await evaluate(controller, "document.querySelector('[data-native-game=memory]').click();true")
                _ = try await wait(controller, "document.body.dataset.nativeScreen==='game'&&typeof mode==='string'&&mode==='extra'&&getComputedStyle(document.getElementById('native-tabbar')).display==='none'", "memory_intro")
                _ = try await evaluate(controller, "document.querySelector('.native-shell-back').click();true")
                _ = try await inspect(controller, page: "index.html", locale: "en", home: true)
                _ = try await evaluate(controller, "setTimeout(()=>document.querySelector('[data-native-game=logic]').click(),0);true")
                _ = try await inspect(controller, page: "member-login.html", locale: "en", home: false)
                _ = try await wait(controller, "(()=>{const v=new URLSearchParams(location.search).get('next');if(!v)return false;const u=new URL(v,location.href);return u.protocol==='capacitor:'&&u.hostname==='localhost'&&!u.port&&!u.username&&!u.password&&u.pathname==='/index.html'&&u.searchParams.get('quiz')==='logic'&&u.searchParams.get('lang')==='en'&&document.body.dataset.nativeAccount==='signed-out'})()", "logic_signin_continuation")
                _ = try await evaluate(controller, "setTimeout(()=>document.querySelector('[data-native-tab=premium]').click(),0);true")
                _ = try await inspect(controller, page: "plans.html", locale: "en", home: false)
                _ = try await wait(controller, "(()=>{const a=document.getElementById('native-account-action');if(!a||a.hidden)return false;const u=new URL(a.href);return u.protocol==='capacitor:'&&u.hostname==='localhost'&&u.pathname==='/member-login.html'&&u.searchParams.get('lang')==='en'&&u.searchParams.get('next')==='plans.html'})()", "plans_account_action")
                _ = try await evaluate(controller, "setTimeout(()=>document.querySelector('[data-native-tab=account]').click(),0);true")
                _ = try await inspect(controller, page: "member-login.html", locale: "en", home: false)
                _ = try await evaluate(controller, "setTimeout(()=>document.querySelector('[data-native-tab=home]').click(),0);true")
                var report = try await inspect(controller, page: "index.html", locale: "en", home: true)
                let navigation = navigationBoundaryPassed()
                report["native_navigation_boundary_passed"] = navigation
                report["seven_language_home_checks"] = homes
                report["illustrated_navigation_passed"] = true
                report["game_back_passed"] = true
                report["more_nested_back_passed"] = true
                report["control_activation"] = "WKWebView DOM controls; not physical touch or authenticated play"
                report["passed"] = navigation && homes.count == 7
                write(report)
            } catch {
                write(["passed": false, "failure": String(describing: error)])
            }
        }
    }

    private static func failure(_ message: String) -> NSError {
        NSError(domain: "ViralQuizSimulatorSmoke", code: 1, userInfo: [NSLocalizedDescriptionKey: message])
    }

    private static func evaluate(_ controller: CAPBridgeViewController, _ script: String) async throws -> Any {
        guard let webView = controller.webView else { throw failure("missing_webview") }
        return try await webView.evaluateJavaScript(script)
    }

    private static func wait(_ controller: CAPBridgeViewController, _ condition: String, _ stage: String) async throws -> Bool {
        for _ in 0..<160 {
            if let result = try? await evaluate(controller, "Boolean(\(condition))"), result as? Bool == true { return true }
            try await Task.sleep(nanoseconds: 250_000_000)
        }
        throw failure("timeout_" + stage)
    }

    private static func inspect(_ controller: CAPBridgeViewController, page: String, locale: String, home: Bool) async throws -> [String: Any] {
        let script = """
        (()=>{
          const pathMatches=location.pathname==='/\(page)'||('\(page)'==='index.html'&&\(home ? "true" : "false")&&location.pathname==='/');
          if(!window.VQNative||!window.VQLocale||document.documentElement.dataset.localeReady!=='true'||!pathMatches||VQLocale.get()!=='\(locale)'||!document.querySelector('#native-tabbar'))return null;
          if(!window.__vqIOSPreviewBridge){window.__vqIOSPreviewBridge='pending';VQNative.plugin?.readiness?.().then(r=>{window.__vqIOSPreviewBridge=r.platform==='apple_storekit2'&&r.purchasesEnabled===false&&r.clientEntitlementGranted===false?'closed':'invalid'}).catch(()=>window.__vqIOSPreviewBridge='invalid');}
          if(window.__vqIOSPreviewBridge==='pending')return null;
          const tabs=[...document.querySelectorAll('#native-tabbar>a')],paths={home:'/index.html',premium:'/plans.html',account:'/member-login.html'};
          const routes=tabs.length===3&&tabs.every(a=>{const u=new URL(a.href);return u.protocol==='capacitor:'&&u.hostname==='localhost'&&!u.port&&!u.username&&!u.password&&u.pathname===paths[a.dataset.nativeTab]&&u.searchParams.get('lang')==='\(locale)'})&&VQNative.routeLink('https://checkout.stripe.com/test')===null;
          const clean=VQNative.session()===null,layout=document.documentElement.scrollWidth<=document.documentElement.clientWidth;
          const gate=window.__vqIOSPreviewBridge==='closed',local=location.protocol==='capacitor:'&&location.hostname==='localhost'&&!location.port;
          const report={passed:clean&&layout&&gate&&local&&routes,session_absent:clean,no_horizontal_overflow:layout,native_purchase_gate_closed:gate,local_routes_valid:routes,locale:VQLocale.get(),scheme:location.protocol,host:location.hostname,origin:String(location.origin),url_origin:new URL(location.href).origin};
          if(\(home ? "true" : "false")){
            const art=document.querySelector('.native-daily-top .hero-art img'),cards=[...document.querySelectorAll('.native-featured-games>.tile')];
            if(!art?.complete||!art.naturalWidth||cards.length!==4)return null;
            const box=n=>n.getBoundingClientRect(),r=cards.map(box),a=box(art);
            const images=cards.every(c=>{const cover=c.querySelector('svg.cover'),title=c.querySelector('b');if(!cover||!title)return false;const x=box(cover),t=box(title),b=box(c);return x.width>80&&Math.abs(x.width/x.height-2)<0.1&&t.top>=x.bottom-1&&t.left>=b.left&&t.right<=b.right+1&&t.bottom<=b.bottom+1});
            const grid=Math.abs(r[0].top-r[1].top)<2&&Math.abs(r[2].top-r[3].top)<2&&r[1].left>r[0].left&&r[2].top>=r[0].bottom;
            const header=box(document.querySelector('.native-shell-header')),tabBottom=Math.max(...tabs.map(t=>box(t).bottom));
            report.illustrated_home_passed=images&&grid&&a.width>=88&&a.height>=88;
            report.viewport_width=document.documentElement.clientWidth;report.header_top=header.top;report.tab_content_bottom=tabBottom;
            report.passed=report.passed&&report.illustrated_home_passed;
          }
          return report;
        })()
        """
        for _ in 0..<160 {
            if var report = try? await evaluate(controller, script) as? [String: Any] {
                guard report["passed"] as? Bool == true else { throw failure("page_check_failed_\(page)_\(locale): \(report)") }
                if home {
                    guard let web = controller.webView, let window = web.window,
                          let width = report["viewport_width"] as? Double,
                          let headerTop = report["header_top"] as? Double,
                          let tabBottom = report["tab_content_bottom"] as? Double, width > 0 else { throw failure("safe_area_not_ready") }
                    let frame = web.convert(web.bounds, to: window), scale = frame.width / CGFloat(width)
                    let top = frame.minY + CGFloat(headerTop) * scale, bottom = frame.minY + CGFloat(tabBottom) * scale
                    let safe = top >= window.safeAreaInsets.top - 2 && bottom <= window.bounds.height - window.safeAreaInsets.bottom + 2
                    report["native_safe_area_passed"] = safe
                    report["safe_area_top"] = window.safeAreaInsets.top
                    report["safe_area_bottom"] = window.safeAreaInsets.bottom
                    guard safe else { throw failure("safe_area_overlap_\(locale)") }
                }
                return report
            }
            try await Task.sleep(nanoseconds: 250_000_000)
        }
        let observed = (try? await evaluate(controller, "JSON.stringify({pathname:location.pathname,locale:window.VQLocale?.get()||null,locale_ready:document.documentElement.dataset.localeReady||null,tab_count:document.querySelectorAll('#native-tabbar>a').length})")) as? String ?? "unavailable"
        throw failure("page_not_ready_\(page)_\(locale): \(observed)")
    }

    private static func screenshot(_ controller: CAPBridgeViewController, name: String) async throws {
        guard let web = controller.webView,
              let directory = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first else { throw failure("missing_snapshot_destination") }
        let image = try await web.takeSnapshot(configuration: nil)
        guard let data = image.pngData() else { throw failure("snapshot_encoding") }
        try data.write(to: directory.appendingPathComponent(name), options: [.atomic])
    }

    private static func navigationBoundaryPassed() -> Bool {
        let local = URL(string: "capacitor://localhost/plans.html")!
        guard ViralQuizStoreKitPlugin.navigationDecision(for: local, isTopLevel: true) == false else { return false }
        for value in ["capacitor://localhost.evil.invalid/", "capacitor://localhost:8443/",
                      "capacitor://user@localhost/", "capacitor://other.invalid/",
                      "https://checkout.stripe.com/test", "https://playviralquiz.com:8443/",
                      "https://checkout.stripe.com./test", "javascript:alert(1)"] {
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
