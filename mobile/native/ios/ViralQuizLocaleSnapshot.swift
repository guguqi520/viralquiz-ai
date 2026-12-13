// Read-only ordered host languages, injected before the shared locale core runs.
import Foundation
import WebKit

enum VQLocaleSnapshot {
    private static let marker = "/* VQ_NATIVE_LOCALE_SNAPSHOT_V1 */"

    static func languages() -> [String] {
        var seen = Set<String>()
        return Locale.preferredLanguages.prefix(32).filter { value in
            value.utf8.count <= 64 &&
            value.range(of: "^[A-Za-z]{2,8}(?:[-_][A-Za-z0-9]{1,8})*$", options: .regularExpression) != nil &&
            seen.insert(value.lowercased().replacingOccurrences(of: "_", with: "-")).inserted
        }
    }

    static func source() -> String {
        let data = (try? JSONSerialization.data(withJSONObject: languages())) ?? Data("[]".utf8)
        let json = String(data: data, encoding: .utf8) ?? "[]"
        return marker + "\n(()=>{let url;try{url=new URL(location.href);}catch{return;}if(url.protocol==='capacitor:'&&url.hostname==='localhost'&&!url.port&&!url.username&&!url.password){window.__VQ_NATIVE_LANGUAGES__=" + json + ";window.dispatchEvent(new Event('vq:native-locale-snapshot'));}})();"
    }

    @MainActor static func install(on controller: WKUserContentController) {
        // Keep every existing Capacitor/application script in its original order.
        let retained = controller.userScripts.filter { !$0.source.hasPrefix(marker) }
        controller.removeAllUserScripts()
        controller.addUserScript(WKUserScript(source: source(), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        for script in retained { controller.addUserScript(script) }
    }
}
