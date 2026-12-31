import Foundation

enum NotificationConfiguration {
    static var useDevice: Bool {
        #if LOCAL_ONLY
        AppLaunch.current == .local
        #elseif targetEnvironment(simulator)
        false
        #else
        AppLaunch.current == .firebase
        #endif
    }

    static var enabled: Bool {
        #if LOCAL_ONLY || targetEnvironment(simulator)
        false
        #else
        useDevice && permits(Bundle.main.infoDictionary ?? [:])
        #endif
    }

    static func permits(_ info: [String: Any]) -> Bool {
        guard info["CFBundleIdentifier"] as? String == "io.github.poteto317.dailyroutine",
              info["DailyRoutinePushEntitlements"] as? String == "Config/DailyRoutinePush.entitlements",
              let environment = info["DailyRoutineAPNsEnvironment"] as? String,
              ["development", "production"].contains(environment),
              info["DailyRoutineServerDelivery"] as? String == "YES",
              info["FirebaseMessagingAutoInitEnabled"] as? Bool == false,
              info["FirebaseAppDelegateProxyEnabled"] as? Bool == false,
              info["FirebaseMessagingInstallationIdEnabled"] as? Bool == false else { return false }
        return true
    }
}

enum NotificationSetting: String {
    case routine = "routineAlerts"
    case timer = "pomodoroAlerts"
    case sound = "pomodoroSound"

    func enabled(in local: J) -> Bool { local[rawValue].bool ?? true }
}

enum NotificationIssue: LocalizedError {
    case unavailable, permission, uncertain, pending, reserve, storage

    var errorDescription: String? {
        switch self {
        case .unavailable: "この環境では通知を利用できません。"
        case .permission: "通知を送れません。端末の設定で通知を許可してください。"
        case .uncertain: "切替の結果を確認できません。配信方法をもう一度選んでください。"
        case .pending: "以前の端末予約が残っています。予約を更新してから再試行してください。"
        case .reserve: "通知を予約できませんでした。端末の通知設定を確認して再試行してください。"
        case .storage: "通知の設定や履歴を保存できませんでした。端末の空き容量を確認してください。"
        }
    }
}

@MainActor
protocol RoutineSubscription: AnyObject {
    func submit(_ rules: [NotificationSchedule.Rule], store: DailyStore) async throws -> Bool
    func disconnect()
}
