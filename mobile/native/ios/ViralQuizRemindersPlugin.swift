// Local-only notifications. No cloud task, purchase, credentials or identity text.
import UserNotifications
import Capacitor

@objc(ViralQuizRemindersPlugin)
public final class ViralQuizRemindersPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ViralQuizRemindersPlugin"
    public let jsName = "ViralQuizReminders"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "enable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sync", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "disable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearAccount", returnType: CAPPluginReturnPromise)
    ]
    private let storeKey = "vq_local_reminders_v1"
    private let prefix = "vq.daily.v1."
    private var revision: String {
        get { UserDefaults.standard.string(forKey: storeKey + ".revision") ?? "" }
        set { UserDefaults.standard.set(newValue, forKey: storeKey + ".revision") }
    }
    private var pendingEnable = false
    private let center = UNUserNotificationCenter.current()
    private struct Invalid: Error { let code: String }
    private func invalid(_ code: String = "reminder_invalid") -> Invalid { Invalid(code: code) }
    private func read() -> [String: Any] { UserDefaults.standard.dictionary(forKey: storeKey) ?? [:] }
    private func write(_ state: [String: Any]) { UserDefaults.standard.set(state, forKey: storeKey) }
    private func owner(_ call: CAPPluginCall) throws -> String {
        guard let value = call.getString("accountKey"), value.range(of: "^[a-f0-9]{64}$", options: .regularExpression) != nil else {
            throw invalid("reminder_account_required")
        }
        return value
    }
    private func calendar(_ zone: String) throws -> Calendar {
        guard (TimeZone.knownTimeZoneIdentifiers.contains(zone) || zone == "UTC"), let tz = TimeZone(identifier: zone) else { throw invalid() }
        var cal = Calendar(identifier: .gregorian); cal.timeZone = tz; return cal
    }
    private func day(_ date: Date, _ cal: Calendar) -> String {
        let c = cal.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
    }
    private func validDay(_ value: String) -> Bool {
        if value.isEmpty { return true }
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.timeZone = TimeZone(secondsFromGMT: 0)
        f.dateFormat = "yyyy-MM-dd"; f.isLenient = false
        guard value.count == 10, let parsed = f.date(from: value) else { return false }
        return f.string(from: parsed) == value
    }
    private func iso(_ date: Date) -> String { ISO8601DateFormatter().string(from: date) }
    private func validate(_ call: CAPPluginCall, enabling: Bool) throws -> [String: Any] {
        let key = try owner(call), previous = read()
        guard let zone = call.getString("timeZone") else { throw invalid() }
        let cal = try calendar(zone)
        guard let raw = call.getString("serverNow") else { throw invalid() }
        let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        guard let server = f.date(from: raw) ?? ISO8601DateFormatter().date(from: raw) else { throw invalid() }
        guard abs(server.timeIntervalSinceNow) <= 600 else { throw invalid("reminder_clock_out_of_sync") }
        let completed = call.getString("completedDate") ?? ""
        guard validDay(completed), completed <= day(server, cal) else { throw invalid() }
        var next: [String: Any] = ["accountKey": key, "timeZone": zone, "completedDate": completed]
        let same = previous["accountKey"] as? String == key
        for (name, limit) in [("time", 5), ("title", 80), ("body", 240)] {
            let value = call.getString(name) ?? (!enabling && same ? previous[name] as? String : nil)
            if let value {
                guard !value.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty, value.unicodeScalars.count <= limit,
                      value.rangeOfCharacter(from: .controlCharacters) == nil else { throw invalid() }
                if name == "time", value.range(of: "^(?:[01][0-9]|2[0-3]):[0-5][0-9]$", options: .regularExpression) == nil { throw invalid() }
                next[name] = value
            } else if enabling { throw invalid() }
        }
        if same { next["completedDate"] = max(completed, previous["completedDate"] as? String ?? "") }
        return next
    }
    private func permission(_ settings: UNNotificationSettings) -> String {
        switch settings.authorizationStatus {
        case .authorized, .provisional, .ephemeral: return "granted"
        case .notDetermined: return "prompt"
        default: return "denied"
        }
    }
    @MainActor private func cancelOwned(_ expected: String) async throws {
        let pending = await center.pendingNotificationRequests()
        guard expected == revision else { throw invalid("reminder_cancelled") }
        center.removePendingNotificationRequests(withIdentifiers: pending.map(\.identifier).filter { $0.hasPrefix(prefix) })
        let delivered = await center.deliveredNotifications()
        guard expected == revision else { throw invalid("reminder_cancelled") }
        center.removeDeliveredNotifications(withIdentifiers: delivered.map { $0.request.identifier }.filter { $0.hasPrefix(prefix) })
    }
    // Past queued entries may have fired while the process was stopped. Preserve
    // the day-only cap before removing them, even if a user already dismissed one.
    private func deliveryCap(_ state: [String: Any]) -> String {
        var result = state["handledDate"] as? String ?? ""
        for (date, at) in state["planned"] as? [String: Double] ?? [:] where at <= Date().timeIntervalSince1970 {
            result = max(result, date)
        }
        return result
    }
    @MainActor private func schedule(_ expected: String) async throws {
        var state = read()
        let cap = deliveryCap(state)
        state["handledDate"] = cap; state["planned"] = [String: Double](); write(state)
        try await cancelOwned(expected)
        guard expected == revision else { throw invalid("reminder_cancelled") }
        guard state["enabled"] as? Bool == true else { return }
        let settings = await center.notificationSettings()
        guard expected == revision else { throw invalid("reminder_cancelled") }
        guard permission(settings) == "granted" else { state["enabled"] = false; write(state); return }
        guard let zone = state["timeZone"] as? String, let time = state["time"] as? String,
              let title = state["title"] as? String, let body = state["body"] as? String else { throw invalid() }
        let cal = try calendar(zone), now = Date()
        let timeParts = time.split(separator: ":").compactMap { Int($0) }
        guard timeParts.count == 2 else { throw invalid() }
        let skip = max(cap, state["completedDate"] as? String ?? "")
        var planned: [String: Double] = [:]
        for offset in 0..<30 {
            guard let target = cal.date(byAdding: .day, value: offset, to: cal.startOfDay(for: now)),
                  let at = cal.date(bySettingHour: timeParts[0], minute: timeParts[1], second: 0, of: target,
                                    matchingPolicy: .nextTimePreservingSmallerComponents, repeatedTimePolicy: .first, direction: .forward) else { continue }
            let date = day(target, cal)
            guard at > now, day(at, cal) == date, date > skip else { continue }
            var components = cal.dateComponents([.year, .month, .day, .hour, .minute, .second], from: at)
            components.calendar = cal; components.timeZone = cal.timeZone
            let content = UNMutableNotificationContent(); content.title = title; content.body = body; content.sound = .default
            let id = prefix + expected + "." + date
            // Persist before enqueue: a crash errs on the side of skipping a day,
            // never doubling today's notification after a restart/reconfiguration.
            planned[date] = at.timeIntervalSince1970; state["planned"] = planned; write(state)
            do {
                try await center.add(UNNotificationRequest(identifier: id, content: content,
                    trigger: UNCalendarNotificationTrigger(dateMatching: components, repeats: false)))
            } catch { center.removePendingNotificationRequests(withIdentifiers: [id]); throw invalid("reminder_unavailable") }
            guard expected == revision else {
                center.removePendingNotificationRequests(withIdentifiers: [id]); throw invalid("reminder_cancelled")
            }
        }
    }
    @MainActor private func statusResult(_ key: String) async throws -> [String: Any] {
        let expected = revision
        let settings = await center.notificationSettings(), state = read()
        guard expected == revision else { throw invalid("reminder_cancelled") }
        let mine = state["accountKey"] as? String == key
        let enabled = mine && state["enabled"] as? Bool == true && permission(settings) == "granted"
        let pending = await center.pendingNotificationRequests()
        guard expected == revision else { throw invalid("reminder_cancelled") }
        let own = enabled ? pending.filter { $0.identifier.hasPrefix(prefix) } : []
        let next = own.compactMap { ($0.trigger as? UNCalendarNotificationTrigger)?.nextTriggerDate() }.min()
        return ["available": true, "platform": "ios", "permission": permission(settings), "enabled": enabled,
                "time": mine ? state["time"] as? String ?? "" : "", "timeZone": mine ? state["timeZone"] as? String ?? "" : "",
                "scheduledCount": own.count, "nextAt": next.map { iso($0) } as Any? ?? NSNull(), "horizonDays": 30]
    }
    private func reject(_ call: CAPPluginCall, _ error: Error) { call.reject((error as? Invalid)?.code ?? "reminder_unavailable") }
    @objc public func status(_ call: CAPPluginCall) {
        Task { @MainActor in
            do { let key = try owner(call); call.resolve(try await statusResult(key)) } catch { reject(call, error) }
        }
    }
    @objc public func enable(_ call: CAPPluginCall) {
        Task { @MainActor in
            do {
                var next = try validate(call, enabling: true)
                guard !pendingEnable else { throw invalid("reminder_busy") }
                pendingEnable = true; defer { pendingEnable = false }
                revision = UUID().uuidString; let expected = revision
                let settings = await center.notificationSettings()
                guard expected == revision else { throw invalid("reminder_cancelled") }
                var granted = permission(settings) == "granted"
                if settings.authorizationStatus == .notDetermined {
                    granted = try await center.requestAuthorization(options: [.alert, .sound])
                }
                guard expected == revision else { throw invalid("reminder_cancelled") }
                let old = read(); next["handledDate"] = deliveryCap(old); next["planned"] = old["planned"]
                next["enabled"] = granted; write(next)
                try await schedule(expected)
                call.resolve(try await statusResult(try owner(call)))
            } catch { reject(call, error) }
        }
    }
    @objc public func sync(_ call: CAPPluginCall) {
        Task { @MainActor in
            do {
                var next = try validate(call, enabling: false), old = read()
                revision = UUID().uuidString; let expected = revision
                let same = old["accountKey"] as? String == next["accountKey"] as? String
                next["enabled"] = same && old["enabled"] as? Bool == true
                next["handledDate"] = deliveryCap(old); next["planned"] = old["planned"]; write(next)
                try await schedule(expected)
                call.resolve(try await statusResult(try owner(call)))
            } catch { reject(call, error) }
        }
    }
    @MainActor private func stop(_ call: CAPPluginCall, forget: Bool) async {
        do {
            revision = UUID().uuidString; let expected = revision
            let old = read(); var next: [String: Any] = forget ? [:] : old
            next["enabled"] = false; next["handledDate"] = deliveryCap(old); next["planned"] = [String: Double](); write(next)
            try await cancelOwned(expected); call.resolve(["enabled": false])
        } catch { reject(call, error) }
    }
    @objc public func disable(_ call: CAPPluginCall) { Task { @MainActor in await stop(call, forget: false) } }
    @objc public func clearAccount(_ call: CAPPluginCall) { Task { @MainActor in await stop(call, forget: true) } }
}
