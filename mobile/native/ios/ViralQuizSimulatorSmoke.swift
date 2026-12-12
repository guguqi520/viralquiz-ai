// Included only in the generated simulator preview, never in Android.
// Activates real WKWebView controls without accounts, purchases or fake sessions.
#if DEBUG && targetEnvironment(simulator)
import Foundation
import UIKit

@MainActor
enum VQSimulatorSmoke {
    private enum CaptureLocale: String {
        case english = "en"
        case simplifiedChinese = "zh-CN"
    }

    // This file is separate from the final acceptance receipt. A phase breadcrumb
    // is written synchronously before an await, including when WebKit never replies.
    @MainActor
    private final class Progress {
        let controller: CAPBridgeViewController
        let started = ProcessInfo.processInfo.systemUptime
        let budget: Double
        let mode: String
        let requestedLocale: String?
        var phase = "starting"
        var phaseStatus = "started"
        var phaseStarted: Double
        var sequence = 0
        var currentLocale: String?
        var currentPage: String?
        var completedChecks: [String] = []
        var homes: [[String: Any]] = []

        init(_ controller: CAPBridgeViewController, storeCapture: Bool, locale: String?) {
            self.controller = controller
            budget = storeCapture ? 75 : 160
            mode = storeCapture ? "store_capture" : "ordinary_preview"
            requestedLocale = locale
            phaseStarted = ProcessInfo.processInfo.systemUptime
        }

        var remaining: Double { max(0, started + budget - ProcessInfo.processInfo.systemUptime) }

        func record(_ phase: String, _ status: String, startedAt: Double? = nil,
                    locale: String? = nil, page: String? = nil,
                    diagnostics: [String: Any]? = nil, error: String? = nil) {
            let now = ProcessInfo.processInfo.systemUptime
            if self.phase != phase || status == "started" { phaseStarted = startedAt ?? now }
            else if let startedAt { phaseStarted = startedAt }
            self.phase = phase
            phaseStatus = status
            sequence += 1
            if let locale { currentLocale = locale }
            if let page { currentPage = page }
            if status == "completed", !completedChecks.contains(phase) { completedChecks.append(phase) }
            var report: [String: Any] = [
                "schema_version": "vq_ios_simulator_smoke_progress_v1", "final_acceptance": false,
                "inspection_mode": mode, "requested_locale": requestedLocale.map { $0 as Any } ?? NSNull(),
                "phase": phase, "phase_status": status, "phase_sequence": sequence,
                "elapsed_seconds": rounded(now - started), "phase_elapsed_seconds": rounded(now - phaseStarted),
                "current_locale": currentLocale.map { $0 as Any } ?? NSNull(), "current_page": currentPage.map { $0 as Any } ?? NSNull(),
                "completed_checks": completedChecks, "completed_home_checks": homes.map(progressHome),
                "native_layout": VQSimulatorSmoke.nativeLayout(controller)
            ]
            if let diagnostics { report["layout_diagnostics"] = diagnostics }
            if let error { report["failure"] = error }
            VQSimulatorSmoke.write(report, fileName: "ios-simulator-smoke-progress.json")
        }

        private func rounded(_ value: Double) -> Double { (max(0, value) * 1000).rounded() / 1000 }

        private func progressHome(_ report: [String: Any]) -> [String: Any] {
            // Home facts and geometry only; omit URL/origin fields from progress.
            let keys: Set<String> = ["passed", "document_time_origin", "document_ready_state", "session_absent",
                "no_horizontal_overflow", "native_purchase_gate_closed", "local_routes_valid", "locale", "document_locale",
                "page_path", "screen_width", "screen_height", "device_pixel_ratio", "home_localized", "illustrated_home_passed",
                "viewport_width", "header_top", "tab_content_bottom", "layout_diagnostics", "layout_stable_samples",
                "web_view_loading", "native_safe_area_passed", "safe_area_top", "safe_area_bottom",
                "native_safe_area_measurement", "locale_document"]
            return report.filter { keys.contains($0.key) }
        }
    }

    // Both callbacks run on the main actor. Clearing the continuation before
    // resuming makes late WebKit callbacks and a simultaneous timeout harmless.
    @MainActor
    private final class JavaScriptCompletion {
        private var continuation: CheckedContinuation<Any, Error>?
        private var timeoutTask: Task<Void, Never>?

        init(_ continuation: CheckedContinuation<Any, Error>) { self.continuation = continuation }

        func startTimeout(_ seconds: Double) {
            timeoutTask = Task { @MainActor [self] in
                do { try await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000)) }
                catch { return }
                finish(.failure(VQSimulatorSmoke.failure("javascript_evaluation_timeout")))
            }
        }

        func finish(_ result: Result<Any, Error>) {
            guard let continuation else { return }
            self.continuation = nil
            timeoutTask?.cancel()
            timeoutTask = nil
            continuation.resume(with: result)
        }
    }

    static func start(_ controller: CAPBridgeViewController) {
        let environment = ProcessInfo.processInfo.environment
        guard environment["VQ_SIMULATOR_SMOKE"] == "1" else { return }
        let storeCapture = environment["VQ_SIMULATOR_MODE"] == "store_capture"
        guard environment["VQ_SIMULATOR_MODE"] == nil || storeCapture else {
            write(["passed": false, "failure": "invalid_inspection_mode"])
            return
        }
        let captureLocale: CaptureLocale?
        if storeCapture {
            guard let value = environment["VQ_SIMULATOR_LOCALE"], let locale = CaptureLocale(rawValue: value) else {
                write(["passed": false, "failure": "invalid_capture_locale", "inspection_mode": "store_capture"])
                return
            }
            captureLocale = locale
        } else {
            guard environment["VQ_SIMULATOR_LOCALE"] == nil else {
                write(["passed": false, "failure": "capture_locale_requires_store_capture_mode"])
                return
            }
            captureLocale = nil
        }
        Task { @MainActor in
            let progress = Progress(controller, storeCapture: storeCapture, locale: captureLocale?.rawValue)
            var context: [String: Any] = ["inspection_mode": progress.mode,
                                          "requested_locale": captureLocale.map { $0.rawValue as Any } ?? NSNull()]
            progress.record("starting", "started")
            do {
                if let locale = captureLocale?.rawValue {
                    _ = try await stage(progress, "capture_initial_home_wait", locale: locale, page: "index.html") {
                        try await wait(controller, "window.VQNative&&window.VQLocale&&document.documentElement.dataset.localeReady==='true'&&document.querySelector('select[data-locale-selector]')&&document.querySelector('.native-shell-header')&&document.querySelectorAll('.native-featured-games>.tile').length===4", "capture_home_ready", progress: progress)
                    }
                    // Read-only baseline before the ordinary language control reloads the page.
                    context["before_locale_selection_layout_diagnostics"] = try await stage(progress, "capture_baseline_layout") {
                        await layoutDiagnostics(controller, progress: progress)
                    }
                    let document = try await selectLocale(controller, locale: locale, forceReload: true,
                                                          progress: progress, phasePrefix: "capture")
                    context["locale_document"] = document
                    var report = try await inspect(controller, page: "index.html", locale: locale, home: true,
                                                   requireLocaleQuery: true, expectedDocumentOrigin: document["time_origin"] as? Double,
                                                   progress: progress, phase: "capture_inspect")
                    let navigation = navigationBoundaryPassed()
                    report["native_navigation_boundary_passed"] = navigation
                    report["passed"] = report["passed"] as? Bool == true && navigation
                    report["control_activation"] = "Homepage locale selector only; not seven-language navigation or authenticated play"
                    report.merge(context) { _, new in new }
                    progress.record("final_receipt", "completed")
                    write(report)
                    return
                }
                for locale in ["en", "zh-CN", "ja", "es", "fr", "de", "pt-BR"] {
                    let prefix = "home_" + locale.lowercased().replacingOccurrences(of: "-", with: "_")
                    let document = try await selectLocale(controller, locale: locale, progress: progress, phasePrefix: prefix)
                    var report = try await inspect(controller, page: "index.html", locale: locale, home: true,
                                                   expectedDocumentOrigin: document["time_origin"] as? Double,
                                                   progress: progress, phase: prefix + "_inspect")
                    report["locale_document"] = document
                    progress.homes.append(report)
                    try await stage(progress, prefix + "_snapshot") {
                        try await screenshot(controller, name: "iphone-home-\(locale).png")
                    }
                }
                _ = try await selectLocale(controller, locale: "en", progress: progress, phasePrefix: "reset_english")
                _ = try await inspect(controller, page: "index.html", locale: "en", home: true,
                                      progress: progress, phase: "reset_english_inspect")
                _ = try await stage(progress, "more_open_request") {
                    try await evaluate(controller, "document.querySelector('.native-more-games>summary').click();true", progress: progress)
                }
                _ = try await stage(progress, "more_open_wait") {
                    try await wait(controller, "document.querySelector('.native-more-games')?.open", "more_open", progress: progress)
                }
                _ = try await stage(progress, "nested_more_open_request") {
                    try await evaluate(controller, "document.querySelector('.native-more-games>details>summary').click();true", progress: progress)
                }
                _ = try await stage(progress, "nested_more_open_wait") {
                    try await wait(controller, "document.querySelector('.native-more-games')?.open&&document.querySelector('.native-more-games>details')?.open", "nested_more_open", progress: progress)
                }
                _ = try await stage(progress, "nested_back_request") {
                    try await evaluate(controller, "window.dispatchEvent(new CustomEvent('vq:native-back',{cancelable:true}));true", progress: progress)
                }
                _ = try await stage(progress, "nested_back_wait") {
                    try await wait(controller, "document.querySelector('.native-more-games')?.open&&!document.querySelector('.native-more-games>details')?.open", "nested_back", progress: progress)
                }
                _ = try await stage(progress, "more_back_request") {
                    try await evaluate(controller, "window.dispatchEvent(new CustomEvent('vq:native-back',{cancelable:true}));true", progress: progress)
                }
                _ = try await stage(progress, "more_back_wait") {
                    try await wait(controller, "!document.querySelector('.native-more-games')?.open", "more_back", progress: progress)
                }
                _ = try await stage(progress, "memory_entry_request") {
                    try await evaluate(controller, "document.querySelector('[data-native-game=memory]').click();true", progress: progress)
                }
                _ = try await stage(progress, "memory_entry_wait") {
                    try await wait(controller, "document.body.dataset.nativeScreen==='game'&&typeof mode==='string'&&mode==='extra'&&getComputedStyle(document.getElementById('native-tabbar')).display==='none'", "memory_intro", progress: progress)
                }
                _ = try await stage(progress, "memory_back_request") {
                    try await evaluate(controller, "document.querySelector('.native-shell-back').click();true", progress: progress)
                }
                _ = try await inspect(controller, page: "index.html", locale: "en", home: true,
                                      progress: progress, phase: "memory_back_inspect")
                context["game_back_passed"] = true
                context["more_nested_back_passed"] = true
                _ = try await stage(progress, "logic_login_request", page: "member-login.html") {
                    try await evaluate(controller, "setTimeout(()=>document.querySelector('[data-native-game=logic]').click(),0);true", progress: progress)
                }
                _ = try await inspect(controller, page: "member-login.html", locale: "en", home: false,
                                      progress: progress, phase: "logic_login_inspect")
                _ = try await stage(progress, "logic_signin_continuation") {
                    try await wait(controller, "(()=>{const v=new URLSearchParams(location.search).get('next');if(!v)return false;const u=new URL(v,location.href);return u.protocol==='capacitor:'&&u.hostname==='localhost'&&!u.port&&!u.username&&!u.password&&u.pathname==='/index.html'&&u.searchParams.get('quiz')==='logic'&&u.searchParams.get('lang')==='en'&&document.body.dataset.nativeAccount==='signed-out'})()", "logic_signin_continuation", progress: progress)
                }
                _ = try await stage(progress, "premium_request", page: "plans.html") {
                    try await evaluate(controller, "setTimeout(()=>document.querySelector('[data-native-tab=premium]').click(),0);true", progress: progress)
                }
                _ = try await inspect(controller, page: "plans.html", locale: "en", home: false,
                                      progress: progress, phase: "premium_inspect")
                _ = try await stage(progress, "plans_account_action") {
                    try await wait(controller, "(()=>{const a=document.getElementById('native-account-action');if(!a||a.hidden)return false;const u=new URL(a.href);return u.protocol==='capacitor:'&&u.hostname==='localhost'&&u.pathname==='/member-login.html'&&u.searchParams.get('lang')==='en'&&u.searchParams.get('next')==='plans.html'})()", "plans_account_action", progress: progress)
                }
                _ = try await stage(progress, "account_request", page: "member-login.html") {
                    try await evaluate(controller, "setTimeout(()=>document.querySelector('[data-native-tab=account]').click(),0);true", progress: progress)
                }
                _ = try await inspect(controller, page: "member-login.html", locale: "en", home: false,
                                      progress: progress, phase: "account_inspect")
                let focusChecks = try await signInFocusChecks(controller, progress: progress)
                context["sign_in_focus_checks"] = focusChecks
                _ = try await stage(progress, "final_home_request", page: "index.html") {
                    try await evaluate(controller, "setTimeout(()=>document.querySelector('[data-native-tab=home]').click(),0);true", progress: progress)
                }
                var report = try await inspect(controller, page: "index.html", locale: "en", home: true,
                                               progress: progress, phase: "final_home_inspect")
                let navigation = navigationBoundaryPassed()
                report["native_navigation_boundary_passed"] = navigation
                report["seven_language_home_checks"] = progress.homes
                report["illustrated_navigation_passed"] = true
                report["game_back_passed"] = true
                report["more_nested_back_passed"] = true
                report["sign_in_focus_checks"] = focusChecks
                report["control_activation"] = "WKWebView DOM controls; not physical touch or authenticated play"
                report["passed"] = navigation && progress.homes.count == 7
                report.merge(context) { _, new in new }
                progress.record("final_receipt", "completed")
                write(report)
            } catch {
                // Commit the primary error before any further WebKit await.
                let failedPhase = progress.phase
                let code = safeFailureCode(error)
                var report = (error as NSError).userInfo["smoke_report"] as? [String: Any] ?? [:]
                let hasFailedGeometry = report["layout_diagnostics"] != nil
                report["passed"] = false
                report["failure"] = code
                report["failed_phase"] = failedPhase
                report["seven_language_home_checks"] = progress.homes
                if !hasFailedGeometry {
                    report["layout_diagnostics"] = ["schema_version": 1, "web": ["unavailable": true],
                                                     "native": nativeLayout(controller)]
                }
                report.merge(context) { _, new in new }
                progress.record(failedPhase, "failed", error: code)
                write(report)
                if !hasFailedGeometry {
                    let diagnostics = await layoutDiagnostics(controller, progress: progress, timeout: 2)
                    report["layout_diagnostics"] = diagnostics
                    write(report)
                    progress.record(failedPhase, "failed", diagnostics: diagnostics, error: code)
                }
            }
        }
    }

    private static func failure(_ message: String, report: [String: Any]? = nil) -> NSError {
        var info: [String: Any] = [NSLocalizedDescriptionKey: message]
        if let report { info["smoke_report"] = report }
        return NSError(domain: "ViralQuizSimulatorSmoke", code: 1, userInfo: info)
    }

    private static func safeFailureCode(_ error: Error) -> String {
        let native = error as NSError
        let raw = native.domain == "ViralQuizSimulatorSmoke" ? native.localizedDescription : "observer_operation_failed"
        // No WebKit exception/source text or filesystem errors enter progress.
        let token = raw.split(separator: ":", maxSplits: 1).first.map(String.init) ?? "observer_operation_failed"
        return String(token.lowercased().unicodeScalars.map { scalar -> Character in
            let value = scalar.value
            return (97...122).contains(value) || (48...57).contains(value) || value == 95 ? Character(String(scalar)) : "_"
        }.prefix(120))
    }

    private static func stage<T>(_ progress: Progress, _ phase: String, locale: String? = nil, page: String? = nil,
                                 _ operation: () async throws -> T) async throws -> T {
        let started = ProcessInfo.processInfo.systemUptime
        progress.record(phase, "started", locale: locale, page: page)
        guard progress.remaining > 0 else { throw failure("observer_deadline_exceeded") }
        let result = try await operation()
        progress.record(phase, "completed", startedAt: started, locale: locale, page: page)
        return result
    }

    private static func evaluate(_ controller: CAPBridgeViewController, _ script: String, progress: Progress,
                                 timeout: Double = 5, deadline: Double? = nil) async throws -> Any {
        guard let webView = controller.webView else { throw failure("missing_webview") }
        guard progress.remaining > 0 else { throw failure("observer_deadline_exceeded") }
        let available = min(timeout, min(progress.remaining, deadline.map { max(0, $0 - ProcessInfo.processInfo.systemUptime) } ?? timeout))
        guard available > 0 else { throw failure("operation_deadline_exceeded") }
        return try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Any, Error>) in
            let completion = JavaScriptCompletion(continuation)
            completion.startTimeout(available)
            webView.evaluateJavaScript(script) { value, error in
                if error != nil { completion.finish(.failure(failure("javascript_evaluation_failed"))) }
                else { completion.finish(.success(value ?? NSNull())) }
            }
        }
    }

    private static func wait(_ controller: CAPBridgeViewController, _ condition: String, _ stage: String,
                             progress: Progress) async throws -> Bool {
        let deadline = ProcessInfo.processInfo.systemUptime + min(40, progress.remaining)
        while ProcessInfo.processInfo.systemUptime < deadline {
            if let result = try? await evaluate(controller, "Boolean(\(condition))", progress: progress, deadline: deadline),
               result as? Bool == true { return true }
            try await Task.sleep(nanoseconds: 250_000_000)
        }
        guard progress.remaining > 0 else { throw failure("observer_deadline_exceeded") }
        throw failure("timeout_" + stage)
    }

    private static func inspect(_ controller: CAPBridgeViewController, page: String, locale: String, home: Bool,
                                requireLocaleQuery: Bool = false, expectedDocumentOrigin: Double? = nil,
                                progress: Progress, phase: String) async throws -> [String: Any] {
        let started = ProcessInfo.processInfo.systemUptime
        progress.record(phase, "started", locale: locale, page: page)
        let deadline = started + min(40, progress.remaining)
        let documentOrigin = expectedDocumentOrigin.map { String($0) } ?? "null"
        let script = """
        (()=>{
          const expectedOrigin=\(documentOrigin);
          if(document.readyState!=='complete'||(expectedOrigin!==null&&performance.timeOrigin!==expectedOrigin))return null;
          const pathMatches=location.pathname==='/\(page)'||('\(page)'==='index.html'&&\(home ? "true" : "false")&&location.pathname==='/');
          if(!window.VQNative||!window.VQLocale||document.documentElement.dataset.localeReady!=='true'||!pathMatches||VQLocale.get()!=='\(locale)'||!document.querySelector('#native-tabbar')||(\(requireLocaleQuery ? "true" : "false")&&new URL(location.href).searchParams.get('lang')!=='\(locale)'))return null;
          if(!window.__vqIOSPreviewBridge){window.__vqIOSPreviewBridge='pending';VQNative.plugin?.readiness?.().then(r=>{window.__vqIOSPreviewBridge=r.platform==='apple_storekit2'&&r.purchasesEnabled===false&&r.clientEntitlementGranted===false?'closed':'invalid'}).catch(()=>window.__vqIOSPreviewBridge='invalid');}
          if(window.__vqIOSPreviewBridge==='pending')return null;
          const tabs=[...document.querySelectorAll('#native-tabbar>a')],paths={home:'/index.html',premium:'/plans.html',account:'/member-login.html'};
          const routes=tabs.length===3&&tabs.every(a=>{const u=new URL(a.href);return u.protocol==='capacitor:'&&u.hostname==='localhost'&&!u.port&&!u.username&&!u.password&&u.pathname===paths[a.dataset.nativeTab]&&u.searchParams.get('lang')==='\(locale)'})&&VQNative.routeLink('https://checkout.stripe.com/test')===null;
          const clean=VQNative.session()===null,layout=document.documentElement.scrollWidth<=document.documentElement.clientWidth;
          const gate=window.__vqIOSPreviewBridge==='closed',local=location.protocol==='capacitor:'&&location.hostname==='localhost'&&!location.port;
          const report={passed:clean&&layout&&gate&&local&&routes,document_time_origin:performance.timeOrigin,document_ready_state:document.readyState,session_absent:clean,no_horizontal_overflow:layout,native_purchase_gate_closed:gate,local_routes_valid:routes,locale:VQLocale.get(),document_locale:document.documentElement.lang,page_path:location.pathname,screen_width:screen.width,screen_height:screen.height,device_pixel_ratio:devicePixelRatio,scheme:location.protocol,host:location.hostname,origin:String(location.origin),url_origin:new URL(location.href).origin};
          if(\(home ? "true" : "false")){
            const art=document.querySelector('.native-daily-top .hero-art img'),cards=[...document.querySelectorAll('.native-featured-games>.tile')];
            if(!art?.complete||!art.naturalWidth||cards.length!==4)return null;
            const localized=document.documentElement.lang==='\(locale)'&&document.querySelector('select[data-locale-selector]')?.value==='\(locale)'&&document.querySelector('#hero-title')?.textContent===VQLocale.message('nativeShell.daily')&&document.querySelector('.native-daily-note')?.textContent===VQLocale.message('nativeShell.dailyNote');
            if(!localized)return null;
            report.home_localized=localized;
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
        var previousGeometry: Data?
        var stableSamples = 0
        while ProcessInfo.processInfo.systemUptime < deadline {
            if controller.webView?.isLoading == false,
               var report = try? await evaluate(controller, script, progress: progress, deadline: deadline) as? [String: Any] {
                let diagnostics = await layoutDiagnostics(controller, progress: progress, deadline: deadline)
                report["layout_diagnostics"] = diagnostics
                let sample: [String: Any] = ["layout": diagnostics, "document": report["document_time_origin"] ?? NSNull(),
                                             "header": report["header_top"] ?? NSNull(), "tabs": report["tab_content_bottom"] ?? NSNull()]
                guard JSONSerialization.isValidJSONObject(sample) else { throw failure("invalid_layout_json") }
                let geometry = try JSONSerialization.data(withJSONObject: sample, options: [.sortedKeys])
                stableSamples = geometry == previousGeometry && controller.webView?.isLoading == false ? stableSamples + 1 : 1
                previousGeometry = geometry
                if stableSamples < 3 {
                    try await Task.sleep(nanoseconds: 250_000_000)
                    continue
                }
                report["layout_stable_samples"] = stableSamples
                report["web_view_loading"] = false
                guard report["passed"] as? Bool == true else { throw failure("page_check_failed_\(page)_\(locale)", report: report) }
                if home {
                    guard let web = controller.webView, let window = web.window,
                          let width = report["viewport_width"] as? Double,
                          let headerTop = report["header_top"] as? Double,
                          let tabBottom = report["tab_content_bottom"] as? Double, width > 0 else { throw failure("safe_area_not_ready", report: report) }
                    let frame = web.convert(web.bounds, to: window), scale = frame.width / CGFloat(width)
                    let top = frame.minY + CGFloat(headerTop) * scale, bottom = frame.minY + CGFloat(tabBottom) * scale
                    let safe = top >= window.safeAreaInsets.top - 2 && bottom <= window.bounds.height - window.safeAreaInsets.bottom + 2
                    report["native_safe_area_passed"] = safe
                    report["safe_area_top"] = window.safeAreaInsets.top
                    report["safe_area_bottom"] = window.safeAreaInsets.bottom
                    report["native_safe_area_measurement"] = ["units": "points", "header_top_in_window": Double(top),
                        "tab_content_bottom_in_window": Double(bottom), "css_to_native_scale": Double(scale)]
                    guard safe else {
                        report["passed"] = false
                        throw failure("safe_area_overlap_\(locale)", report: report)
                    }
                }
                progress.record(phase, "completed", startedAt: started, diagnostics: diagnostics)
                return report
            }
            previousGeometry = nil
            stableSamples = 0
            try await Task.sleep(nanoseconds: 250_000_000)
        }
        guard progress.remaining > 0 else { throw failure("observer_deadline_exceeded") }
        throw failure("page_not_ready_\(page)_\(locale)")
    }

    private static func selectLocale(_ controller: CAPBridgeViewController, locale: String, forceReload: Bool = false,
                                     progress: Progress, phasePrefix: String) async throws -> [String: Any] {
        _ = try await stage(progress, phasePrefix + "_locale_selector", locale: locale, page: "index.html") {
            try await wait(controller, "document.readyState==='complete'&&window.VQLocale&&document.documentElement.dataset.localeReady==='true'&&document.querySelector('select[data-locale-selector]')", "locale_selector", progress: progress)
        }
        let identity = try await stage(progress, phasePrefix + "_locale_identity") {
            try await evaluate(controller, "({time_origin:performance.timeOrigin,locale:VQLocale.get()})", progress: progress)
        }
        guard let before = identity as? [String: Any],
              let timeOrigin = before["time_origin"] as? Double, timeOrigin.isFinite, timeOrigin > 0 else {
            throw failure("missing_document_identity")
        }
        let reload = forceReload || (before["locale"] as? String) != locale
        if reload {
            _ = try await stage(progress, phasePrefix + "_locale_request") {
                try await evaluate(controller, "(()=>{const s=document.querySelector('select[data-locale-selector]');s.value='\(locale)';setTimeout(()=>s.dispatchEvent(new Event('change',{bubbles:true})),0);return true})()", progress: progress)
            }
        }
        let previousTimeOrigin = reload ? timeOrigin : -1
        let readyScript = """
        (()=>{
          const previous=\(previousTimeOrigin);
          return document.readyState==='complete'&&performance.timeOrigin>0&&performance.timeOrigin!==previous&&
            !!window.VQLocale&&VQLocale.get()==='\(locale)'&&document.documentElement.dataset.localeReady==='true'&&
            document.querySelector('select[data-locale-selector]')?.value==='\(locale)'&&
            (\(reload ? "true" : "false")===false||new URL(location.href).searchParams.get('lang')==='\(locale)');
        })()
        """
        return try await stage(progress, phasePrefix + "_locale_new_document") {
            let deadline = ProcessInfo.processInfo.systemUptime + min(40, progress.remaining)
            while ProcessInfo.processInfo.systemUptime < deadline {
                if controller.webView?.isLoading == false,
                   let ready = try? await evaluate(controller, readyScript, progress: progress, deadline: deadline), ready as? Bool == true,
                   let current = try? await evaluate(controller, "performance.timeOrigin", progress: progress, deadline: deadline) as? Double,
                   current.isFinite, current > 0 {
                    return ["reload_requested": reload, "new_document_observed": reload && current != timeOrigin,
                            "before_time_origin": timeOrigin, "time_origin": current, "document_ready_state": "complete"]
                }
                try await Task.sleep(nanoseconds: 250_000_000)
            }
            guard progress.remaining > 0 else { throw failure("observer_deadline_exceeded") }
            throw failure("locale_new_document_not_ready_\(locale)")
        }
    }

    private static func signInFocusChecks(_ controller: CAPBridgeViewController, progress: Progress) async throws -> [String: Any] {
        // Exercise the actual empty public form without typing or submitting.
        _ = try await stage(progress, "signin_form_wait", locale: "en", page: "member-login.html") {
            try await wait(controller, "document.getElementById('email')?.type==='email'&&document.getElementById('email').value===''&&VQNative.session()===null", "empty_signin_form", progress: progress)
        }
        _ = try await stage(progress, "signin_focus_request") {
            try await evaluate(controller, "document.getElementById('email').focus({preventScroll:true});true", progress: progress)
        }
        _ = try await stage(progress, "signin_focus_wait") {
            try await wait(controller, "document.activeElement===document.getElementById('email')&&document.body.classList.contains('native-keyboard')&&getComputedStyle(document.getElementById('native-tabbar')).display==='none'", "signin_focus_hides_tabs", progress: progress)
        }
        let focused = try await stage(progress, "signin_focus_layout") {
            await layoutDiagnostics(controller, progress: progress)
        }
        _ = try await stage(progress, "signin_blur_request") {
            try await evaluate(controller, "document.getElementById('email').blur();true", progress: progress)
        }
        _ = try await stage(progress, "signin_blur_wait") {
            try await wait(controller, "document.activeElement!==document.getElementById('email')&&!document.body.classList.contains('native-keyboard')&&getComputedStyle(document.getElementById('native-tabbar')).display!=='none'&&document.getElementById('email').value===''", "signin_blur_restores_tabs", progress: progress)
        }
        let blurred = try await stage(progress, "signin_blur_layout") {
            await layoutDiagnostics(controller, progress: progress)
        }
        return ["input_focus_passed": true, "tabbar_hidden_while_focused": true, "tabbar_restored_after_blur": true,
                "credentials_entered": false, "software_keyboard_verified": false,
                "activation": "Programmatic DOM focus/blur; software keyboard not independently verified",
                "focused_layout_diagnostics": focused, "blurred_layout_diagnostics": blurred]
    }

    // Diagnostic only: no scrolling, style changes, text, query strings or account data.
    private static let webLayoutScript = """
    (()=>{
      const bounds=node=>{if(!node)return null;const r=node.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};
      const main=document.querySelector('body>main'),viewport=window.visualViewport;
      return {units:'css_pixels',scroll_y:window.scrollY,inner_height:window.innerHeight,
        document_client_height:document.documentElement.clientHeight,
        visual_viewport:viewport?{offset_top:viewport.offsetTop,page_top:viewport.pageTop,width:viewport.width,height:viewport.height,scale:viewport.scale}:null,
        main_padding_top:main?getComputedStyle(main).paddingTop:null,main_bounds:bounds(main),
        header_bounds:bounds(document.querySelector('.native-shell-header')),brand_bounds:bounds(document.querySelector('.native-shell-header .brand'))};
    })()
    """

    private static func layoutDiagnostics(_ controller: CAPBridgeViewController, progress: Progress,
                                          timeout: Double = 5, deadline: Double? = nil) async -> [String: Any] {
        let web = (try? await evaluate(controller, webLayoutScript, progress: progress, timeout: timeout, deadline: deadline)) as? [String: Any]
        return ["schema_version": 1, "web": web ?? ["unavailable": true], "native": nativeLayout(controller)]
    }

    private static func nativeLayout(_ controller: CAPBridgeViewController) -> [String: Any] {
        var result: [String: Any] = ["units": "points", "controller": NSNull(), "web_view": NSNull(), "window": NSNull()]
        if let view = controller.viewIfLoaded { result["controller"] = viewGeometry(view) }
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
            if let window = webView.window { geometry["frame_in_window"] = rect(webView.convert(webView.bounds, to: window)) }
            result["web_view"] = geometry
        }
        if let window = controller.viewIfLoaded?.window ?? controller.webView?.window { result["window"] = viewGeometry(window) }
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

    private static func write(_ report: [String: Any], fileName: String = "ios-simulator-smoke.json") {
        let isProgress = fileName == "ios-simulator-smoke-progress.json"
        guard isProgress || fileName == "ios-simulator-smoke.json",
              let directory = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first else {
            print("VQ_SIMULATOR_EVIDENCE_DESTINATION_UNAVAILABLE")
            return
        }
        let fallback: [String: Any] = isProgress
            ? ["schema_version": "vq_ios_simulator_smoke_progress_v1", "final_acceptance": false,
               "phase": "evidence_serialization", "phase_status": "failed", "failure": "progress_serialization_failed"]
            : ["passed": false, "failure": "report_serialization_failed"]
        let valid = JSONSerialization.isValidJSONObject(report)
        let data = valid ? (try? JSONSerialization.data(withJSONObject: report, options: [.sortedKeys])) : nil
        guard let encoded = data ?? (try? JSONSerialization.data(withJSONObject: fallback, options: [.sortedKeys])) else {
            print("VQ_SIMULATOR_EVIDENCE_ENCODING_FAILED")
            return
        }
        let destination = directory.appendingPathComponent(fileName)
        do { try encoded.write(to: destination, options: [.atomic]) }
        catch {
            // A write failure remains a failure. Do not print paths or NSError text.
            let minimal: [String: Any] = isProgress
                ? ["schema_version": "vq_ios_simulator_smoke_progress_v1", "final_acceptance": false,
                   "phase": "evidence_write", "phase_status": "failed", "failure": "progress_write_failed"]
                : ["passed": false, "failure": "report_write_failed"]
            if let retry = try? JSONSerialization.data(withJSONObject: minimal, options: [.sortedKeys]) {
                do { try retry.write(to: destination, options: [.atomic]) }
                catch { print("VQ_SIMULATOR_EVIDENCE_WRITE_FAILED") }
            }
        }
    }

}
#endif
