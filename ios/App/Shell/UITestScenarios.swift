#if DEBUG && targetEnvironment(simulator) && !LOCAL_ONLY
import Foundation
import UserNotifications

/// 初期化した UI テスト専用プロフィールだけで使う。権限や外部接続は付与しない。
enum UITestScenarios {
    private static func active(_ argument: String) -> Bool {
        AppLaunch.current == .uiTest(reset: true, admin: false, anonymous: false)
            && ProcessInfo.processInfo.arguments.contains(argument)
    }

    static let recovery = active("-UITestRecovery")
    static let midnight = active("-UITestMidnight")

    @MainActor
    static func prepareMidnight(_ store: DailyStore) async throws {
        try await store.edit { data in
            data["settings"][TimeSetting.refresh.id] = 0
            data["routines"] = [
                ["id": "eve", "title": "年末の予定", "daysOfWeek": [4], "startTime": "08:00", "duration": 30],
                ["id": "holiday", "title": "新年の予定", "daysOfWeek": [7], "startTime": "08:00", "duration": 30]
            ]
            data["dailyProgress"] = ["date": "2026-12-31", "completedRoutineIds": ["eve"]]
        }
        guard let midnight = JST.date("2027-01-01") else { throw CloudError.invalidData }
        store.refreshClock(midnight.addingTimeInterval(-12))
    }
}

@MainActor
final class SimulatedSyncGateway: SyncGateway {
    private var first = true

    func latest() async throws -> SyncRecord? {
        if first { first = false; throw CloudError.timeout }
        return nil
    }

    func history() async throws -> SyncHistory { SyncHistory(entries: [], latest: nil) }
    func observe(_ receive: @escaping @MainActor (Bool) -> Void) throws -> () -> Void { {} }
    func upload(_ request: SyncUpload, allowLarge: Bool,
                check: @escaping @Sendable () throws -> Void) async throws -> RemoteRevision {
        throw CloudError.unavailable
    }
    func delete(_ entry: SyncEntry, confirmed: SyncHistory, check: @escaping @Sendable () throws -> Void) async throws {
        throw CloudError.unavailable
    }
}

@MainActor
final class SimulatedNotificationDevice: NotificationDevice {
    private var status = NotificationPermission.undetermined
    private var first = true
    private var requests = [String: UNNotificationRequest]()

    func permission() async -> NotificationPermission {
        // 許可を拒否した後、次の設定再取得で端末側の変更を反映する。
        defer { if status == .denied { status = .allowed } }
        return status
    }

    func authorize() async throws { status = .denied }
    func pendingRequests() async -> [UNNotificationRequest] { Array(requests.values) }
    func history() async -> [DeliveredNotice] { [] }
    func add(_ request: UNNotificationRequest) async throws {
        if first { first = false; throw NotificationIssue.reserve }
        requests[request.identifier] = request
    }
    func remove(pending: Set<String>, shown: Set<String>) { for id in pending { requests[id] = nil } }
}
#endif
