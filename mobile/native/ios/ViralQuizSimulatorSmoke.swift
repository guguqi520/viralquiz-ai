// Included only in the generated simulator preview, never in Android.
// This observer reads the public homepage and the real native closed gate.
#if DEBUG && targetEnvironment(simulator)
import Foundation

@MainActor
enum VQSimulatorSmoke {
    static func start(_ controller: CAPBridgeViewController) {
        guard ProcessInfo.processInfo.environment["VQ_SIMULATOR_SMOKE"] == "1" else { return }
        poll(controller, remaining: 120)
    }

    private static func poll(_ controller: CAPBridgeViewController, remaining: Int) {
        guard remaining > 0 else {
            write(["passed": false, "failure": "public_runtime_not_ready"])
            return
        }
        let script = """
        (()=>{
          if(!window.VQNative||!window.VQLocale||document.documentElement.dataset.localeReady!=='true'||!document.querySelector('#hero-title'))return null;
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
          return {passed:clean&&layout&&gate&&local&&routes,session_absent:clean,no_horizontal_overflow:layout,
            native_purchase_gate_closed:gate,local_routes_valid:routes,locale:VQLocale.get(),
            scheme:location.protocol,host:location.hostname,origin:String(location.origin),url_origin:new URL(location.href).origin};
        })()
        """
        controller.webView?.evaluateJavaScript(script) { result, _ in
            if var report = result as? [String: Any] {
                let navigation = navigationBoundaryPassed()
                report["native_navigation_boundary_passed"] = navigation
                report["passed"] = report["passed"] as? Bool == true && navigation
                write(report)
            } else {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
                    poll(controller, remaining: remaining - 1)
                }
            }
        }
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
