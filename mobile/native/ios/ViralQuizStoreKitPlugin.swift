// Compiled in the generated Capacitor 9 SwiftUI application.
// StoreKit 2 catalogue only; no purchase, transaction finishing or access grant.
import StoreKit
import Capacitor
import WebKit

@objc(ViralQuizStoreKitPlugin)
public final class ViralQuizStoreKitPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ViralQuizStoreKitPlugin"
    public let jsName = "ViralQuizBilling"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "readiness", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "queryProducts", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise)
    ]

    // Proposed StoreKit product identifiers; registration and sandbox QA
    // must be completed independently of the web Stripe catalogue.
    private static let expectedTypes: [String: Product.ProductType] = [
        "general_premium_monthly_apple": .autoRenewable,
        "general_premium_annual_apple": .autoRenewable,
        "general_pass_3d_apple": .nonRenewable
    ]

    // Apply the same boundary to programmatic and user-initiated navigation.
    // nil delegates approved external links to Capacitor's system-browser path.
    static func navigationDecision(for url: URL, isTopLevel: Bool) -> NSNumber? {
        guard let parts = URLComponents(url: url, resolvingAgainstBaseURL: false),
              parts.user == nil, parts.password == nil else { return true }
        let scheme = parts.scheme?.lowercased()
        let host = parts.host?.lowercased()
        let billingHost = host?.trimmingCharacters(in: CharacterSet(charactersIn: "."))
        if billingHost == "stripe.com" || billingHost?.hasSuffix(".stripe.com") == true { return true }
        if scheme == "capacitor", host == "localhost", parts.port == nil { return false }
        guard isTopLevel else { return true }
        if scheme == "https", let host, !host.isEmpty {
            if host == "playviralquiz.com", let port = parts.port, port != 443 { return true }
            return nil
        }
        if (scheme == "mailto" || scheme == "tel"), !parts.path.isEmpty { return nil }
        return true
    }

    public override func shouldOverrideLoad(_ navigationAction: WKNavigationAction) -> NSNumber? {
        guard let url = navigationAction.request.url else { return true }
        let topLevel = navigationAction.targetFrame == nil || navigationAction.targetFrame?.isMainFrame == true
        return Self.navigationDecision(for: url, isTopLevel: topLevel)
    }

    @objc public func readiness(_ call: CAPPluginCall) {
        call.resolve([
            "platform": "apple_storekit2",
            "purchasesEnabled": false,
            "serverVerificationRequired": true,
            "clientEntitlementGranted": false,
            "adultAccess": false
        ])
    }

    @objc public func queryProducts(_ call: CAPPluginCall) {
        Task { @MainActor in
            do {
                let expected = Self.expectedTypes
                let products = try await Product.products(for: Array(expected.keys))
                let available: [[String: Any]] = products.compactMap { product in
                    guard let expectedType = expected[product.id],
                          product.type == expectedType else { return nil }
                    return [
                        "id": product.id,
                        "title": product.displayName,
                        "displayPrice": product.displayPrice,
                        "type": expectedType == .autoRenewable ? "subscription" : "non_renewing_subscription"
                    ]
                }.sorted { ($0["id"] as? String ?? "") < ($1["id"] as? String ?? "") }
                let found = Set(available.compactMap { $0["id"] as? String })
                call.resolve([
                    "products": available,
                    "missingProductIds": Set(expected.keys).subtracting(found).sorted(),
                    "purchasesEnabled": false,
                    "entitlementGranted": false,
                    "adultAccess": false
                ])
            } catch {
                call.reject("storekit_catalog_unavailable")
            }
        }
    }

    @objc public func purchase(_ call: CAPPluginCall) {
        call.reject("native_purchase_release_not_approved")
    }
}

// Capacitor 9 hosts the bridge controller from its SwiftUI entry point.
final class VQStoreKitBridgeViewController: CAPBridgeViewController {
    override func webView(with frame: CGRect, configuration: WKWebViewConfiguration) -> WKWebView {
        // Capacitor replaces the content controller after webViewConfiguration;
        // this later hook sees the controller that the real WKWebView will keep.
        VQLocaleSnapshot.install(on: configuration.userContentController)
        return super.webView(with: frame, configuration: configuration)
    }

    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(ViralQuizStoreKitPlugin())
        bridge?.registerPluginInstance(ViralQuizRemindersPlugin())
        bridge?.registerPluginInstance(ViralQuizUpdatesPlugin())
        NotificationCenter.default.addObserver(self, selector: #selector(refreshLocaleSnapshot),
            name: UIApplication.didBecomeActiveNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(refreshLocaleSnapshot),
            name: NSLocale.currentLocaleDidChangeNotification, object: nil)
    }

    @objc nonisolated private func refreshLocaleSnapshot() {
        Task { @MainActor [weak self] in
            guard let webView = self?.webView else { return }
            VQLocaleSnapshot.install(on: webView.configuration.userContentController)
            // Snapshot only: the active question and its language remain untouched.
            webView.evaluateJavaScript(VQLocaleSnapshot.source(), completionHandler: nil)
        }
    }

    deinit { NotificationCenter.default.removeObserver(self) }
}
