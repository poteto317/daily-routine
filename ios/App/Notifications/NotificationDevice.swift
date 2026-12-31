import CryptoKit
import UserNotifications

enum NotificationPermission {
    case checking, undetermined, denied, quiet, allowed, unavailable
    var allowed: Bool { self == .allowed || self == .quiet }
}

struct DeliveredNotice {
    let id: String
    let date: Date
    let remote: Bool

    init(id: String, date: Date, remote: Bool) {
        self.id = id
        self.date = date
        self.remote = remote
    }

    init(_ notification: UNNotification) {
        let request = notification.request
        self.init(id: request.identifier, date: notification.date,
                  remote: request.trigger is UNPushNotificationTrigger &&
                    request.content.title == DeviceNotice.routineTitle &&
                    request.content.userInfo["gcm.message_id"] != nil)
    }
}

@MainActor
protocol NotificationDevice {
    func permission() async -> NotificationPermission
    func authorize() async throws
    func pendingRequests() async -> [UNNotificationRequest]
    func history() async -> [DeliveredNotice]
    func add(_ request: UNNotificationRequest) async throws
    func remove(pending: Set<String>, shown: Set<String>)
}

extension NotificationDevice {
    func pendingIDs() async -> Set<String> {
        Set(await pendingRequests().map(\.identifier))
    }
}

/// テストホスト・UI テストでは通知センターを取得しない。
struct SystemNotificationDevice: NotificationDevice {
    private let center: UNUserNotificationCenter?

    init() {
        center = NotificationConfiguration.useDevice ? UNUserNotificationCenter.current() : nil
    }

    func permission() async -> NotificationPermission {
        guard let center else { return .unavailable }
        let settings = await center.notificationSettings()
        switch settings.authorizationStatus {
        case .notDetermined: return .undetermined
        case .denied: return .denied
        case .provisional, .ephemeral: return .quiet
        case .authorized: return settings.alertSetting == .enabled && settings.soundSetting == .enabled ? .allowed : .quiet
        @unknown default: return .unavailable
        }
    }

    func authorize() async throws {
        guard let center else { throw NotificationIssue.unavailable }
        _ = try await center.requestAuthorization(options: [.alert, .sound])
    }

    func pendingRequests() async -> [UNNotificationRequest] {
        guard let center else { return [] }
        return await center.pendingNotificationRequests()
    }

    func history() async -> [DeliveredNotice] {
        guard let center else { return [] }
        return await center.deliveredNotifications().map(DeliveredNotice.init)
    }

    func add(_ request: UNNotificationRequest) async throws {
        guard let center else { throw NotificationIssue.unavailable }
        try await center.add(request)
    }

    func remove(pending: Set<String>, shown: Set<String>) {
        if !pending.isEmpty { center?.removePendingNotificationRequests(withIdentifiers: Array(pending)) }
        if !shown.isEmpty { center?.removeDeliveredNotifications(withIdentifiers: Array(shown)) }
    }
}

/// OS の識別子に UID、予定名、タイマーの ID を直接残さない。
struct DeviceNotice {
    enum Kind: String { case routine, timer, test }
    static let namespace = "daily-routine.v1."
    static let routineTitle = "ルーティンのリマインダー"
    let id: String
    let date: Date?
    let request: UNNotificationRequest

    static func digest(_ text: String) -> String {
        Data(SHA256.hash(data: Data(text.utf8))).base64EncodedString()
    }

    static func prefix(_ uid: String) -> String { namespace + digest(uid) + "." }

    static func kind(_ id: String, owner: String) -> Kind? {
        let start = prefix(owner)
        guard id.hasPrefix(start), let kind = id.dropFirst(start.count).split(separator: ".").first else { return nil }
        return Kind(rawValue: String(kind))
    }

    private init(owner: String, kind: Kind, key: String, date: Date?, title: String, body: String, sound: Bool) {
        self.date = date
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        if sound { content.sound = .default }
        let trigger = date.map { instant in
            var parts = JST.calendar.dateComponents([.year, .month, .day, .hour, .minute, .second], from: instant)
            parts.calendar = JST.calendar
            parts.timeZone = JST.calendar.timeZone
            return UNCalendarNotificationTrigger(dateMatching: parts, repeats: false)
        }
        let fingerprint = "\(Self.digest(key)).\(date?.timeIntervalSince1970 ?? 0).\(sound).\(title).\(body)"
        id = Self.prefix(owner) + kind.rawValue + "." + Self.digest(fingerprint)
        request = UNNotificationRequest(identifier: id, content: content, trigger: trigger)
    }

    init(owner: String, event: NotificationSchedule.Event) {
        self.init(owner: owner, kind: .routine, key: event.id, date: event.date,
                  title: Self.routineTitle, body: "「\(event.title)」の時間です。", sound: true)
    }

    init(owner: String, alarm: TimerCoordinator.Alarm) {
        let focus = alarm.phase == .focus
        self.init(owner: owner, kind: .timer, key: alarm.id,
                  date: Date(timeIntervalSince1970: alarm.date.timeIntervalSince1970.rounded(.up)),
                  title: focus ? "集中終了" : "休憩終了",
                  body: focus ? "お疲れさまでした。休憩しましょう。" : "次の集中タイムを始めましょう。", sound: alarm.sound)
    }

    static func test(owner: String) -> Self {
        Self(owner: owner, kind: .test, key: UUID().uuidString, date: nil,
             title: "通知テスト", body: "この端末で通知を受け取れます。", sound: true)
    }
}
