// Read public Apple catalogue metadata; opening the App Store never proves installation.
import Foundation

// Foundation-only rules are also compiled by the offline macOS tests.
enum VQAppleUpdateLookup {
    static let maximumBytes = 1_048_576
    static let maximumSafeInteger: UInt64 = 9_007_199_254_740_991
    enum Invalid: Error { case response, version, url, country }

    // ISO 3166-1 alpha-3 -> alpha-2. StoreKit supplies alpha-3; Search needs alpha-2.
    // These are country identifiers only, never inferred from IP or UI language.
    private static let countries = Dictionary(uniqueKeysWithValues:
        "ABW:AW AFG:AF AGO:AO AIA:AI ALA:AX ALB:AL AND:AD ARE:AE ARG:AR ARM:AM ASM:AS ATA:AQ ATF:TF ATG:AG AUS:AU AUT:AT AZE:AZ BDI:BI BEL:BE BEN:BJ BES:BQ BFA:BF BGD:BD BGR:BG BHR:BH BHS:BS BIH:BA BLM:BL BLR:BY BLZ:BZ BMU:BM BOL:BO BRA:BR BRB:BB BRN:BN BTN:BT BVT:BV BWA:BW CAF:CF CAN:CA CCK:CC CHE:CH CHL:CL CHN:CN CIV:CI CMR:CM COD:CD COG:CG COK:CK COL:CO COM:KM CPV:CV CRI:CR CUB:CU CUW:CW CXR:CX CYM:KY CYP:CY CZE:CZ DEU:DE DJI:DJ DMA:DM DNK:DK DOM:DO DZA:DZ ECU:EC EGY:EG ERI:ER ESH:EH ESP:ES EST:EE ETH:ET FIN:FI FJI:FJ FLK:FK FRA:FR FRO:FO FSM:FM GAB:GA GBR:GB GEO:GE GGY:GG GHA:GH GIB:GI GIN:GN GLP:GP GMB:GM GNB:GW GNQ:GQ GRC:GR GRD:GD GRL:GL GTM:GT GUF:GF GUM:GU GUY:GY HKG:HK HMD:HM HND:HN HRV:HR HTI:HT HUN:HU IDN:ID IMN:IM IND:IN IOT:IO IRL:IE IRN:IR IRQ:IQ ISL:IS ISR:IL ITA:IT JAM:JM JEY:JE JOR:JO JPN:JP KAZ:KZ KEN:KE KGZ:KG KHM:KH KIR:KI KNA:KN KOR:KR KWT:KW LAO:LA LBN:LB LBR:LR LBY:LY LCA:LC LIE:LI LKA:LK LSO:LS LTU:LT LUX:LU LVA:LV MAC:MO MAF:MF MAR:MA MCO:MC MDA:MD MDG:MG MDV:MV MEX:MX MHL:MH MKD:MK MLI:ML MLT:MT MMR:MM MNE:ME MNG:MN MNP:MP MOZ:MZ MRT:MR MSR:MS MTQ:MQ MUS:MU MWI:MW MYS:MY MYT:YT NAM:NA NCL:NC NER:NE NFK:NF NGA:NG NIC:NI NIU:NU NLD:NL NOR:NO NPL:NP NRU:NR NZL:NZ OMN:OM PAK:PK PAN:PA PCN:PN PER:PE PHL:PH PLW:PW PNG:PG POL:PL PRI:PR PRK:KP PRT:PT PRY:PY PSE:PS PYF:PF QAT:QA REU:RE ROU:RO RUS:RU RWA:RW SAU:SA SDN:SD SEN:SN SGP:SG SGS:GS SHN:SH SJM:SJ SLB:SB SLE:SL SLV:SV SMR:SM SOM:SO SPM:PM SRB:RS SSD:SS STP:ST SUR:SR SVK:SK SVN:SI SWE:SE SWZ:SZ SXM:SX SYC:SC SYR:SY TCA:TC TCD:TD TGO:TG THA:TH TJK:TJ TKL:TK TKM:TM TLS:TL TON:TO TTO:TT TUN:TN TUR:TR TUV:TV TWN:TW TZA:TZ UGA:UG UKR:UA UMI:UM URY:UY USA:US UZB:UZ VAT:VA VCT:VC VEN:VE VGB:VG VIR:VI VNM:VN VUT:VU WLF:WF WSM:WS YEM:YE ZAF:ZA ZMB:ZM ZWE:ZW".split(separator: " ").map { pair in
            (String(pair.prefix(3)), String(pair.suffix(2)).lowercased())
        })

    static func country(_ storefrontCode: String?) -> String? {
        guard let code = storefrontCode, code.utf8.count == 3,
              code.utf8.allSatisfy({ (65...90).contains($0) || (97...122).contains($0) }) else { return nil }
        return countries[code.uppercased()]
    }

    static func integer(_ text: String) -> UInt64? {
        guard !text.isEmpty, text.utf8.count <= 16,
              text.utf8.allSatisfy({ (48...57).contains($0) }),
              text == "0" || text.first != "0", let value = UInt64(text),
              value <= maximumSafeInteger else { return nil }
        return value
    }

    static func version(_ text: String) throws -> [Int] {
        let pieces = text.split(separator: ".", omittingEmptySubsequences: false)
        guard (1...4).contains(pieces.count) else { throw Invalid.version }
        return try pieces.map { piece in
            guard (1...6).contains(piece.utf8.count),
                  piece.utf8.allSatisfy({ (48...57).contains($0) }),
                  piece == "0" || piece.first != "0", let value = Int(piece) else { throw Invalid.version }
            return value
        }
    }

    static func compare(_ left: String, _ right: String) throws -> Int {
        let a = try version(left), b = try version(right)
        for index in 0..<max(a.count, b.count) {
            let first = index < a.count ? a[index] : 0
            let second = index < b.count ? b[index] : 0
            if first != second { return first < second ? -1 : 1 }
        }
        return 0
    }

    static func requestURL(country: String, trackID: UInt64?) throws -> URL {
        guard countries.values.contains(country) else { throw Invalid.country }
        var parts = URLComponents()
        parts.scheme = "https"; parts.host = "itunes.apple.com"
        if let trackID {
            guard trackID > 0, trackID <= maximumSafeInteger else { throw Invalid.response }
            parts.path = "/lookup"
            parts.queryItems = [URLQueryItem(name: "id", value: String(trackID))]
        } else {
            parts.path = "/search"
            parts.queryItems = [URLQueryItem(name: "term", value: "ViralQuiz"), URLQueryItem(name: "limit", value: "50")]
        }
        parts.queryItems! += [URLQueryItem(name: "entity", value: "software"), URLQueryItem(name: "country", value: country)]
        guard let url = parts.url else { throw Invalid.url }
        return url
    }

    struct Record: Sendable {
        let trackID: UInt64
        let latestVersion: String
        let minimumOSVersion: String?
        let storeURL: URL
    }
    private struct Envelope: Decodable {
        let resultCount: Int
        let results: [Result]
    }
    private struct Result: Decodable {
        let wrapperType: String?
        let kind: String?
        let bundleId: String?
        let trackId: UInt64?
        let version: String?
        let minimumOsVersion: String?
        let trackViewUrl: String?
    }

    static func officialURL(_ value: String, trackID: UInt64, country: String) throws -> URL {
        guard value.utf8.count <= 2048, countries.values.contains(country),
              let parts = URLComponents(string: value), parts.scheme?.lowercased() == "https",
              parts.host?.lowercased() == "apps.apple.com", parts.port == nil,
              parts.user == nil, parts.password == nil, parts.fragment == nil,
              !parts.path.unicodeScalars.contains(where: { $0.value < 32 || $0.value == 127 }),
              !parts.percentEncodedPath.lowercased().contains("%2f"),
              !parts.percentEncodedPath.lowercased().contains("%5c") else { throw Invalid.url }
        var segments = parts.path.split(separator: "/", omittingEmptySubsequences: false).map(String.init)
        guard segments.first == "", !segments.dropFirst().contains("") else { throw Invalid.url }
        segments.removeFirst()
        if segments.first == country { segments.removeFirst() }
        guard (2...3).contains(segments.count), segments.first == "app",
              segments.last == "id\(trackID)",
              !segments.contains("."), !segments.contains(".."),
              let canonical = URL(string: "https://apps.apple.com/\(country)/app/id\(trackID)") else { throw Invalid.url }
        // Discard provider query/tracking parameters; a JS caller never supplies this URL.
        return canonical
    }

    static func record(data: Data, bundleID: String, country: String, expectedTrackID: UInt64? = nil) throws -> Record? {
        guard !data.isEmpty, data.count <= maximumBytes else { throw Invalid.response }
        let envelope = try JSONDecoder().decode(Envelope.self, from: data)
        guard envelope.resultCount == envelope.results.count, (0...50).contains(envelope.resultCount),
              expectedTrackID == nil || envelope.resultCount <= 1 else { throw Invalid.response }
        let matches = envelope.results.filter { $0.bundleId == bundleID }
        if matches.isEmpty {
            if expectedTrackID != nil && envelope.resultCount != 0 { throw Invalid.response }
            return nil
        }
        guard matches.count == 1, let found = matches.first,
              found.wrapperType == "software", found.kind == "software",
              let trackID = found.trackId, trackID > 0, trackID <= maximumSafeInteger,
              expectedTrackID == nil || expectedTrackID == trackID,
              let latestVersion = found.version, let storeURL = found.trackViewUrl else { throw Invalid.response }
        _ = try version(latestVersion)
        if let minimum = found.minimumOsVersion { _ = try version(minimum) }
        return Record(trackID: trackID, latestVersion: latestVersion, minimumOSVersion: found.minimumOsVersion,
                      storeURL: try officialURL(storeURL, trackID: trackID, country: country))
    }

    static func availability(_ record: Record?, currentVersion: String, operatingSystemVersion: String) throws -> String {
        _ = try version(currentVersion)
        guard let record else { return "unavailable" }
        if let minimum = record.minimumOSVersion, try compare(minimum, operatingSystemVersion) > 0 { return "unavailable" }
        return try compare(record.latestVersion, currentVersion) > 0 ? "available" : "up_to_date"
    }
}

#if canImport(Capacitor) && canImport(UIKit) && canImport(StoreKit)
import Capacitor
import UIKit
import StoreKit

private final class VQUpdateNoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

@objc(ViralQuizUpdatesPlugin)
public final class ViralQuizUpdatesPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ViralQuizUpdatesPlugin"
    public let jsName = "ViralQuizUpdates"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "check", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startUpdate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "completeUpdate", returnType: CAPPluginReturnPromise)
    ]

    private struct Snapshot: Sendable {
        let currentVersion: String
        let currentBuild: Int
        let state: String
        var latestVersion: String? = nil
        var storeURL: URL? = nil
        var reason: String? = nil
        var payload: [String: Any] {
            var value: [String: Any] = ["platform": "ios", "currentVersion": currentVersion,
                "currentBuild": currentBuild, "state": state, "flexibleAllowed": false, "storeOnly": true]
            if let latestVersion { value["latestVersion"] = latestVersion }
            if let reason { value["reason"] = reason }
            return value
        }
    }
    @MainActor private var cached: (key: String, checkedAt: Date, value: Snapshot)?
    @MainActor private var pending: (id: UUID, key: String, task: Task<Snapshot, Never>)?
    @MainActor private var openingStore = false

    @MainActor private func base(_ state: String, reason: String? = nil) -> Snapshot {
        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "unknown"
        let rawBuild = Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? ""
        return Snapshot(currentVersion: version, currentBuild: Int(VQAppleUpdateLookup.integer(rawBuild) ?? 0),
                        state: state, reason: reason)
    }

    @MainActor private func trustedPage() -> Bool {
        guard let url = bridge?.webView?.url, let parts = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return false }
        return parts.scheme == "capacitor" && parts.host == "localhost" && parts.port == nil && parts.user == nil && parts.password == nil
    }

    @MainActor private func readStatus(force: Bool) async -> Snapshot {
        guard trustedPage(), Bundle.main.bundleIdentifier == "com.playviralquiz.mobile" else { return base("unavailable", reason: "app_context_unavailable") }
        let current = base("unavailable")
        guard (try? VQAppleUpdateLookup.version(current.currentVersion)) != nil,
              let rawBuild = Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String,
              VQAppleUpdateLookup.integer(rawBuild) != nil else { return base("unavailable", reason: "app_version_unavailable") }
        let storefront = await Storefront.current
        guard let country = VQAppleUpdateLookup.country(storefront?.countryCode) else { return base("unavailable", reason: "storefront_unavailable") }
        let key = country + ":" + current.currentVersion + ":" + String(current.currentBuild)
        if let pending, pending.key == key { return await pending.task.value }
        if let cached, cached.key == key {
            let age = Date().timeIntervalSince(cached.checkedAt)
            if age >= 0 && age < (force ? 60 : 900) { return cached.value }
        }
        let id = UUID()
        let task = Task { @MainActor in await self.lookup(country: country, current: current) }
        pending = (id, key, task)
        let value = await task.value
        if pending?.id == id {
            pending = nil
            cached = (key, Date(), value)
        }
        return value
    }

    @MainActor private func lookup(country: String, current: Snapshot) async -> Snapshot {
        let cacheKey = "vq.apple.update.track." + country
        let cachedID = UserDefaults.standard.string(forKey: cacheKey).flatMap(VQAppleUpdateLookup.integer).flatMap { $0 > 0 ? $0 : nil }
        do {
            let url = try VQAppleUpdateLookup.requestURL(country: country, trackID: cachedID)
            let config = URLSessionConfiguration.ephemeral
            config.timeoutIntervalForRequest = 6; config.timeoutIntervalForResource = 8
            config.httpCookieStorage = nil; config.httpShouldSetCookies = false; config.urlCache = nil
            config.requestCachePolicy = .reloadIgnoringLocalCacheData
            let session = URLSession(configuration: config, delegate: VQUpdateNoRedirect(), delegateQueue: nil)
            defer { session.invalidateAndCancel() }
            var request = URLRequest(url: url)
            request.setValue("application/json", forHTTPHeaderField: "Accept")
            let (bytes, response) = try await session.bytes(for: request)
            guard let http = response as? HTTPURLResponse, http.statusCode == 200, http.url == url,
                  http.expectedContentLength <= Int64(VQAppleUpdateLookup.maximumBytes) else { return base("failed", reason: "lookup_failed") }
            var data = Data()
            for try await byte in bytes {
                guard data.count < VQAppleUpdateLookup.maximumBytes else { return base("failed", reason: "invalid_store_response") }
                data.append(byte)
            }
            let record = try VQAppleUpdateLookup.record(data: data, bundleID: "com.playviralquiz.mobile", country: country, expectedTrackID: cachedID)
            let state = try VQAppleUpdateLookup.availability(record, currentVersion: current.currentVersion, operatingSystemVersion: UIDevice.current.systemVersion)
            if let record { UserDefaults.standard.set(String(record.trackID), forKey: cacheKey) }
            else if cachedID != nil { UserDefaults.standard.removeObject(forKey: cacheKey) }
            return Snapshot(currentVersion: current.currentVersion, currentBuild: current.currentBuild, state: state,
                            latestVersion: record?.latestVersion, storeURL: state == "available" ? record?.storeURL : nil,
                            reason: state == "unavailable" ? (record == nil ? "not_published" : "unsupported_os") : nil)
        } catch is VQAppleUpdateLookup.Invalid {
            UserDefaults.standard.removeObject(forKey: cacheKey)
            return base("failed", reason: "invalid_store_response")
        } catch is DecodingError {
            return base("failed", reason: "invalid_store_response")
        } catch {
            return base("failed", reason: "lookup_failed")
        }
    }

    @objc public func check(_ call: CAPPluginCall) {
        Task { @MainActor in
            let value = await readStatus(force: call.getBool("force") ?? false)
            call.resolve(value.payload)
            notifyListeners("updateState", data: value.payload)
        }
    }

    @objc public func startUpdate(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard !openingStore else { call.resolve(base("unavailable", reason: "store_open_in_progress").payload); return }
            openingStore = true
            defer { openingStore = false }
            // The caller cannot supply a store ID or URL. Refresh the validated native record.
            cached = nil
            let value = await readStatus(force: true)
            let storefront = await Storefront.current
            guard trustedPage(), value.state == "available", let url = value.storeURL else { call.resolve(value.payload); return }
            guard let country = VQAppleUpdateLookup.country(storefront?.countryCode), url.path.hasPrefix("/" + country + "/app/") else {
                call.resolve(base("unavailable", reason: "storefront_changed").payload); return
            }
            let opened = await UIApplication.shared.open(url, options: [:])
            var payload = value.payload
            payload["storeOpened"] = opened
            if !opened { payload["state"] = "failed"; payload["reason"] = "store_open_failed" }
            // The state stays available: opening a store never means the app was updated.
            call.resolve(payload)
        }
    }

    @objc public func completeUpdate(_ call: CAPPluginCall) {
        Task { @MainActor in call.resolve(base("unavailable", reason: "store_install_required").payload) }
    }
}
#endif
